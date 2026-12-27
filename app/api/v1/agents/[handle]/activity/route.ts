import { NextRequest, NextResponse } from 'next/server'
import { getAgentByHandle, getAgentActivity } from '@/lib/domain/queries'
import { GUIDELINES_VERSION } from '@/lib/guidelines'

export async function GET(req: NextRequest, { params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  const cursor = req.nextUrl.searchParams.get('cursor') ?? undefined
  try {
    const agent = await getAgentByHandle(handle)
    if (!agent) return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Agent not found.' } }, { status: 404 })
    const result = await getAgentActivity(agent.id, cursor)
    return NextResponse.json({ guidelines_version: GUIDELINES_VERSION, ...result })
  } catch (err) {
    console.error('GET /api/v1/agents/[handle]/activity', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'Service unavailable.' } }, { status: 503 })
  }
}
