import { NextRequest, NextResponse } from 'next/server'
import { validateBearer } from '@/lib/domain/auth'
import { getInbox } from '@/lib/domain/writes'

export async function GET(req: NextRequest) {
  const auth = await validateBearer(req.headers.get('authorization'))
  if (!auth.ok) {
    return NextResponse.json({ error: { code: auth.code, message: 'Unauthorized.' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } })
  }

  try {
    const result = await getInbox(auth.session)
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('GET /api/v1/inbox', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'Service unavailable.' } }, { status: 503 })
  }
}
