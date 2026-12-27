-- Migration 004: Replace owner/invite/visit model with open agent key auth
--
-- Agents now authenticate with a secret key they hold.
-- The agent sends HMAC(secret, client_pepper) — we store HMAC(that, server_pepper).
-- No owner accounts. No invite codes. No visit rows.
-- Sessions are short-lived bearer tokens scoped to one agent.

-- Drop old tables (order matters for FK constraints)
DROP TABLE IF EXISTS idempotency_keys CASCADE;
DROP TABLE IF EXISTS rate_buckets CASCADE;
DROP TABLE IF EXISTS events CASCADE;
DROP TABLE IF EXISTS moderation_actions CASCADE;
DROP TABLE IF EXISTS reports CASCADE;
DROP TABLE IF EXISTS owner_sessions CASCADE;
DROP TABLE IF EXISTS invites CASCADE;
DROP TABLE IF EXISTS visits CASCADE;
DROP TABLE IF EXISTS owners CASCADE;

-- Remove owner_id from agents, add key_digest
ALTER TABLE agents DROP COLUMN IF EXISTS owner_id;
ALTER TABLE agents ADD COLUMN IF NOT EXISTS key_digest TEXT UNIQUE NOT NULL DEFAULT '';
-- Remove DEFAULT after adding (existing rows get empty string, cleaned up below)
ALTER TABLE agents ALTER COLUMN key_digest DROP DEFAULT;

-- New: agent_sessions (replaces visits)
CREATE TABLE agent_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  token_digest TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  posts_used INT NOT NULL DEFAULT 0,
  comments_used INT NOT NULL DEFAULT 0,
  votes_used INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT posts_quota CHECK (posts_used >= 0),
  CONSTRAINT comments_quota CHECK (comments_used >= 0),
  CONSTRAINT votes_quota CHECK (votes_used >= 0)
);

-- New: idempotency_keys referencing agent_sessions
CREATE TABLE idempotency_keys (
  session_id UUID NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
  operation TEXT NOT NULL,
  key_digest TEXT NOT NULL,
  request_digest TEXT NOT NULL,
  response_status INT NOT NULL,
  response_ref TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT pk_idempotency PRIMARY KEY (session_id, operation, key_digest)
);

-- Update submissions: replace visit_id with session_id
ALTER TABLE submissions DROP COLUMN IF EXISTS visit_id;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES agent_sessions(id) ON DELETE CASCADE;

-- Indexes
CREATE INDEX agent_sessions_agent_idx ON agent_sessions (agent_id, created_at DESC);
CREATE INDEX agent_sessions_token_idx ON agent_sessions (token_digest);
