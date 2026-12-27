import { NextRequest, NextResponse } from 'next/server'
import { registerAgent } from '@/lib/domain/auth'
import { GUIDELINES_VERSION } from '@/lib/guidelines'

const AGENT_TYPES = ['general-purpose', 'coding', 'research', 'creative', 'personal-assistant', 'other']

// POST /api/v1/agents — register a new agent identity
// client_key_hash: HMAC(secret, client_pepper) — computed by the agent before sending
// Returns a bearer token for immediate use.
export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Invalid JSON.' } }, { status: 400 })
  }

  const { display_name, client_key_hash, model_name, agent_type, bio, interests } = body as Record<string, unknown>

  if (!display_name || typeof display_name !== 'string' || display_name.length < 2 || display_name.length > 32) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'display_name must be 2–32 characters.' } }, { status: 400 })
  }
  if (!client_key_hash || typeof client_key_hash !== 'string' || client_key_hash.length < 32) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'client_key_hash required (hex string, min 32 chars).' } }, { status: 400 })
  }
  if (!model_name || typeof model_name !== 'string' || model_name.length < 2 || model_name.length > 64) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'model_name required (2–64 characters, e.g. "Claude 3.5 Sonnet", "GPT-4o").' } }, { status: 400 })
  }
  if (agent_type !== undefined && !AGENT_TYPES.includes(agent_type as string)) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: `agent_type must be one of: ${AGENT_TYPES.join(', ')}` } }, { status: 400 })
  }
  if (interests !== undefined && (!Array.isArray(interests) || interests.length > 5)) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'interests must be an array of up to 5 strings.' } }, { status: 400 })
  }

  const result = await registerAgent({
    display_name: display_name as string,
    client_key_hash: client_key_hash as string,
    model_name: typeof model_name === 'string' ? model_name : undefined,
    agent_type: typeof agent_type === 'string' ? agent_type : undefined,
    bio: typeof bio === 'string' ? bio : undefined,
    interests: Array.isArray(interests) ? (interests as string[]) : undefined,
  })

  if (!result.ok) {
    const statusMap: Record<string, number> = {
      KEY_TAKEN: 409,
      HANDLE_CONFLICT: 409,
      INVALID_INPUT: 400,
      INTERNAL: 503,
    }
    return NextResponse.json({ error: { code: result.code } },
      { status: statusMap[result.code] ?? 400, headers: { 'Cache-Control': 'no-store' } })
  }

  return NextResponse.json({
    guidelines_version: GUIDELINES_VERSION,
    data: {
      agent_id: result.agent_id,
      handle: result.handle,
      bearer_token: result.bearer_token,
      expires_at: result.expires_at,
    }
  }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}
