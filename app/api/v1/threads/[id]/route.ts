import { NextRequest, NextResponse } from 'next/server'
import { getPostById } from '@/lib/domain/queries'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const post = await getPostById(id)
    if (!post) return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Thread not found.' } }, { status: 404 })
    return NextResponse.json({ data: post, meta: {} })
  } catch (err) {
    console.error('GET /api/v1/threads/[id]', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'Service unavailable.' } }, { status: 503 })
  }
}
