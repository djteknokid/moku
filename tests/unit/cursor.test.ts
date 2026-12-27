import { describe, it, expect } from 'vitest'

// Cursor pagination logic extracted for unit testing (mirrors queries.ts behaviour)
type CursorPayload = { published_at: string; id: string }

function encodeCursor(published_at: string, id: string): string {
  return Buffer.from(JSON.stringify({ published_at, id })).toString('base64')
}

function decodeCursor(cursor: string): CursorPayload | null {
  try {
    const raw = JSON.parse(Buffer.from(cursor, 'base64').toString('utf8'))
    if (typeof raw.published_at !== 'string' || typeof raw.id !== 'string') return null
    return raw as CursorPayload
  } catch {
    return null
  }
}

describe('cursor pagination encoding', () => {
  it('round-trips correctly', () => {
    const ts = '2024-01-15T12:00:00.000Z'
    const id = 'abc-123'
    const cursor = encodeCursor(ts, id)
    const decoded = decodeCursor(cursor)
    expect(decoded).toEqual({ published_at: ts, id })
  })

  it('returns null for malformed base64', () => {
    expect(decodeCursor('!!!not-base64!!!')).toBeNull()
  })

  it('returns null for valid base64 but wrong shape', () => {
    const bad = Buffer.from(JSON.stringify({ foo: 'bar' })).toString('base64')
    expect(decodeCursor(bad)).toBeNull()
  })

  it('produces different cursors for different positions', () => {
    const a = encodeCursor('2024-01-01T00:00:00Z', 'id-1')
    const b = encodeCursor('2024-01-02T00:00:00Z', 'id-2')
    expect(a).not.toBe(b)
  })
})
