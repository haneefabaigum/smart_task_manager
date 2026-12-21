const { z } = require('zod');

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalDateString = z
  .string()
  .regex(isoDateRegex, 'Date must be YYYY-MM-DD')
  .nullable()
  .optional();

const priorityEnum = z.enum(['low', 'medium', 'high']);

const resourceSchema = z.object({
  title: z.string().trim().min(2).max(200),
  type: z.enum(['article', 'video', 'practice', 'course', 'docs']).optional().default('article'),
  url: z.string().trim().max(500).optional().default('')
});

const generateTasksInputSchema = z.object({
  goal: z
    .string({ required_error: 'Goal description is required' })
    .trim()
    .min(5, 'Goal must be at least 5 characters')
    .max(1000, 'Goal must be at most 1000 characters')
});

const generatedSubtaskSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).default(''),
  priority: priorityEnum.default('medium'),
  estimatedMinutes: z.number().int().min(5).max(4800).default(60),
  suggestedStartDate: optionalDateString,
  suggestedDueDate: optionalDateString,
  category: z.string().trim().max(80).default('General'),
  dependsOnIndices: z.array(z.number().int().min(0)).max(10).default([]),
  resources: z.array(resourceSchema).max(4).optional().default([])
});

const generatedMainTaskSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1500).default(''),
  category: z.string().trim().max(80).default('General'),
  priority: priorityEnum.default('medium'),
  estimatedMinutes: z.number().int().min(15).max(20000).default(180),
  suggestedStartDate: optionalDateString,
  suggestedDueDate: optionalDateString,
  resources: z.array(resourceSchema).max(5).optional().default([])
});

const generatedPlanSchema = z.object({
  mainTask: generatedMainTaskSchema,
  subtasks: z.array(generatedSubtaskSchema).min(1).max(30),
  studyStyle: z.string().trim().max(300).optional().default(''),
  recommendedFiles: z.array(z.string().trim().max(200)).max(6).optional().default([])
});

const saveGeneratedTasksInputSchema = z.object({
  mainTask: generatedMainTaskSchema,
  subtasks: z.array(generatedSubtaskSchema).min(1).max(30)
});

const breakdownTaskInputSchema = z.object({
  taskId: z.coerce.number().int().positive('Valid taskId is required')
});

const breakdownSubtaskSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).default(''),
  estimatedMinutes: z.number().int().min(5).max(4800).default(60),
  priority: priorityEnum.default('medium'),
  dependsOnIndices: z.array(z.number().int().min(0)).max(10).default([]),
  completionCriteria: z.string().trim().min(2).max(500).default('Task verified and completed')
});

const breakdownPlanSchema = z.object({
  subtasks: z.array(breakdownSubtaskSchema).min(2).max(12)
});

const saveBreakdownInputSchema = z.object({
  parentTaskId: z.coerce.number().int().positive('Valid parentTaskId is required'),
  subtasks: z.array(breakdownSubtaskSchema).min(1).max(12)
});

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const generateScheduleInputSchema = z.object({
  scheduleDate: z.string().regex(isoDateRegex, 'scheduleDate must be YYYY-MM-DD'),
  availableHours: z.coerce.number().min(0.5, 'At least 0.5 hours required').max(16, 'Max 16 hours per day'),
  startTime: z.string().regex(timeRegex, 'startTime must be HH:MM').default('09:00'),
  instruction: z.string().trim().max(500).optional().default('')
});

const scheduleBlockSchema = z.object({
  taskId: z.number().int().positive().nullable().optional().default(null),
  title: z.string().trim().min(1).max(200),
  type: z.enum(['task', 'break']).default('task'),
  startTime: z.string().regex(timeRegex, 'startTime must be HH:MM'),
  endTime: z.string().regex(timeRegex, 'endTime must be HH:MM'),
  durationMinutes: z.number().int().min(5).max(960),
  reason: z.string().trim().max(300).optional().default('')
});

const saveScheduleInputSchema = z.object({
  scheduleDate: z.string().regex(isoDateRegex, 'scheduleDate must be YYYY-MM-DD'),
  blocks: z.array(scheduleBlockSchema).min(1, 'Schedule must contain at least one block')
});

const assistantInputSchema = z.object({
  message: z
    .string({ required_error: 'Message is required' })
    .trim()
    .min(2, 'Message must be at least 2 characters')
    .max(1000, 'Message must be at most 1000 characters'),
  conversationId: z.coerce.number().int().positive().nullable().optional()
});

const memoryInputSchema = z.object({
  content: z
    .string({ required_error: 'Memory content is required' })
    .trim()
    .min(3, 'Memory must be at least 3 characters')
    .max(300, 'Memory must be at most 300 characters'),
  category: z.enum(['preference', 'goal', 'schedule', 'context']).optional().default('preference')
});

const applyReplanInputSchema = z.object({
  updates: z
    .array(
      z.object({
        taskId: z.coerce.number().int().positive(),
        newDueDate: z.string().regex(isoDateRegex, 'newDueDate must be YYYY-MM-DD')
      })
    )
    .min(1, 'At least one replan update is required')
});

const multiAgentInputSchema = z.object({
  goal: z
    .string({ required_error: 'Goal description is required' })
    .trim()
    .min(5, 'Goal must be at least 5 characters')
    .max(1000, 'Goal must be at most 1000 characters'),
  dailyHours: z.coerce.number().min(1).max(16).optional().default(4)
});

module.exports = {
  generateTasksInputSchema,
  generatedPlanSchema,
  saveGeneratedTasksInputSchema,
  breakdownTaskInputSchema,
  breakdownPlanSchema,
  saveBreakdownInputSchema,
  generateScheduleInputSchema,
  scheduleBlockSchema,
  saveScheduleInputSchema,
  assistantInputSchema,
  memoryInputSchema,
  applyReplanInputSchema,
  multiAgentInputSchema
};
