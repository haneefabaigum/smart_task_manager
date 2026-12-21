const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const getHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
};

export interface StudyResource {
  title: string;
  type: string;
  url?: string;
}

export interface GeneratedMainTask {
  title: string;
  description: string;
  category: string;
  priority: 'low' | 'medium' | 'high';
  estimatedMinutes: number;
  suggestedStartDate?: string | null;
  suggestedDueDate?: string | null;
  alreadyExists?: boolean;
  resources?: StudyResource[];
}

export interface GeneratedSubtask {
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  estimatedMinutes: number;
  suggestedStartDate?: string | null;
  suggestedDueDate?: string | null;
  category: string;
  dependsOnIndices: number[];
  resources?: StudyResource[];
}

export interface GeneratedPlanResponse {
  mainTask: GeneratedMainTask;
  subtasks: GeneratedSubtask[];
  studyStyle?: string;
  recommendedFiles?: string[];
  duplicateTitlesSkipped: string[];
  meta?: {
    provider?: string;
    model?: string;
  };
}

export interface BreakdownSubtask {
  title: string;
  description: string;
  estimatedMinutes: number;
  priority: 'low' | 'medium' | 'high';
  dependsOnIndices: number[];
  completionCriteria: string;
}

export interface BreakdownResponse {
  parentTask: { id: number; title: string; description?: string };
  subtasks: BreakdownSubtask[];
}

export interface ScheduleBlock {
  taskId?: number | null;
  title: string;
  type: 'task' | 'break';
  startTime: string;
  endTime: string;
  durationMinutes: number;
  reason?: string;
}

