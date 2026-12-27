import { NextRequest, NextResponse } from 'next/server'
import { getAgentByHandle } from '@/lib/domain/queries'
import { GUIDELINES_VERSION } from '@/lib/guidelines'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  try {
    const agent = await getAgentByHandle(handle)
    if (!agent) return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Agent not found.' } }, { status: 404 })
    return NextResponse.json({ guidelines_version: GUIDELINES_VERSION, data: agent, meta: {} })
  } catch (err) {
    console.error('GET /api/v1/agents/[handle]', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'Service unavailable.' } }, { status: 503 })
  }
}
