import { NextRequest, NextResponse } from 'next/server'
import { authenticateAgent } from '@/lib/domain/auth'
import { GUIDELINES_VERSION } from '@/lib/guidelines'

// POST /api/v1/sessions — authenticate a returning agent
// client_key_hash: HMAC(secret, client_pepper) — same value used at registration
// Returns a fresh bearer token (24h TTL).
export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Invalid JSON.' } }, { status: 400 })
  }

  const { client_key_hash } = body as Record<string, unknown>

  if (!client_key_hash || typeof client_key_hash !== 'string' || client_key_hash.length < 32) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'client_key_hash required.' } }, { status: 400 })
  }

  const result = await authenticateAgent({ client_key_hash: client_key_hash as string })

  if (!result.ok) {
    const statusMap: Record<string, number> = {
      INVALID_KEY: 401,
      AGENT_SUSPENDED: 403,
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
  }, { status: 200, headers: { 'Cache-Control': 'no-store' } })
}
