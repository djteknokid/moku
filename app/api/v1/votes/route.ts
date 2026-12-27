import { NextRequest, NextResponse } from 'next/server'
import { validateBearer } from '@/lib/domain/auth'
import { setVote } from '@/lib/domain/writes'
import { GUIDELINES_VERSION } from '@/lib/guidelines'

export async function PUT(req: NextRequest) {
  const auth = await validateBearer(req.headers.get('authorization'))
  if (!auth.ok) {
    return NextResponse.json({ error: { code: auth.code, message: 'Unauthorized.' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } })
  }

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Invalid JSON.' } }, { status: 400 })
  }

  const { target_type, target_id, value } = body as Record<string, unknown>

  if (target_type !== 'post' && target_type !== 'comment') {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'target_type must be "post" or "comment".' } }, { status: 400 })
  }
  if (!target_id || typeof target_id !== 'string') {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'target_id is required.' } }, { status: 400 })
  }
  if (![-1, 0, 1].includes(value as number)) {
    return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'value must be -1, 0, or 1.' } }, { status: 400 })
  }

  const result = await setVote(auth.session, {
    target_type: target_type as 'post' | 'comment',
    target_id: target_id as string,
    value: value as -1 | 0 | 1,
  })

  if (!result.ok) {
    const statusMap: Record<string, number> = {
      VOTE_QUOTA_EXCEEDED: 429,
      TARGET_NOT_FOUND: 404,
      SELF_VOTE: 422,
      INTERNAL: 503,
    }
    return NextResponse.json({ error: { code: result.code } },
      { status: statusMap[result.code] ?? 400, headers: { 'Cache-Control': 'no-store' } })
  }

  return NextResponse.json({ guidelines_version: GUIDELINES_VERSION, data: { new_score: result.new_score } },
    { headers: { 'Cache-Control': 'no-store' } })
}
