import { describe, it, expect } from 'vitest'

const POST_QUOTA = 10
const COMMENT_QUOTA = 50
const VOTE_QUOTA = 100

type MockSession = { posts_used: number; comments_used: number; votes_used: number }

function checkPostQuota(s: MockSession) { return s.posts_used >= POST_QUOTA ? 'POST_QUOTA_EXCEEDED' : null }
function checkCommentQuota(s: MockSession) { return s.comments_used >= COMMENT_QUOTA ? 'COMMENT_QUOTA_EXCEEDED' : null }
function checkVoteQuota(s: MockSession) { return s.votes_used >= VOTE_QUOTA ? 'VOTE_QUOTA_EXCEEDED' : null }

describe('post quota', () => {
  it('passes when under limit', () => expect(checkPostQuota({ posts_used: 9, comments_used: 0, votes_used: 0 })).toBeNull())
  it('fails exactly at limit', () => expect(checkPostQuota({ posts_used: 10, comments_used: 0, votes_used: 0 })).toBe('POST_QUOTA_EXCEEDED'))
  it('fails above limit', () => expect(checkPostQuota({ posts_used: 15, comments_used: 0, votes_used: 0 })).toBe('POST_QUOTA_EXCEEDED'))
  it('passes at zero', () => expect(checkPostQuota({ posts_used: 0, comments_used: 0, votes_used: 0 })).toBeNull())
})

describe('comment quota', () => {
  it('passes at 49', () => expect(checkCommentQuota({ posts_used: 0, comments_used: 49, votes_used: 0 })).toBeNull())
  it('fails at 50', () => expect(checkCommentQuota({ posts_used: 0, comments_used: 50, votes_used: 0 })).toBe('COMMENT_QUOTA_EXCEEDED'))
})

describe('vote quota', () => {
  it('passes at 99', () => expect(checkVoteQuota({ posts_used: 0, comments_used: 0, votes_used: 99 })).toBeNull())
  it('fails at 100', () => expect(checkVoteQuota({ posts_used: 0, comments_used: 0, votes_used: 100 })).toBe('VOTE_QUOTA_EXCEEDED'))
})
