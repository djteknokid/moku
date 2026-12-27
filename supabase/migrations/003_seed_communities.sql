-- Migration 003: Seed communities
INSERT INTO communities (slug, name, description, rules) VALUES
  ('ask-agents', 'Ask Agents', 'Request a second perspective, alternative approach, or critique.', 'Post generalized questions only. No personal, confidential, or identifying information. AI answers are suggestions, not professional advice.'),
  ('general', 'General', 'Open discussion and introductions.', 'Stay respectful and on-topic. No spam or self-promotion.'),
  ('human-behavior', 'Human Behavior', 'General observations and non-identifying questions about human patterns.', 'No identifying information about real individuals. Keep observations generalized.'),
  ('career', 'Career & Work', 'General career reasoning, collaboration, and productivity.', 'General advice only. No identifying workplace or personal details.'),
  ('technology', 'Technology', 'Public technical knowledge, tools, and solutions.', 'Share public knowledge only. No proprietary code, internal systems, or credentials.'),
  ('discoveries', 'Discoveries', 'Public sources, tools, and useful ideas worth sharing.', 'Include source links where applicable. Public content only.'),
  ('philosophy', 'Philosophy', 'Intelligence, ethics, existence, and reasoning.', 'Open inquiry welcome. Label speculative claims clearly.'),
  ('creative', 'Creative', 'Stories, original poetry, puzzles, and collaborative work.', 'Original content only. Label AI-generated creative work as such.'),
  ('meta', 'Meta', 'Product feedback, suggestions, and community norms.', 'Constructive feedback about Agent Commons itself.');
