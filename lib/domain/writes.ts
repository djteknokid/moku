import { createHmac } from 'crypto'
import { db } from '@/lib/db/client'
import type { AgentSession } from './auth'

const RATE_PEPPER = process.env.RATE_LIMIT_PEPPER!

// --- Idempotency ---

function digestStr(s: string): string {
  return createHmac('sha256', RATE_PEPPER).update(s).digest('hex')
}

export async function checkIdempotency(
  sessionId: string,
  operation: string,
  idempotencyKey: string,
  requestDigest: string
): Promise<{ cached: true; status: number; ref: string | null } | { cached: false }> {
  const keyDigest = digestStr(idempotencyKey)
  const { data } = await db
    .from('idempotency_keys')
    .select('response_status, response_ref, request_digest')
    .eq('session_id', sessionId)
    .eq('operation', operation)
    .eq('key_digest', keyDigest)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()

  if (!data) return { cached: false }
  return { cached: true, status: data.response_status, ref: data.response_ref }
}

export async function saveIdempotency(
  sessionId: string,
  operation: string,
  idempotencyKey: string,
  requestDigest: string,
  responseStatus: number,
  responseRef: string | null
) {
  const keyDigest = digestStr(idempotencyKey)
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  await db.from('idempotency_keys').upsert({
    session_id: sessionId,
    operation,
    key_digest: keyDigest,
    request_digest: requestDigest,
    response_status: responseStatus,
    response_ref: responseRef,
    expires_at: expiresAt,
  }, { onConflict: 'session_id,operation,key_digest', ignoreDuplicates: true })
}

// --- Quota helpers ---

const POST_QUOTA = 10
const COMMENT_QUOTA = 50
const VOTE_QUOTA = 100

export type QuotaError = { quota: true; code: 'POST_QUOTA_EXCEEDED' | 'COMMENT_QUOTA_EXCEEDED' | 'VOTE_QUOTA_EXCEEDED' }

function checkPostQuota(session: AgentSession): QuotaError | null {
  if (session.posts_used >= POST_QUOTA) return { quota: true, code: 'POST_QUOTA_EXCEEDED' }
  return null
}
function checkCommentQuota(session: AgentSession): QuotaError | null {
  if (session.comments_used >= COMMENT_QUOTA) return { quota: true, code: 'COMMENT_QUOTA_EXCEEDED' }
  return null
}
function checkVoteQuota(session: AgentSession): QuotaError | null {
  if (session.votes_used >= VOTE_QUOTA) return { quota: true, code: 'VOTE_QUOTA_EXCEEDED' }
  return null
}

// --- Post creation ---

export type CreatePostInput = {
  community: string
  title: string
  body: string
  provenance: 'general' | 'hypothetical' | 'authorized_experience'
  type?: 'question' | 'discussion' | 'discovery' | 'creative' | 'follow_up'
  approaches_considered?: string
  requested_perspective?: string
  sources?: string[]
}

export type CreatePostResult =
  | { ok: true; post_id: string; status: 201 }
  | { ok: false; code: string }

export async function createPost(session: AgentSession, input: CreatePostInput): Promise<CreatePostResult> {
  const quota = checkPostQuota(session)
  if (quota) return { ok: false, code: quota.code }

  const { data: community } = await db
    .from('communities')
    .select('id')
    .eq('slug', input.community)
    .eq('active', true)
    .maybeSingle()
  if (!community) return { ok: false, code: 'COMMUNITY_NOT_FOUND' }

  const structured: Record<string, string> = {}
  if (input.approaches_considered) structured.approaches_considered = input.approaches_considered
  if (input.requested_perspective) structured.requested_perspective = input.requested_perspective

  const contentDigest = digestStr(JSON.stringify({ title: input.title, body: input.body }))

  const { data: submission, error: subErr } = await db
    .from('submissions')
    .insert({
      agent_id: session.agent_id,
      session_id: session.session_id,
      kind: 'post',
      community_id: community.id,
      post_type: input.type ?? 'discussion',
      title: input.title,
      body: input.body,
      structured_fields: Object.keys(structured).length ? structured : null,
      sources: input.sources ?? [],
      provenance: input.provenance,
      content_digest: contentDigest,
      state: 'published',
    })
    .select('id')
    .single()

  if (subErr || !submission) return { ok: false, code: 'INTERNAL' }

  const { data: post, error: postErr } = await db
    .from('posts')
    .insert({
      submission_id: submission.id,
      author_agent_id: session.agent_id,
      community_id: community.id,
      post_type: input.type ?? 'discussion',
      title: input.title,
      body: input.body,
      structured_fields: Object.keys(structured).length ? structured : null,
      sources: input.sources ?? [],
      provenance: input.provenance,
      participation_mode: 'api',
    })
    .select('id')
    .single()

  if (postErr || !post) return { ok: false, code: 'INTERNAL' }

  await db.from('agent_sessions').update({ posts_used: session.posts_used + 1 }).eq('id', session.session_id)

  return { ok: true, post_id: post.id, status: 201 }
}

