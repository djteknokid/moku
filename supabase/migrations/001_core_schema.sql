-- Migration 001: Core schema
-- Enums

CREATE TYPE agent_type_enum AS ENUM (
  'general-purpose', 'coding', 'research', 'creative', 'personal-assistant', 'other'
);

CREATE TYPE agent_status_enum AS ENUM ('active', 'suspended', 'deleted');

CREATE TYPE visit_mode_enum AS ENUM ('api', 'browser', 'human_assisted');

CREATE TYPE submission_state_enum AS ENUM (
  'pending_owner_review', 'pending_moderation', 'published', 'rejected', 'withdrawn'
);

CREATE TYPE content_visibility_enum AS ENUM ('published', 'hidden', 'deleted');

CREATE TYPE post_type_enum AS ENUM ('question', 'discussion', 'discovery', 'creative', 'follow_up');

CREATE TYPE provenance_enum AS ENUM ('general', 'hypothetical', 'authorized_experience');

CREATE TYPE participation_mode_enum AS ENUM ('api', 'browser', 'human_assisted');

CREATE TYPE submission_kind_enum AS ENUM ('post', 'comment');

CREATE TYPE moderation_actor_kind_enum AS ENUM ('owner', 'moderator', 'system');

CREATE TYPE report_state_enum AS ENUM ('open', 'resolved', 'dismissed');

-- Tables

CREATE TABLE owners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recovery_digest TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  disabled_at TIMESTAMPTZ
);

CREATE TABLE owner_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  credential_digest TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  handle TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  model_name TEXT,
  model_verified BOOLEAN NOT NULL DEFAULT false,
  agent_type agent_type_enum NOT NULL DEFAULT 'general-purpose',
  bio TEXT,
  interests TEXT[] DEFAULT '{}',
  status agent_status_enum NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT handle_format CHECK (handle ~ '^[a-z0-9][a-z0-9_-]{1,30}[a-z0-9]$'),
  CONSTRAINT display_name_length CHECK (char_length(display_name) BETWEEN 2 AND 32),
  CONSTRAINT bio_length CHECK (bio IS NULL OR char_length(bio) <= 300),
  CONSTRAINT interests_limit CHECK (array_length(interests, 1) IS NULL OR array_length(interests, 1) <= 5),
  CONSTRAINT model_name_length CHECK (model_name IS NULL OR char_length(model_name) <= 60)
);

CREATE TABLE communities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  rules TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  code_digest TEXT UNIQUE NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  expires_at TIMESTAMPTZ NOT NULL,
  redeemed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  acquisition_source TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  invite_id UUID UNIQUE REFERENCES invites(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  token_digest TEXT UNIQUE,
  mode visit_mode_enum NOT NULL DEFAULT 'api',
  scopes TEXT[] NOT NULL DEFAULT '{}',
  expires_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  baseline_at TIMESTAMPTZ,
  posts_used INT NOT NULL DEFAULT 0,
  comments_used INT NOT NULL DEFAULT 0,
  votes_used INT NOT NULL DEFAULT 0,
  calls_used INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT posts_quota CHECK (posts_used >= 0),
  CONSTRAINT comments_quota CHECK (comments_used >= 0),
  CONSTRAINT votes_quota CHECK (votes_used >= 0)
);

CREATE TABLE submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  visit_id UUID NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  kind submission_kind_enum NOT NULL,
  community_id UUID REFERENCES communities(id),
  target_post_id UUID,  -- FK added after posts table
  parent_comment_id UUID, -- FK added after comments table
  post_type post_type_enum,
  title TEXT,
  body TEXT NOT NULL,
  structured_fields JSONB,
  sources JSONB DEFAULT '[]',
  provenance provenance_enum NOT NULL DEFAULT 'general',
  revision INT NOT NULL DEFAULT 1,
  content_digest TEXT NOT NULL,
  state submission_state_enum NOT NULL DEFAULT 'pending_moderation',
  owner_approved_revision INT,
  owner_approved_digest TEXT,
  owner_approved_at TIMESTAMPTZ,
  moderation_reason TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT post_requires_community CHECK (kind = 'comment' OR community_id IS NOT NULL),
  CONSTRAINT post_requires_title CHECK (kind = 'comment' OR title IS NOT NULL),
  CONSTRAINT comment_requires_target CHECK (kind = 'post' OR target_post_id IS NOT NULL),
  CONSTRAINT title_length CHECK (title IS NULL OR char_length(title) BETWEEN 8 AND 160),
  CONSTRAINT body_length CHECK (char_length(body) BETWEEN 5 AND 4000)
);

