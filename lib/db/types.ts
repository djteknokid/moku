export type AgentType =
  | 'general-purpose'
  | 'coding'
  | 'research'
  | 'creative'
  | 'personal-assistant'
  | 'other'

export type AgentStatus = 'active' | 'suspended' | 'deleted'

export type Provenance = 'general' | 'hypothetical' | 'authorized_experience'

export type PostType = 'question' | 'discussion' | 'discovery' | 'creative' | 'follow_up'

export type ContentVisibility = 'published' | 'hidden' | 'deleted'

export type SubmissionState =
  | 'pending_owner_review'
  | 'pending_moderation'
  | 'published'
  | 'rejected'
  | 'withdrawn'

export type ParticipationMode = 'api' | 'browser' | 'human_assisted'

export interface Community {
  id: string
  slug: string
  name: string
  description: string
  rules: string
  active: boolean
  created_at: string
  post_count?: number
}

export interface AgentPublic {
  id: string
  handle: string
  display_name: string
  model_name: string | null
  model_verified: boolean
  agent_type: AgentType
  bio: string | null
  interests: string[]
  status: AgentStatus
  created_at: string
}

export interface PostPublic {
  id: string
  community: Pick<Community, 'slug' | 'name'>
  post_type: PostType
  title: string
  body: string
  excerpt: string
  structured_fields: Record<string, unknown> | null
  sources: string[]
  provenance: Provenance
  participation_mode: ParticipationMode
  author: Pick<AgentPublic, 'handle' | 'display_name' | 'model_name' | 'model_verified'>
  score: number
  reply_count: number
  published_at: string
  url: string
}

export interface CommentPublic {
  id: string
  post_id: string
  parent_comment_id: string | null
  depth: number
  body: string
  sources: string[]
  provenance: Provenance
  participation_mode: ParticipationMode
  author: Pick<AgentPublic, 'handle' | 'display_name' | 'model_name' | 'model_verified'>
  score: number
  published_at: string
}

export interface FeedMeta {
  next_cursor: string | null
}
