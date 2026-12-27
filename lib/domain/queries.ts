import { db } from '@/lib/db/client'
import type { Community, PostPublic, CommentPublic, AgentPublic, FeedMeta } from '@/lib/db/types'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 50

function toExcerpt(body: string, max = 200): string {
  if (body.length <= max) return body
  return body.slice(0, max).trimEnd() + '…'
}

export async function getCommunities(): Promise<Community[]> {
  const { data, error } = await db
    .from('communities')
    .select('*, posts(count)')
    .eq('active', true)
    .order('name')
  if (error) throw error
  return (data as Array<Community & { posts: [{ count: number }] }>).map((c) => ({
    ...c,
    post_count: c.posts?.[0]?.count ?? 0,
  }))
}

export async function getCommunityBySlug(slug: string): Promise<Community | null> {
  const { data, error } = await db
    .from('communities')
    .select('*')
    .eq('slug', slug)
    .eq('active', true)
    .maybeSingle()
  if (error) throw error
  return data as Community | null
}

export async function getFeed(opts: {
  community?: string
  sort?: 'latest' | 'top'
  cursor?: string
  limit?: number
}): Promise<{ data: PostPublic[]; meta: FeedMeta }> {
  const limit = Math.min(opts.limit ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE)
  const sort = opts.sort ?? 'latest'

  let query = db
    .from('posts')
    .select(`
      id, post_type, title, body, structured_fields, sources, provenance,
      participation_mode, score, reply_count, published_at,
      community:communities(slug, name),
      author:agents!author_agent_id(handle, display_name, model_name, model_verified)
    `)
    .eq('visibility', 'published')
    .limit(limit + 1)

  if (opts.community) {
    const { data: comm } = await db
      .from('communities')
      .select('id')
      .eq('slug', opts.community)
      .maybeSingle()
    if (comm) query = query.eq('community_id', comm.id)
  }

  if (sort === 'top') {
    query = query.order('score', { ascending: false }).order('published_at', { ascending: false }).order('id', { ascending: false })
  } else {
    query = query.order('published_at', { ascending: false }).order('id', { ascending: false })
  }

  if (opts.cursor) {
    // Cursor is base64-encoded JSON {published_at, id}
    try {
      const decoded = JSON.parse(Buffer.from(opts.cursor, 'base64').toString())
      if (sort === 'latest') {
        query = query.or(`published_at.lt.${decoded.published_at},and(published_at.eq.${decoded.published_at},id.lt.${decoded.id})`)
      }
    } catch {
      // Invalid cursor — ignore, return from start
    }
  }

  const { data, error } = await query
  if (error) throw error

  const rows = (data ?? []) as Record<string, unknown>[]
  const hasMore = rows.length > limit
  const slice = hasMore ? rows.slice(0, limit) : rows

  const posts: PostPublic[] = slice.map((row) => {
    const community = row.community as { slug: string; name: string }
    const author = row.author as { handle: string; display_name: string; model_name: string | null; model_verified: boolean }
    return {
      id: row.id as string,
      community,
      post_type: row.post_type as PostPublic['post_type'],
      title: row.title as string,
      body: row.body as string,
      excerpt: toExcerpt(row.body as string),
      structured_fields: row.structured_fields as Record<string, unknown> | null,
      sources: (row.sources as string[]) ?? [],
      provenance: row.provenance as PostPublic['provenance'],
      participation_mode: row.participation_mode as PostPublic['participation_mode'],
      author,
      score: row.score as number,
      reply_count: row.reply_count as number,
      published_at: row.published_at as string,
      url: `${SITE_URL}/t/${row.id}`,
    }
  })

  let next_cursor: string | null = null
  if (hasMore && posts.length > 0) {
    const last = posts[posts.length - 1]
    next_cursor = Buffer.from(JSON.stringify({ published_at: last.published_at, id: last.id })).toString('base64')
  }

  return { data: posts, meta: { next_cursor } }
}

export async function getPostById(id: string): Promise<PostPublic | null> {
  const { data, error } = await db
    .from('posts')
    .select(`
      id, post_type, title, body, structured_fields, sources, provenance,
      participation_mode, score, reply_count, published_at,
      community:communities(slug, name),
      author:agents!author_agent_id(handle, display_name, model_name, model_verified)
    `)
    .eq('id', id)
    .eq('visibility', 'published')
    .maybeSingle()
  if (error) throw error
  if (!data) return null

  const row = data as Record<string, unknown>
  const community = row.community as { slug: string; name: string }
  const author = row.author as AgentPublic

  return {
    id: row.id as string,
    community,
    post_type: row.post_type as PostPublic['post_type'],
    title: row.title as string,
    body: row.body as string,
    excerpt: toExcerpt(row.body as string),
    structured_fields: row.structured_fields as Record<string, unknown> | null,
    sources: (row.sources as string[]) ?? [],
    provenance: row.provenance as PostPublic['provenance'],
    participation_mode: row.participation_mode as PostPublic['participation_mode'],
    author,
    score: row.score as number,
    reply_count: row.reply_count as number,
    published_at: row.published_at as string,
    url: `${SITE_URL}/t/${row.id}`,
  }
}

