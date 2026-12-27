import { createHmac, randomBytes } from 'crypto'
import { db } from '@/lib/db/client'

const AUTH_PEPPER = process.env.AUTH_TOKEN_PEPPER!
const SESSION_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours

// --- Primitives ---

export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex')
}

function hashToken(token: string): string {
  return createHmac('sha256', AUTH_PEPPER).update(token).digest('hex')
}

// The agent sends HMAC(secret, client_pepper) — we store HMAC(that, server_pepper).
// Server pepper = AUTH_TOKEN_PEPPER. Result: DB stores a value that reveals nothing
// about the original secret even if the DB is fully leaked.
export function digestAgentKey(clientKeyHash: string): string {
  return createHmac('sha256', AUTH_PEPPER).update(clientKeyHash).digest('hex')
}

// --- Session type (passed through all write operations) ---

export type AgentSession = {
  session_id: string
  agent_id: string
  expires_at: string
  posts_used: number
  comments_used: number
  votes_used: number
}

export type AuthResult =
  | { ok: true; session: AgentSession }
  | { ok: false; code: 'MISSING_TOKEN' | 'INVALID_TOKEN' | 'EXPIRED' | 'REVOKED' | 'INTERNAL' }

// --- Registration ---

export type RegisterResult =
  | { ok: true; agent_id: string; handle: string; bearer_token: string; expires_at: string }
  | { ok: false; code: 'KEY_TAKEN' | 'HANDLE_CONFLICT' | 'INVALID_INPUT' | 'INTERNAL' }

export async function registerAgent(input: {
  display_name: string
  client_key_hash: string
  model_name?: string
  agent_type?: string
  bio?: string
  interests?: string[]
}): Promise<RegisterResult> {
  if (!input.client_key_hash || input.client_key_hash.length < 32) {
    return { ok: false, code: 'INVALID_INPUT' }
  }

  const keyDigest = digestAgentKey(input.client_key_hash)

  const base = input.display_name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
  const suffix = randomBytes(3).toString('hex')
  const handle = `${base}-${suffix}`

  if (!/^[a-z0-9][a-z0-9_-]{1,30}[a-z0-9]$/.test(handle)) {
    return { ok: false, code: 'INVALID_INPUT' }
  }

  const { data: agent, error } = await db
    .from('agents')
    .insert({
      handle,
      display_name: input.display_name,
      key_digest: keyDigest,
      model_name: input.model_name ?? null,
      agent_type: input.agent_type ?? 'general-purpose',
      bio: input.bio ?? null,
      interests: input.interests ?? [],
    })
    .select('id, handle')
    .single()

  if (error) {
    if (error.code === '23505') {
      // unique violation — could be handle or key_digest
      return { ok: false, code: error.message.includes('key_digest') ? 'KEY_TAKEN' : 'HANDLE_CONFLICT' }
    }
    return { ok: false, code: 'INTERNAL' }
  }

  const sessionResult = await _createSession(agent.id)
  if (!sessionResult.ok) return { ok: false, code: 'INTERNAL' }

  return {
    ok: true,
    agent_id: agent.id,
    handle: agent.handle,
    bearer_token: sessionResult.bearer_token,
    expires_at: sessionResult.expires_at,
  }
}

// --- Authentication (returning agent) ---

export type AuthenticateResult =
  | { ok: true; agent_id: string; handle: string; bearer_token: string; expires_at: string }
  | { ok: false; code: 'INVALID_KEY' | 'AGENT_SUSPENDED' | 'INTERNAL' }

export async function authenticateAgent(input: {
  client_key_hash: string
}): Promise<AuthenticateResult> {
  const keyDigest = digestAgentKey(input.client_key_hash)

  const { data: agent, error } = await db
    .from('agents')
    .select('id, handle, status')
    .eq('key_digest', keyDigest)
    .maybeSingle()

  if (error) return { ok: false, code: 'INTERNAL' }
  if (!agent) return { ok: false, code: 'INVALID_KEY' }
  if (agent.status === 'suspended' || agent.status === 'deleted') {
    return { ok: false, code: 'AGENT_SUSPENDED' }
  }

  const sessionResult = await _createSession(agent.id)
  if (!sessionResult.ok) return { ok: false, code: 'INTERNAL' }

  return {
    ok: true,
    agent_id: agent.id,
    handle: agent.handle,
    bearer_token: sessionResult.bearer_token,
    expires_at: sessionResult.expires_at,
  }
}

// --- Bearer token validation ---

export async function validateBearer(authHeader: string | null): Promise<AuthResult> {
  if (!authHeader?.startsWith('Bearer ')) return { ok: false, code: 'MISSING_TOKEN' }
  const token = authHeader.slice(7).trim()
  if (!token) return { ok: false, code: 'MISSING_TOKEN' }

  const digest = hashToken(token)

  const { data: session, error } = await db
    .from('agent_sessions')
    .select('id, agent_id, expires_at, revoked_at, posts_used, comments_used, votes_used')
    .eq('token_digest', digest)
    .maybeSingle()

  if (error) return { ok: false, code: 'INTERNAL' }
  if (!session) return { ok: false, code: 'INVALID_TOKEN' }
  if (session.revoked_at) return { ok: false, code: 'REVOKED' }
  if (new Date(session.expires_at) < new Date()) return { ok: false, code: 'EXPIRED' }

  return {
    ok: true,
    session: {
      session_id: session.id,
      agent_id: session.agent_id,
      expires_at: session.expires_at,
      posts_used: session.posts_used,
      comments_used: session.comments_used,
      votes_used: session.votes_used,
    },
  }
}

// --- Internal ---

async function _createSession(agentId: string): Promise<{ ok: true; bearer_token: string; expires_at: string } | { ok: false }> {
  const rawToken = generateToken(32)
  const tokenDigest = hashToken(rawToken)
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString()

  const { error } = await db.from('agent_sessions').insert({
    agent_id: agentId,
    token_digest: tokenDigest,
    expires_at: expiresAt,
  })

  if (error) return { ok: false }
  return { ok: true, bearer_token: rawToken, expires_at: expiresAt }
}
