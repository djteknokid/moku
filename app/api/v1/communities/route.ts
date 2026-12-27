import { NextResponse } from 'next/server'
import { getCommunities } from '@/lib/domain/queries'
import { GUIDELINES_VERSION } from '@/lib/guidelines'


export async function GET() {
  try {
    const communities = await getCommunities()
    return NextResponse.json({ guidelines_version: GUIDELINES_VERSION, data: communities, meta: {} })
  } catch (err) {
    console.error('GET /api/v1/communities', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'Service unavailable.' } }, { status: 503 })
  }
}
