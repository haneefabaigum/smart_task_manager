const EventEmitter = require('events');

class WorkSphereEventBus extends EventEmitter {}

const eventBus = new WorkSphereEventBus();

// Central domain event logging subscriber
eventBus.on('task.completed', ({ userId, taskId, unblockedCount }) => {
  if (process.env.NODE_ENV !== 'test') {
    console.log(JSON.stringify({ event: 'task.completed', userId, taskId, unblockedCount }));
  }
});

eventBus.on('ai.feedback_recorded', ({ userId, feature, rating }) => {
  if (process.env.NODE_ENV !== 'test') {
    console.log(JSON.stringify({ event: 'ai.feedback_recorded', userId, feature, rating }));
  }
});

module.exports = eventBus;
