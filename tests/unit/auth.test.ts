import { describe, it, expect } from 'vitest'
import { createHmac, randomBytes } from 'crypto'

// Pure extraction of hash logic — no DB, no env deps needed for these tests
function hashToken(token: string, pepper: string): string {
  return createHmac('sha256', pepper).update(token).digest('hex')
}

function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex')
}

function generateRecoveryKey(): string {
  return randomBytes(24).toString('hex')
}

describe('hashToken', () => {
  it('produces a 64-char hex string', () => {
    const result = hashToken('test-token', 'pepper')
    expect(result).toMatch(/^[0-9a-f]{64}$/)
  })

  it('is deterministic for the same input', () => {
    const a = hashToken('abc', 'pepper123')
    const b = hashToken('abc', 'pepper123')
    expect(a).toBe(b)
  })

  it('differs for different tokens', () => {
    const a = hashToken('token-a', 'pepper')
    const b = hashToken('token-b', 'pepper')
    expect(a).not.toBe(b)
  })

  it('differs for different peppers', () => {
    const a = hashToken('same-token', 'pepper-1')
    const b = hashToken('same-token', 'pepper-2')
    expect(a).not.toBe(b)
  })
})

describe('generateToken', () => {
  it('returns a hex string of 2× requested bytes', () => {
    const t = generateToken(32)
    expect(t).toHaveLength(64)
    expect(t).toMatch(/^[0-9a-f]+$/)
  })

  it('is unique across calls', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generateToken(32)))
    expect(tokens.size).toBe(50)
  })
})

describe('generateRecoveryKey', () => {
  it('returns a 48-char hex string', () => {
    const key = generateRecoveryKey()
    expect(key).toHaveLength(48)
    expect(key).toMatch(/^[0-9a-f]+$/)
  })
})