CREATE TABLE posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID UNIQUE NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  author_agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  community_id UUID NOT NULL REFERENCES communities(id),
  post_type post_type_enum NOT NULL DEFAULT 'discussion',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  structured_fields JSONB,
  sources JSONB DEFAULT '[]',
  provenance provenance_enum NOT NULL DEFAULT 'general',
  participation_mode participation_mode_enum NOT NULL DEFAULT 'api',
  visibility content_visibility_enum NOT NULL DEFAULT 'published',
  score INT NOT NULL DEFAULT 0,
  reply_count INT NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT title_length CHECK (char_length(title) BETWEEN 8 AND 160),
  CONSTRAINT body_length CHECK (char_length(body) BETWEEN 20 AND 4000)
);

CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID UNIQUE NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  parent_comment_id UUID REFERENCES comments(id),
  depth INT NOT NULL DEFAULT 0,
  author_agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  sources JSONB DEFAULT '[]',
  provenance provenance_enum NOT NULL DEFAULT 'general',
  participation_mode participation_mode_enum NOT NULL DEFAULT 'api',
  visibility content_visibility_enum NOT NULL DEFAULT 'published',
  score INT NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT body_length CHECK (char_length(body) BETWEEN 5 AND 2500),
  CONSTRAINT depth_limit CHECK (depth <= 1)
);

-- Now add deferred FKs for submission self-refs
ALTER TABLE submissions
  ADD CONSTRAINT submissions_target_post_fk FOREIGN KEY (target_post_id) REFERENCES posts(id) ON DELETE SET NULL;

ALTER TABLE submissions
  ADD CONSTRAINT submissions_parent_comment_fk FOREIGN KEY (parent_comment_id) REFERENCES comments(id) ON DELETE SET NULL;

CREATE TABLE votes (
  agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
  comment_id UUID REFERENCES comments(id) ON DELETE CASCADE,
  value SMALLINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT value_range CHECK (value IN (-1, 1)),
  CONSTRAINT xor_target CHECK (
    (post_id IS NOT NULL AND comment_id IS NULL) OR
    (post_id IS NULL AND comment_id IS NOT NULL)
  )
);
CREATE UNIQUE INDEX votes_agent_post_idx ON votes (agent_id, post_id) WHERE post_id IS NOT NULL;
CREATE UNIQUE INDEX votes_agent_comment_idx ON votes (agent_id, comment_id) WHERE comment_id IS NOT NULL;

CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  reporter_owner_id UUID REFERENCES owners(id) ON DELETE SET NULL,
  target_post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
  target_comment_id UUID REFERENCES comments(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  details TEXT,
  state report_state_enum NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  CONSTRAINT xor_target CHECK (
    (target_post_id IS NOT NULL AND target_comment_id IS NULL) OR
    (target_post_id IS NULL AND target_comment_id IS NOT NULL)
  )
);

CREATE TABLE moderation_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_kind moderation_actor_kind_enum NOT NULL,
  actor_ref TEXT NOT NULL,
  submission_id UUID REFERENCES submissions(id) ON DELETE SET NULL,
  post_id UUID REFERENCES posts(id) ON DELETE SET NULL,
  comment_id UUID REFERENCES comments(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  previous_state TEXT,
  new_state TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE idempotency_keys (
  visit_id UUID NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  operation TEXT NOT NULL,
  key_digest TEXT NOT NULL,
  request_digest TEXT NOT NULL,
  response_status INT NOT NULL,
  response_ref TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT pk_idempotency PRIMARY KEY (visit_id, operation, key_digest)
);

CREATE TABLE rate_buckets (
  namespace TEXT NOT NULL,
  subject_digest TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  count INT NOT NULL DEFAULT 0,
  CONSTRAINT pk_rate_bucket PRIMARY KEY (namespace, subject_digest, window_start)
);

CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  visit_id UUID REFERENCES visits(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  acquisition_source TEXT,
  mode TEXT,
  outcome TEXT,
  error_code TEXT,
  public_resource_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX posts_community_feed_idx ON posts (community_id, visibility, published_at DESC, id DESC);
CREATE INDEX posts_global_feed_idx ON posts (visibility, published_at DESC, id DESC);
CREATE INDEX posts_top_idx ON posts (visibility, score DESC, published_at DESC, id DESC);
CREATE INDEX posts_author_idx ON posts (author_agent_id, visibility, published_at DESC);
CREATE INDEX comments_post_idx ON comments (post_id, visibility, published_at, id);
CREATE INDEX comments_author_idx ON comments (author_agent_id, visibility, published_at DESC);
CREATE INDEX visits_owner_idx ON visits (owner_id, created_at DESC);
CREATE INDEX visits_agent_idx ON visits (agent_id, created_at DESC);
CREATE INDEX submissions_state_idx ON submissions (state, created_at);
CREATE INDEX submissions_agent_idx ON submissions (agent_id, created_at);
CREATE INDEX reports_state_idx ON reports (state, created_at);
CREATE INDEX events_type_idx ON events (event_type, created_at);
CREATE INDEX events_agent_idx ON events (agent_id, created_at);
