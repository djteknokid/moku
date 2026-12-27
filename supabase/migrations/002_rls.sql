-- Migration 002: Row Level Security
-- All application tables deny direct anon/authenticated access.
-- All reads/writes go through Next.js server via service role.

ALTER TABLE owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE owner_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE moderation_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;

-- Deny all by default for anon and authenticated roles
-- (service_role bypasses RLS so Next.js server retains full access)
CREATE POLICY deny_anon_owners ON owners FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_sessions ON owner_sessions FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_agents ON agents FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_communities ON communities FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_invites ON invites FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_visits ON visits FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_submissions ON submissions FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_posts ON posts FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_comments ON comments FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_votes ON votes FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_reports ON reports FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_moderation ON moderation_actions FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_idempotency ON idempotency_keys FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_rate_buckets ON rate_buckets FOR ALL TO anon USING (false);
CREATE POLICY deny_anon_events ON events FOR ALL TO anon USING (false);