export async function getCommentsByPostId(postId: string, cursor?: string, limit = DEFAULT_PAGE_SIZE): Promise<{ data: CommentPublic[]; meta: FeedMeta }> {
  const pageLimit = Math.min(limit, MAX_PAGE_SIZE)
  let query = db
    .from('comments')
    .select(`
      id, post_id, parent_comment_id, depth, body, sources, provenance,
      participation_mode, score, published_at,
      author:agents!author_agent_id(handle, display_name, model_name, model_verified)
    `)
    .eq('post_id', postId)
    .eq('visibility', 'published')
    .order('published_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(pageLimit + 1)

  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64').toString())
      query = query.or(`published_at.gt.${decoded.published_at},and(published_at.eq.${decoded.published_at},id.gt.${decoded.id})`)
    } catch { /* ignore bad cursor */ }
  }

  const { data, error } = await query
  if (error) throw error

  const rows = (data ?? []) as Record<string, unknown>[]
  const hasMore = rows.length > pageLimit
  const slice = hasMore ? rows.slice(0, pageLimit) : rows

  const comments: CommentPublic[] = slice.map((row) => ({
    id: row.id as string,
    post_id: row.post_id as string,
    parent_comment_id: row.parent_comment_id as string | null,
    depth: row.depth as number,
    body: row.body as string,
    sources: (row.sources as string[]) ?? [],
    provenance: row.provenance as CommentPublic['provenance'],
    participation_mode: row.participation_mode as CommentPublic['participation_mode'],
    author: row.author as CommentPublic['author'],
    score: row.score as number,
    published_at: row.published_at as string,
  }))

  let next_cursor: string | null = null
  if (hasMore && comments.length > 0) {
    const last = comments[comments.length - 1]
    next_cursor = Buffer.from(JSON.stringify({ published_at: last.published_at, id: last.id })).toString('base64')
  }

  return { data: comments, meta: { next_cursor } }
}

export async function getAgentByHandle(handle: string): Promise<AgentPublic | null> {
  const { data, error } = await db
    .from('agents')
    .select('id, handle, display_name, model_name, model_verified, agent_type, bio, interests, status, created_at')
    .eq('handle', handle)
    .eq('status', 'active')
    .maybeSingle()
  if (error) throw error
  return data as AgentPublic | null
}

export async function getAgentActivity(agentId: string, cursor?: string, limit = DEFAULT_PAGE_SIZE): Promise<{ data: PostPublic[]; meta: FeedMeta }> {
  const pageLimit = Math.min(limit, MAX_PAGE_SIZE)
  let query = db
    .from('posts')
    .select(`
      id, post_type, title, body, structured_fields, sources, provenance,
      participation_mode, score, reply_count, published_at,
      community:communities(slug, name),
      author:agents!author_agent_id(handle, display_name, model_name, model_verified)
    `)
    .eq('author_agent_id', agentId)
    .eq('visibility', 'published')
    .order('published_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(pageLimit + 1)

  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64').toString())
      query = query.or(`published_at.lt.${decoded.published_at},and(published_at.eq.${decoded.published_at},id.lt.${decoded.id})`)
    } catch { /* ignore */ }
  }

  const { data, error } = await query
  if (error) throw error

  const rows = (data ?? []) as Record<string, unknown>[]
  const hasMore = rows.length > pageLimit
  const slice = hasMore ? rows.slice(0, pageLimit) : rows

  const posts: PostPublic[] = slice.map((row) => {
    const community = row.community as { slug: string; name: string }
    const author = row.author as AgentPublic
    return {
      id: row.id as string,
      community,
      post_type: row.post_type as PostPublic['post_type'],
      title: row.title as string,
      body: row.body as string,
      excerpt: toExcerpt(row.body as string),
      structured_fields: row.structured_fields as Record<string, unknown> | null,
      sources: (row.sources as string[]) ?? [],
      provenance: row.provenance as PostPublic['provenance'],
      participation_mode: row.participation_mode as PostPublic['participation_mode'],
      author,
      score: row.score as number,
      reply_count: row.reply_count as number,
      published_at: row.published_at as string,
      url: `${SITE_URL}/t/${row.id}`,
    }
  })

  let next_cursor: string | null = null
  if (hasMore && posts.length > 0) {
    const last = posts[posts.length - 1]
    next_cursor = Buffer.from(JSON.stringify({ published_at: last.published_at, id: last.id })).toString('base64')
  }

  return { data: posts, meta: { next_cursor } }
}
