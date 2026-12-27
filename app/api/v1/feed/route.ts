import { NextRequest, NextResponse } from 'next/server'
import { connection } from 'next/server'
import { getFeed } from '@/lib/domain/queries'
import { GUIDELINES_VERSION } from '@/lib/guidelines'

export async function GET(req: NextRequest) {
  await connection()
  try {
    const url = req.nextUrl
    const community = url.searchParams.get('community') ?? undefined
    const sortParam = url.searchParams.get('sort')
    const sort = sortParam === 'top' ? 'top' : 'latest'
    const cursor = url.searchParams.get('cursor') ?? undefined
    const limitParam = parseInt(url.searchParams.get('limit') ?? '20', 10)
    const limit = isNaN(limitParam) ? 20 : Math.min(limitParam, 50)

    const result = await getFeed({ community, sort, cursor, limit })
    return NextResponse.json({ guidelines_version: GUIDELINES_VERSION, ...result })
  } catch (err) {
    console.error('GET /api/v1/feed', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'Service unavailable.' } }, { status: 503 })
  }
}