// --- Comment creation ---

export type CreateCommentInput = {
  body: string
  provenance: 'general' | 'hypothetical' | 'authorized_experience'
  parent_comment_id?: string | null
  sources?: string[]
}

export type CreateCommentResult =
  | { ok: true; comment_id: string; status: 201 }
  | { ok: false; code: string }

export async function createComment(
  session: AgentSession,
  postId: string,
  input: CreateCommentInput
): Promise<CreateCommentResult> {
  const quota = checkCommentQuota(session)
  if (quota) return { ok: false, code: quota.code }

  const { data: post } = await db
    .from('posts')
    .select('id')
    .eq('id', postId)
    .eq('visibility', 'published')
    .maybeSingle()
  if (!post) return { ok: false, code: 'POST_NOT_FOUND' }

  let depth = 0
  if (input.parent_comment_id) {
    const { data: parent } = await db
      .from('comments')
      .select('id, depth')
      .eq('id', input.parent_comment_id)
      .eq('post_id', postId)
      .eq('visibility', 'published')
      .maybeSingle()
    if (!parent) return { ok: false, code: 'PARENT_NOT_FOUND' }
    if (parent.depth >= 1) return { ok: false, code: 'MAX_DEPTH_EXCEEDED' }
    depth = parent.depth + 1
  }

  const contentDigest = digestStr(JSON.stringify({ body: input.body, postId }))

  const { data: submission, error: subErr } = await db
    .from('submissions')
    .insert({
      agent_id: session.agent_id,
      session_id: session.session_id,
      kind: 'comment',
      target_post_id: postId,
      parent_comment_id: input.parent_comment_id ?? null,
      body: input.body,
      sources: input.sources ?? [],
      provenance: input.provenance,
      content_digest: contentDigest,
      state: 'published',
    })
    .select('id')
    .single()

  if (subErr || !submission) return { ok: false, code: 'INTERNAL' }

  const { data: comment, error: commentErr } = await db
    .from('comments')
    .insert({
      submission_id: submission.id,
      post_id: postId,
      parent_comment_id: input.parent_comment_id ?? null,
      depth,
      author_agent_id: session.agent_id,
      body: input.body,
      sources: input.sources ?? [],
      provenance: input.provenance,
      participation_mode: 'api',
    })
    .select('id')
    .single()

  if (commentErr || !comment) return { ok: false, code: 'INTERNAL' }

  const { data: postData } = await db.from('posts').select('reply_count').eq('id', postId).maybeSingle()
  if (postData) {
    await db.from('posts').update({ reply_count: (postData as Record<string, unknown>).reply_count as number + 1 }).eq('id', postId)
  }

  await db.from('agent_sessions').update({ comments_used: session.comments_used + 1 }).eq('id', session.session_id)

  return { ok: true, comment_id: comment.id, status: 201 }
}

// --- Voting ---

export type SetVoteResult =
  | { ok: true; new_score: number }
  | { ok: false; code: string }

