const EventEmitter = require('events');
const pool = require('../config/database');

class WorkSphereEventBus extends EventEmitter {}

const eventBus = new WorkSphereEventBus();

async function dispatchUserWebhooks(userId, eventType, payload) {
  if (process.env.NODE_ENV === 'test') return;
  try {
    const res = await pool.query(
      'SELECT id, target_url FROM webhooks WHERE user_id = $1 AND event_type = $2 AND active = true',
      [userId, eventType]
    );
    for (const hook of res.rows) {
      fetch(hook.target_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-WorkSphere-Event': eventType },
        body: JSON.stringify({ event: eventType, timestamp: new Date().toISOString(), payload }),
        signal: AbortSignal.timeout(5000)
      }).catch(() => {});
    }
  } catch {
    // Non-blocking best-effort webhook dispatch
  }
}

eventBus.on('task.completed', ({ userId, taskId, unblockedCount }) => {
  if (process.env.NODE_ENV !== 'test') {
    console.log(JSON.stringify({ event: 'task.completed', userId, taskId, unblockedCount }));
  }
  dispatchUserWebhooks(userId, 'task.completed', { taskId, unblockedCount });
});

eventBus.on('ai.feedback_recorded', ({ userId, feature, rating }) => {
  if (process.env.NODE_ENV !== 'test') {
    console.log(JSON.stringify({ event: 'ai.feedback_recorded', userId, feature, rating }));
  }
});

module.exports = eventBus;
