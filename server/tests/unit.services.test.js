const { calculateTaskPriority } = require('../src/services/ai/prioritization.service');
const { validateDependencies } = require('../src/services/ai/task-breakdown.service');
const {
  validateScheduleBlocks,
  buildDeterministicSchedule
} = require('../src/services/ai/scheduling.service');
const { evaluateTaskRisk } = require('../src/services/ai/risk-prediction.service');
const { buildFallbackRecommendation } = require('../src/services/ai/productivity.service');
const { buildTwinSummaryFallback } = require('../src/services/ai/twin.service');
const { buildDeterministicReplan } = require('../src/services/ai/replan.service');

describe('WorkSphere AI Unit Tests', () => {
  test('calculateTaskPriority scores critical blocking task and handles completed/missing deadlines', () => {
    const now = new Date('2026-12-21T10:00:00');
    const critical = calculateTaskPriority(
      { title: 'DB Optimization', priority: 'high', status: 'todo', due_date: '2026-12-22', estimated_minutes: 120 },
      2,
      now
    );
    expect(critical.classification).toBe('Critical');
    expect(critical.score).toBeGreaterThanOrEqual(80);
    expect(critical.reason).toContain('blocks 2 dependent tasks');

    const done = calculateTaskPriority(
      { title: 'Done Task', priority: 'high', status: 'done', due_date: '2026-12-20' },
      2,
      now
    );
    expect(done.score).toBe(0);
    expect(done.classification).toBe('Low');

    const missingDue = calculateTaskPriority(
      { title: 'Quick Win', priority: 'low', status: 'todo', due_date: null, estimated_minutes: 30 },
      0,
      now
    );
    expect(missingDue.score).toBeGreaterThan(0);
    expect(missingDue.score).toBeLessThanOrEqual(100);
  });

  test('validateDependencies accepts valid DAG and rejects self-deps and cycles', () => {
    expect(validateDependencies([{ dependsOnIndices: [] }, { dependsOnIndices: [0] }]).valid).toBe(true);
    expect(validateDependencies([{ dependsOnIndices: [0] }]).valid).toBe(false);
    expect(validateDependencies([{ dependsOnIndices: [1] }, { dependsOnIndices: [0] }]).valid).toBe(false);
  });

  test('validateScheduleBlocks & buildDeterministicSchedule enforce bounds, no overlaps, and dependencies', () => {
    const overlap = validateScheduleBlocks(
      [
        { taskId: 1, title: 'A', type: 'task', startTime: '09:00', endTime: '10:30' },
        { taskId: 2, title: 'B', type: 'task', startTime: '10:00', endTime: '11:00' }
      ],
      { startMinutes: 540, endMinutes: 780 }
    );
    expect(overlap.valid).toBe(false);

    const outOfBounds = validateScheduleBlocks(
      [{ taskId: 1, title: 'A', type: 'task', startTime: '09:00', endTime: '14:00' }],
      { startMinutes: 540, endMinutes: 780 }
    );
    expect(outOfBounds.valid).toBe(false);

    const built = buildDeterministicSchedule(
      [
        { id: 1, title: 'Prereq', priority: 'low', status: 'todo', priority_score: 20, estimated_minutes: 60 },
        { id: 2, title: 'Dependent', priority: 'high', status: 'todo', priority_score: 95, estimated_minutes: 60 }
      ],
      [{ task_id: 2, depends_on_task_id: 1 }],
      { startMinutes: 540, endMinutes: 780 }
    );
    expect(built[0].taskId).toBe(1);
    expect(built[1].type).toBe('break');
    expect(built[2].taskId).toBe(2);
  });

  test('evaluateTaskRisk distinguishes heuristic vs historical+heuristic predictions', () => {
    const now = new Date('2026-12-21T10:00:00');
    const high = evaluateTaskRisk(
      { title: 'API Auth', status: 'todo', due_date: '2026-12-21', estimated_minutes: 240 },
      { unfinishedPrereqs: 1, pendingWorkloadCount: 5, historicalSampleCount: 2, now }
    );
    expect(high.riskLevel).toBe('High');
    expect(high.basis).toBe('heuristic');

    const hist = evaluateTaskRisk(
      { title: 'Deploy', status: 'todo', due_date: '2026-12-23', estimated_minutes: 120 },
      { unfinishedPrereqs: 0, pendingWorkloadCount: 4, historicalSampleCount: 8, historicalAvgHours: 16, now }
    );
    expect(hist.basis).toBe('historical+heuristic');
    expect(hist.reason).toContain('historical avg');
  });

  test('buildFallbackRecommendation summarizes SQL productivity metrics accurately', () => {
    const rec = buildFallbackRecommendation({
      totalTasks: 10,
      overdueTasks: 2,
      completionPercentage: 40,
      pendingTasks: 6,
      delayedCategories: [{ category: 'DSA', overdueCount: 2 }]
    });
    expect(rec).toContain('2 overdue');
    expect(rec).toContain('DSA');
  });

  test('buildTwinSummaryFallback summarizes personal peak day and velocity', () => {
    const summary = buildTwinSummaryFallback({
      completedCount: 6,
      peakDay: 'Monday',
      peakTimeWindow: 'Morning (05:00–11:59)',
      weeklyVelocity: 0.86,
      topCategory: 'DSA'
    });
    expect(summary).toContain('Monday');
    expect(summary).toContain('0.86');
    expect(summary).toContain('DSA');
  });

  test('buildDeterministicReplan reschedules overdue tasks into open slots respecting dependencies', () => {
    const baseDate = new Date('2026-12-21T10:00:00');
    const overdue = [
      { id: 1, title: 'Prereq', priority: 'low', due_date: '2026-12-19' },
      { id: 2, title: 'Dependent', priority: 'high', due_date: '2026-12-20' }
    ];
    const proposals = buildDeterministicReplan(
      overdue,
      overdue,
      [{ task_id: 2, depends_on_task_id: 1 }],
      { baseDate, maxTasksPerDay: 1 }
    );
    expect(proposals).toHaveLength(2);
    expect(proposals[0].newDueDate >= '2026-12-21').toBe(true);
    expect(proposals[1].newDueDate > proposals[0].newDueDate).toBe(true);
  });
});
