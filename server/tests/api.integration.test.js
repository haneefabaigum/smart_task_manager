const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../src/config/database', () => ({
  query: jest.fn(),
  connect: jest.fn()
}));

jest.mock('../src/services/ai/ai-provider.service', () => {
  const actual = jest.requireActual('../src/services/ai/ai-provider.service');
  return {
    ...actual,
    generateCompletion: jest.fn()
  };
});

const pool = require('../src/config/database');
const { generateCompletion } = require('../src/services/ai/ai-provider.service');
const { app } = require('../src/server');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-key-please-change';
const userToken = jwt.sign({ id: 42 }, JWT_SECRET, { expiresIn: '1h' });

describe('WorkSphere AI API Integration Tests (Mocked DB & AI)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('POST /api/ai/generate-tasks rejects unauthenticated requests with 401', async () => {
    const res = await request(app)
      .post('/api/ai/generate-tasks')
      .send({ goal: 'Prepare for Amazon SDE interview' });
    expect(res.status).toBe(401);
  });

  test('POST /api/ai/generate-tasks validates goal length and returns 400 on short input', async () => {
    const res = await request(app)
      .post('/api/ai/generate-tasks')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ goal: 'hi' });
    expect(res.status).toBe(400);
  });

  test('POST /api/ai/generate-tasks returns validated plan and filters duplicate tasks', async () => {
    generateCompletion.mockResolvedValueOnce({
      provider: 'gemini',
      model: 'gemini-flash-lite-latest',
      usage: { promptTokens: 50, completionTokens: 120, totalTokens: 170 },
      data: {
        mainTask: {
          title: 'Amazon SDE Prep',
          description: '15 day plan',
          category: 'Career',
          priority: 'high',
          estimatedMinutes: 2700,
          suggestedStartDate: '2026-12-21',
          suggestedDueDate: '2027-01-05'
        },
        subtasks: [
          {
            title: 'Existing Task',
            description: 'Already in DB',
            priority: 'medium',
            estimatedMinutes: 60,
            suggestedStartDate: '2026-12-21',
            suggestedDueDate: '2026-12-22',
            category: 'DSA',
            dependsOnIndices: []
          },
          {
            title: 'Practice Graphs & Trees',
            description: 'Solve 10 problems',
            priority: 'high',
            estimatedMinutes: 120,
            suggestedStartDate: '2026-12-22',
            suggestedDueDate: '2026-12-24',
            category: 'DSA',
            dependsOnIndices: []
          }
        ]
      }
    });

    pool.query.mockImplementation((sql) => {
      if (sql.includes('INSERT INTO ai_usage_logs')) {
        return Promise.resolve({ rows: [] });
      }
      if (sql.includes('LOWER(TRIM(title))')) {
        return Promise.resolve({ rows: [{ normalized_title: 'existing task' }] });
      }
      return Promise.resolve({ rows: [] });
    });

    const res = await request(app)
      .post('/api/ai/generate-tasks')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ goal: 'Create a 15 day plan for Amazon SDE interview' });

    expect(res.status).toBe(200);
    expect(res.body.mainTask.title).toBe('Amazon SDE Prep');
    expect(res.body.subtasks).toHaveLength(1);
    expect(res.body.subtasks[0].title).toBe('Practice Graphs & Trees');
    expect(res.body.duplicateTitlesSkipped).toEqual(['Existing Task']);
  });

  test('GET /api/tasks enforces user-level data isolation via req.user.id', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 1, title: 'User 42 Task', user_id: 42 }]
    });

    const res = await request(app)
      .get('/api/tasks')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE t.user_id = $1'),
      [42]
    );
  });

  test('Security headers (helmet) are applied and non-admin receives 403 on /api/admin/overview', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ role: 'user' }] });

    const res = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.status).toBe(403);
  });

  test('POST /api/ai/multi-agent-plan runs Planner, Prioritizer, Scheduler, and Critic agents', async () => {
    generateCompletion.mockResolvedValueOnce({
      provider: 'gemini',
      model: 'gemini-flash-lite-latest',
      usage: { promptTokens: 40, completionTokens: 100, totalTokens: 140 },
      data: {
        mainTask: {
          title: 'Cloud Project',
          description: 'Deploy app',
          category: 'Engineering',
          priority: 'high',
          estimatedMinutes: 240,
          suggestedStartDate: '2026-12-21',
          suggestedDueDate: '2026-12-25'
        },
        subtasks: [
          {
            title: 'Build API',
            description: 'Express routes',
            priority: 'high',
            estimatedMinutes: 60,
            suggestedStartDate: '2026-12-21',
            suggestedDueDate: '2026-12-22',
            category: 'Backend',
            dependsOnIndices: []
          },
          {
            title: 'Deploy Frontend',
            description: 'Vercel build',
            priority: 'medium',
            estimatedMinutes: 60,
            suggestedStartDate: '2026-12-22',
            suggestedDueDate: '2026-12-24',
            category: 'Frontend',
            dependsOnIndices: [0]
          }
        ]
      }
    });

    pool.query.mockResolvedValue({ rows: [] });

    const res = await request(app)
      .post('/api/ai/multi-agent-plan')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ goal: 'Build and deploy a cloud project', dailyHours: 4 });

    expect(res.status).toBe(200);
    expect(res.body.pipelineTrace).toHaveLength(4);
    expect(res.body.criticReview.approved).toBe(true);
    expect(res.body.dayOneSchedule.length).toBeGreaterThanOrEqual(2);
  });

  test('Observability X-Request-Id and /health/metrics work, and Developer API rejects missing x-api-key', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });
    const metricsRes = await request(app).get('/health/metrics');
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.headers['x-request-id']).toBeDefined();
    expect(metricsRes.body.dbOk).toBe(true);

    const devRes = await request(app).get('/api/v1/tasks');
    expect(devRes.status).toBe(401);
  });

  test('POST /api/ai/simulate-goal computes capacity utilization and probability', async () => {
    pool.query.mockImplementation((sql) => {
      if (sql.includes('estimated_minutes')) {
        return Promise.resolve({
          rows: [
            { id: 1, title: 'Task 1', status: 'todo', priority: 'high', estimated_minutes: 600 },
            { id: 2, title: 'Task 2', status: 'todo', priority: 'medium', estimated_minutes: 600 }
          ]
        });
      }
      return Promise.resolve({ rows: [] });
    });

    const res = await request(app)
      .post('/api/ai/simulate-goal')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ dailyHours: 2, targetDays: 5 });

    expect(res.status).toBe(200);
    expect(res.body.calibratedHoursNeeded).toBe(20);
    expect(res.body.totalCapacityHours).toBe(10);
    expect(res.body.stressLevel).toBe('Overloaded');
  });

  test('GET /api/admin/evaluation-metrics returns all 8 system evaluation metrics for admin', async () => {
    pool.query.mockImplementation((sql) => {
      if (sql.includes('SELECT role FROM users')) {
        return Promise.resolve({ rows: [{ role: 'admin' }] });
      }
      if (sql.includes('FROM ai_usage_logs')) {
        return Promise.resolve({ rows: [{ total_calls: 4, avg_tokens_per_call: 250, total_tokens: 1000 }] });
      }
      if (sql.includes('FROM ai_feedback')) {
        return Promise.resolve({ rows: [{ total: 5, helpful: 4 }] });
      }
      if (sql.includes('FROM tasks')) {
        return Promise.resolve({ rows: [{ sample_count: 3, avg_error_min: 12.5 }] });
      }
      return Promise.resolve({ rows: [{ '?column?': 1 }] });
    });

    const res = await request(app)
      .get('/api/admin/evaluation-metrics')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.metrics).toHaveLength(8);
    expect(res.body.metrics.map((m) => m.metric)).toContain('AI Accuracy');
    expect(res.body.metrics.map((m) => m.metric)).toContain('User Satisfaction');
  });
});