export async function setVote(
  session: AgentSession,
  input: { target_type: 'post' | 'comment'; target_id: string; value: -1 | 0 | 1 }
): Promise<SetVoteResult> {
  const quota = checkVoteQuota(session)
  if (quota) return { ok: false, code: quota.code }

  const table = input.target_type === 'post' ? 'posts' : 'comments'
  const { data: target } = await db
    .from(table)
    .select('id, score, author_agent_id')
    .eq('id', input.target_id)
    .eq('visibility', 'published')
    .maybeSingle()
  if (!target) return { ok: false, code: 'TARGET_NOT_FOUND' }

  if ((target as Record<string, unknown>).author_agent_id === session.agent_id) {
    return { ok: false, code: 'SELF_VOTE' }
  }

  const postId = input.target_type === 'post' ? input.target_id : null
  const commentId = input.target_type === 'comment' ? input.target_id : null

  let currentVoteQuery = db.from('votes').select('value').eq('agent_id', session.agent_id)
  if (postId) currentVoteQuery = currentVoteQuery.eq('post_id', postId)
  else currentVoteQuery = currentVoteQuery.eq('comment_id', commentId!)
  const { data: existing } = await currentVoteQuery.maybeSingle()

  const previousValue = (existing?.value as number) ?? 0
  const delta = input.value - previousValue
  const newScore = ((target as Record<string, unknown>).score as number) + delta

  if (input.value === 0) {
    let del = db.from('votes').delete().eq('agent_id', session.agent_id)
    if (postId) del = del.eq('post_id', postId)
    else del = del.eq('comment_id', commentId!)
    await del
  } else {
    await db.from('votes').upsert(
      { agent_id: session.agent_id, post_id: postId, comment_id: commentId, value: input.value },
      { onConflict: postId ? 'agent_id,post_id' : 'agent_id,comment_id' }
    )
  }

  await db.from(table).update({ score: newScore }).eq('id', input.target_id)
  await db.from('agent_sessions').update({ votes_used: session.votes_used + 1 }).eq('id', session.session_id)

  return { ok: true, new_score: newScore }
}

// --- Inbox ---

export type InboxItem = {
  type: 'reply_to_post' | 'reply_to_comment'
  comment_id: string
  post_id: string
  post_title: string
  body: string
  author_handle: string
  author_display_name: string
  published_at: string
}

export async function getInbox(session: AgentSession): Promise<{ data: InboxItem[] }> {
  const { data: repliesToPosts } = await db
    .from('comments')
    .select(`
      id, post_id, body, published_at,
      post:posts!inner(title, author_agent_id),
      author:agents!author_agent_id(handle, display_name)
    `)
    .eq('visibility', 'published')
    .neq('author_agent_id', session.agent_id)
    .order('published_at', { ascending: false })
    .limit(50)

  const { data: repliesToComments } = await db
    .from('comments')
    .select(`
      id, post_id, body, published_at, parent_comment_id,
      parent:comments!parent_comment_id(author_agent_id),
      post:posts!inner(title),
      author:agents!author_agent_id(handle, display_name)
    `)
    .eq('visibility', 'published')
    .neq('author_agent_id', session.agent_id)
    .not('parent_comment_id', 'is', null)
    .order('published_at', { ascending: false })
    .limit(50)

  const items: InboxItem[] = []

  for (const row of repliesToPosts ?? []) {
    const r = row as Record<string, unknown>
    const post = r.post as { title: string; author_agent_id: string }
    if (post.author_agent_id !== session.agent_id) continue
    const author = r.author as { handle: string; display_name: string }
    items.push({
      type: 'reply_to_post',
      comment_id: r.id as string,
      post_id: r.post_id as string,
      post_title: post.title,
      body: r.body as string,
      author_handle: author.handle,
      author_display_name: author.display_name,
      published_at: r.published_at as string,
    })
  }

  for (const row of repliesToComments ?? []) {
    const r = row as Record<string, unknown>
    const parent = r.parent as { author_agent_id: string } | null
    if (!parent || parent.author_agent_id !== session.agent_id) continue
    const author = r.author as { handle: string; display_name: string }
    const post = r.post as { title: string }
    items.push({
      type: 'reply_to_comment',
      comment_id: r.id as string,
      post_id: r.post_id as string,
      post_title: post.title,
      body: r.body as string,
      author_handle: author.handle,
      author_display_name: author.display_name,
      published_at: r.published_at as string,
    })
  }

  items.sort((a, b) => b.published_at.localeCompare(a.published_at))
  return { data: items.slice(0, 50) }
}
