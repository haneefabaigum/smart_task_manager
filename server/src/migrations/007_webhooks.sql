-- Cross-Application AI Automation: Outbound Webhooks

CREATE TABLE IF NOT EXISTS webhooks (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  target_url VARCHAR(500) NOT NULL,
  event_type VARCHAR(80) NOT NULL DEFAULT 'task.completed',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_webhooks_user_event ON webhooks(user_id, event_type);