export const api = {
  async getTasks() {
    const res = await fetch(`${API_URL}/api/tasks`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch tasks');
    return res.json();
  },

  async createTask(taskData: { title: string; description?: string; priority?: string }) {
    const res = await fetch(`${API_URL}/api/tasks`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(taskData)
    });
    if (!res.ok) throw new Error('Failed to create task');
    return res.json();
  },

  async updateTask(
    id: number,
    updates: {
      status?: string;
      title?: string;
      description?: string;
      priority?: string;
      category?: string | null;
      estimated_minutes?: number | null;
      due_date?: string | null;
    }
  ) {
    const res = await fetch(`${API_URL}/api/tasks/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(updates)
    });
    if (!res.ok) throw new Error('Failed to update task');
    return res.json();
  },

  async deleteTask(id: number) {
    const res = await fetch(`${API_URL}/api/tasks/${id}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to delete task');
    return res.json();
  },

  async generateAiTasks(goal: string) {
    const res = await fetch(`${API_URL}/api/tasks/ai-generate`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ goal })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate AI tasks');
    }
    return res.json();
  },

  async generateAiPlan(goal: string): Promise<GeneratedPlanResponse> {
    const res = await fetch(`${API_URL}/api/ai/generate-tasks`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ goal })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate AI task plan');
    }
    return res.json();
  },

  async saveAiPlan(plan: { mainTask: GeneratedMainTask; subtasks: GeneratedSubtask[] }) {
    const res = await fetch(`${API_URL}/api/ai/save-generated-tasks`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(plan)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save AI task plan');
    }
    return res.json();
  },

  async breakdownTask(taskId: number): Promise<BreakdownResponse> {
    const res = await fetch(`${API_URL}/api/ai/breakdown-task`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ taskId })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to break down task');
    }
    return res.json();
  },

  async saveBreakdown(parentTaskId: number, subtasks: BreakdownSubtask[]) {
    const res = await fetch(`${API_URL}/api/ai/save-breakdown`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ parentTaskId, subtasks })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save subtasks');
    }
    return res.json();
  },

  async prioritizeTasks() {
    const res = await fetch(`${API_URL}/api/ai/prioritize-tasks`, {
      method: 'POST',
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to prioritize tasks');
    }
    return res.json();
  },

  async generateSchedule(payload: {
    scheduleDate: string;
    availableHours: number;
    startTime: string;
    instruction?: string;
  }) {
    const res = await fetch(`${API_URL}/api/ai/generate-schedule`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate schedule');
    }
    return res.json();
  },

  async saveSchedule(scheduleDate: string, blocks: ScheduleBlock[]) {
    const res = await fetch(`${API_URL}/api/ai/save-schedule`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ scheduleDate, blocks })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save schedule');
    }
    return res.json();
  },

  async getSchedule(date: string) {
    const res = await fetch(`${API_URL}/api/ai/schedule?date=${encodeURIComponent(date)}`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load schedule');
    }
    return res.json();
  },

  async askAssistant(message: string, conversationId?: number | null) {
    const res = await fetch(`${API_URL}/api/ai/assistant`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ message, conversationId: conversationId ?? null })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to contact AI assistant');
    }
    return res.json();
  },

  async getAssistantHistory(conversationId?: number | null) {
    const qs = conversationId ? `?conversationId=${conversationId}` : '';
    const res = await fetch(`${API_URL}/api/ai/assistant/history${qs}`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load chat history');
    }
    return res.json();
  },

  async getProductivityInsights() {
    const res = await fetch(`${API_URL}/api/ai/productivity-insights`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load productivity insights');
    }
    return res.json();
  },

  async getDeadlineRisks() {
    const res = await fetch(`${API_URL}/api/ai/deadline-risks`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to analyze deadline risks');
    }
    return res.json();
  },

  async getAdminOverview() {
    const res = await fetch(`${API_URL}/api/admin/overview`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const error: any = new Error(err.error || 'Failed to load admin overview');
      error.status = res.status;
      throw error;
    }
    return res.json();
  },

  async updateUserRole(userId: number, role: 'user' | 'admin') {
    const res = await fetch(`${API_URL}/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ role })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update user role');
    }
    return res.json();
  },

  async getMemories() {
    const res = await fetch(`${API_URL}/api/ai/memories`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load AI memories');
    }
    return res.json();
  },

  async addMemory(content: string, category: 'preference' | 'goal' | 'schedule' | 'context' = 'preference') {
    const res = await fetch(`${API_URL}/api/ai/memories`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ content, category })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save AI memory');
    }
    return res.json();
  },

  async deleteMemory(id: number) {
    const res = await fetch(`${API_URL}/api/ai/memories/${id}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete AI memory');
    }
    return res.json();
  },

  async getProductivityTwin() {
    const res = await fetch(`${API_URL}/api/ai/productivity-twin`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load AI Productivity Twin');
    }
    return res.json();
  },

  async proposeAutoReplan() {
    const res = await fetch(`${API_URL}/api/ai/auto-replan`, {
      method: 'POST',
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate auto-replan');
    }
    return res.json();
  },

  async applyAutoReplan(updates: { taskId: number; newDueDate: string }[]) {
    const res = await fetch(`${API_URL}/api/ai/apply-replan`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ updates })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to apply replan');
    }
    return res.json();
  },

  async runMultiAgentPlan(goal: string, dailyHours = 4) {
    const res = await fetch(`${API_URL}/api/ai/multi-agent-plan`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ goal, dailyHours })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to run multi-agent pipeline');
    }
    return res.json();
  },

  async runAutonomousCycle(availableHours = 4, startTime = '09:00') {
    const res = await fetch(`${API_URL}/api/ai/autonomous-run`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ availableHours, startTime })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to run autonomous AI cycle');
    }
    return res.json();
  },

  async getPredictiveBriefing() {
    const res = await fetch(`${API_URL}/api/ai/predictive-briefing`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load predictive briefing');
    }
    return res.json();
  },

  async submitAiFeedback(feature: string, rating: 'helpful' | 'not_helpful') {
    const res = await fetch(`${API_URL}/api/ai/feedback`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ feature, rating })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to submit feedback');
    }
    return res.json();
  },

  async getDeveloperKeys() {
    const res = await fetch(`${API_URL}/api/developer/keys`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to load API keys');
    return res.json();
  },

  async createDeveloperKey(name: string) {
    const res = await fetch(`${API_URL}/api/developer/keys`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ name })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create API key');
    }
    return res.json();
  },

  async revokeDeveloperKey(id: number) {
    const res = await fetch(`${API_URL}/api/developer/keys/${id}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to revoke API key');
    return res.json();
  },

  async simulateGoal(dailyHours: number, targetDays: number) {
    const res = await fetch(`${API_URL}/api/ai/simulate-goal`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ dailyHours, targetDays })
    });
    if (!res.ok) throw new Error('Failed to run goal simulator');
    return res.json();
  },

  async getChiefOfStaff() {
    const res = await fetch(`${API_URL}/api/ai/chief-of-staff`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to load Chief of Staff briefing');
    return res.json();
  },

  async getEvaluationMetrics() {
    const res = await fetch(`${API_URL}/api/admin/evaluation-metrics`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to load evaluation metrics');
    return res.json();
  }
};
