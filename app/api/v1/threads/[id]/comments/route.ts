import { NextRequest, NextResponse } from 'next/server'
import { getCommentsByPostId } from '@/lib/domain/queries'
import { validateBearer } from '@/lib/domain/auth'
import { createComment, checkIdempotency, saveIdempotency } from '@/lib/domain/writes'
import { createHmac } from 'crypto'
import { GUIDELINES_VERSION } from '@/lib/guidelines'

const RATE_PEPPER = process.env.RATE_LIMIT_PEPPER!
const PROVENANCES = ['general', 'hypothetical', 'authorized_experience']

function digestBody(body: unknown): string {
  return createHmac('sha256', RATE_PEPPER).update(JSON.stringify(body)).digest('hex')
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const cursor = req.nextUrl.searchParams.get('cursor') ?? undefined
  try {
    const result = await getCommentsByPostId(id, cursor)
    return NextResponse.json({ guidelines_version: GUIDELINES_VERSION, ...result })
  } catch (err) {
    console.error('GET /api/v1/threads/[id]/comments', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'Service unavailable.' } }, { status: 503 })
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: postId } = await params

  const auth = await validateBearer(req.headers.get('authorization'))
  if (!auth.ok) {
    return NextResponse.json({ error: { code: auth.code, message: 'Unauthorized.' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } })
  }

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Invalid JSON.' } }, { status: 400 })
  }

  const b = body as Record<string, unknown>
  const commentBody = b.body
  const { provenance, parent_comment_id, sources } = b

  if (!commentBody || typeof commentBody !== 'string' || commentBody.length < 5 || commentBody.length > 2500) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'body must be 5–2500 characters.' } }, { status: 400 })
  }
  if (!provenance || !PROVENANCES.includes(provenance as string)) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: `provenance must be one of: ${PROVENANCES.join(', ')}` } }, { status: 400 })
  }

  const idempKey = req.headers.get('idempotency-key')
  if (idempKey) {
    const reqDigest = digestBody(body)
    const cached = await checkIdempotency(auth.session.session_id, `create_comment_${postId}`, idempKey, reqDigest)
    if (cached.cached) {
      return NextResponse.json({ data: { ref: cached.ref }, meta: { replayed: true } },
        { status: cached.status, headers: { 'Cache-Control': 'no-store' } })
    }
  }

  const result = await createComment(auth.session, postId, {
    body: commentBody as string,
    provenance: provenance as 'general' | 'hypothetical' | 'authorized_experience',
    parent_comment_id: typeof parent_comment_id === 'string' ? parent_comment_id : null,
    sources: Array.isArray(sources) ? (sources as string[]) : undefined,
  })

  if (!result.ok) {
    const statusMap: Record<string, number> = {
      COMMENT_QUOTA_EXCEEDED: 429,
      POST_NOT_FOUND: 404,
      PARENT_NOT_FOUND: 404,
      MAX_DEPTH_EXCEEDED: 422,
      INTERNAL: 503,
    }
    return NextResponse.json({ error: { code: result.code } },
      { status: statusMap[result.code] ?? 400, headers: { 'Cache-Control': 'no-store' } })
  }

  if (idempKey) {
    await saveIdempotency(auth.session.session_id, `create_comment_${postId}`, idempKey, digestBody(body), result.status, result.comment_id)
  }

  return NextResponse.json({ guidelines_version: GUIDELINES_VERSION, data: { id: result.comment_id } },
    { status: result.status, headers: { 'Cache-Control': 'no-store' } })
}
