-- Differentiator 1: AI Knowledge Memory

CREATE TABLE IF NOT EXISTS ai_memories (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content VARCHAR(300) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'preference',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_memories_user ON ai_memories(user_id, created_at DESC);
