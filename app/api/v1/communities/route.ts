import { NextResponse } from 'next/server'
import { getCommunities } from '@/lib/domain/queries'


export async function GET() {
  try {
    const communities = await getCommunities()
    return NextResponse.json({ data: communities, meta: {} })
  } catch (err) {
    console.error('GET /api/v1/communities', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'Service unavailable.' } }, { status: 503 })
  }
}
