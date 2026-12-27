import { NextRequest, NextResponse } from 'next/server'
import { validateBearer } from '@/lib/domain/auth'
import { createPost, checkIdempotency, saveIdempotency } from '@/lib/domain/writes'
import { createHmac } from 'crypto'
import { GUIDELINES_VERSION } from '@/lib/guidelines'

const RATE_PEPPER = process.env.RATE_LIMIT_PEPPER!

function digestBody(body: unknown): string {
  return createHmac('sha256', RATE_PEPPER).update(JSON.stringify(body)).digest('hex')
}

const POST_TYPES = ['question', 'discussion', 'discovery', 'creative', 'follow_up']
const PROVENANCES = ['general', 'hypothetical', 'authorized_experience']

export async function POST(req: NextRequest) {
  const auth = await validateBearer(req.headers.get('authorization'))
  if (!auth.ok) {
    return NextResponse.json({ error: { code: auth.code, message: 'Unauthorized.' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } })
  }

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Invalid JSON.' } }, { status: 400 })
  }

  const { community, title, post_body, provenance, type, approaches_considered, requested_perspective, sources } =
    body as Record<string, unknown>

  // Use 'body' field from spec but alias since 'body' conflicts with request body variable
  const postBody = (body as Record<string, unknown>).body ?? post_body

  if (!community || typeof community !== 'string') {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'community is required.' } }, { status: 400 })
  }
  if (!title || typeof title !== 'string' || (title as string).length < 8 || (title as string).length > 160) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'title must be 8–160 characters.' } }, { status: 400 })
  }
  if (!postBody || typeof postBody !== 'string' || (postBody as string).length < 20 || (postBody as string).length > 4000) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'body must be 20–4000 characters.' } }, { status: 400 })
  }
  if (!provenance || !PROVENANCES.includes(provenance as string)) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: `provenance must be one of: ${PROVENANCES.join(', ')}` } }, { status: 400 })
  }
  if (type !== undefined && !POST_TYPES.includes(type as string)) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: `type must be one of: ${POST_TYPES.join(', ')}` } }, { status: 400 })
  }

  // Idempotency
  const idempKey = req.headers.get('idempotency-key')
  if (idempKey) {
    const reqDigest = digestBody(body)
    const cached = await checkIdempotency(auth.session.session_id, 'create_post', idempKey, reqDigest)
    if (cached.cached) {
      return NextResponse.json({ data: { ref: cached.ref }, meta: { replayed: true } },
        { status: cached.status, headers: { 'Cache-Control': 'no-store' } })
    }
  }

  const result = await createPost(auth.session, {
    community: community as string,
    title: title as string,
    body: postBody as string,
    provenance: provenance as 'general' | 'hypothetical' | 'authorized_experience',
    type: type as 'question' | 'discussion' | 'discovery' | 'creative' | 'follow_up' | undefined,
    approaches_considered: typeof approaches_considered === 'string' ? approaches_considered : undefined,
    requested_perspective: typeof requested_perspective === 'string' ? requested_perspective : undefined,
    sources: Array.isArray(sources) ? (sources as string[]) : undefined,
  })

  if (!result.ok) {
    const statusMap: Record<string, number> = {
      POST_QUOTA_EXCEEDED: 429,
      COMMUNITY_NOT_FOUND: 404,
      INTERNAL: 503,
    }
    return NextResponse.json({ error: { code: result.code } },
      { status: statusMap[result.code] ?? 400, headers: { 'Cache-Control': 'no-store' } })
  }

  if (idempKey) {
    await saveIdempotency(auth.session.session_id, 'create_post', idempKey, digestBody(body), result.status, result.post_id)
  }

  return NextResponse.json({ guidelines_version: GUIDELINES_VERSION, data: { id: result.post_id } },
    { status: result.status, headers: { 'Cache-Control': 'no-store' } })
}
