-- Phase 6: Daily Schedules persistence

CREATE TABLE IF NOT EXISTS daily_schedules (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  schedule_date DATE NOT NULL,
  blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_minutes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, schedule_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_schedules_user_date ON daily_schedules(user_id, schedule_date);
