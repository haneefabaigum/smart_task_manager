import React, { useState } from 'react';
import { toast } from 'react-hot-toast';
import { api, GeneratedMainTask, GeneratedSubtask } from '../services/api';

interface AiTaskGeneratorProps {
  onPlanSaved: () => Promise<void>;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

const STARTER_TEMPLATES = [
  {
    label: '📐 JEE 30-Day Study Plan',
    goal: 'Create a 30 days JEE preparation plan covering Physics, Chemistry, and Maths with study style, useful files, and practice resources'
  },
  {
    label: '🧠 Complete DSA Study Plan + Resources',
    goal: 'I want to completely study Data Structures and Algorithms (DSA) in 30 days with curated study resources and practice sheets'
  },
  {
    label: '💼 Amazon SDE 15-Day Prep',
    goal: 'Create a 15 days plan for my Amazon SDE interview, 3 hours daily'
  },
  {
    label: '🚀 Full-Stack Portfolio App',
    goal: 'Build and deploy a full-stack SaaS web application in 14 days'
  }
];

export default function AiTaskGenerator({ onPlanSaved, isAuthenticated, onRequireAuth }: AiTaskGeneratorProps) {
  const [goal, setGoal] = useState('');
  const [useMultiAgent, setUseMultiAgent] = useState(true);
  const [dailyHours, setDailyHours] = useState(4);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mainTask, setMainTask] = useState<GeneratedMainTask | null>(null);
  const [subtasks, setSubtasks] = useState<GeneratedSubtask[]>([]);
  const [skippedNotice, setSkippedNotice] = useState<string[]>([]);
  const [studyStyle, setStudyStyle] = useState<string>('');
  const [recommendedFiles, setRecommendedFiles] = useState<string[]>([]);
  const [pipelineTrace, setPipelineTrace] = useState<{ agent: string; status: string; detail: string }[]>([]);
  const [criticReview, setCriticReview] = useState<{ approved: boolean; summary: string; totalEstimatedHours: number; warnings: string[] } | null>(null);

  const handleGenerate = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (goal.trim().length < 5) {
      toast.error('Please enter at least 5 characters describing your goal.');
      return;
    }

    setGenerating(true);
    const toastId = toast.loading(
      useMultiAgent ? 'Running 4-Agent AI Pipeline (Planner → Prioritizer → Scheduler → Critic)...' : 'Generating structured plan with AI...'
    );
    try {
      if (useMultiAgent) {
        const res = await api.runMultiAgentPlan(goal.trim(), dailyHours);
        setMainTask(res.mainTask);
        setSubtasks(res.subtasks);
        setStudyStyle(res.studyStyle || '');
        setRecommendedFiles(res.recommendedFiles || []);
        setSkippedNotice(res.duplicateTitlesSkipped || []);
        setPipelineTrace(res.pipelineTrace || []);
        setCriticReview(res.criticReview || null);
      } else {
        const plan = await api.generateAiPlan(goal.trim());
        setMainTask(plan.mainTask);
        setSubtasks(plan.subtasks);
        setStudyStyle(plan.studyStyle || '');
        setRecommendedFiles(plan.recommendedFiles || []);
        setSkippedNotice(plan.duplicateTitlesSkipped || []);
        setPipelineTrace([]);
        setCriticReview(null);
      }
      toast.success('Plan ready! Review and edit before saving.', { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate AI plan', { id: toastId });
    } finally {
      setGenerating(false);
    }
  };

  const updateSubtask = (index: number, patch: Partial<GeneratedSubtask>) => {
    setSubtasks((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  };

  const removeSubtask = (index: number) => {
    setSubtasks((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((item) => ({
          ...item,
          dependsOnIndices: (item.dependsOnIndices || [])
            .filter((dep) => dep !== index)
            .map((dep) => (dep > index ? dep - 1 : dep))
        }))
    );
  };

  const handleSave = async () => {
    if (!mainTask || subtasks.length === 0) {
      toast.error('Keep at least one subtask before saving.');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Saving plan to your board...');
    try {
      const res = await api.saveAiPlan({ mainTask, subtasks });
      await onPlanSaved();
      setMainTask(null);
      setSubtasks([]);
      setStudyStyle('');
      setRecommendedFiles([]);
      setSkippedNotice([]);
      setPipelineTrace([]);
      setCriticReview(null);
      setGoal('');
      toast.success(res.message || 'AI plan saved!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'Failed to save AI plan', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setMainTask(null);
    setSubtasks([]);
    setStudyStyle('');
    setRecommendedFiles([]);
    setSkippedNotice([]);
    setPipelineTrace([]);
    setCriticReview(null);
  };

  const handleDownloadGuide = () => {
    if (!mainTask) return;
    const lines = [
      `# ${mainTask.title}`,
      '',
      mainTask.description || '',
      '',
      studyStyle ? `## Recommended Study / Execution Style\n${studyStyle}\n` : '',
      recommendedFiles.length > 0
        ? `## Useful Files & Materials\n${recommendedFiles.map((f) => `- [ ] ${f}`).join('\n')}\n`
        : '',
      '## Action Plan & Checklist',
      ...subtasks.map((s, i) => {
        const resText =
          s.resources && s.resources.length > 0
            ? `\n  - Resources: ${s.resources.map((r) => (r.url ? `[${r.title}](${r.url})` : r.title)).join(', ')}`
            : '';
        return `- [ ] **${i + 1}. ${s.title}** (${s.priority}, ${s.estimatedMinutes} min)${s.suggestedDueDate ? ` — Due ${s.suggestedDueDate}` : ''}\n  ${s.description}${resText}`;
      })
    ];
    const blob = new Blob([lines.filter(Boolean).join('\n')], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${mainTask.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-study-guide.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card add-task">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
        <h3 style={{ marginBottom: 0 }}>✨ WorkSphere AI Task Generator</h3>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={useMultiAgent}
            onChange={(e) => setUseMultiAgent(e.target.checked)}
            style={{ width: 'auto', marginBottom: 0 }}
          />
          🤝 Multi-Agent Pipeline (4 Agents)
        </label>
      </div>
      <div className="ai-subtask-row" style={{ marginBottom: '10px' }}>
        <input
          type="text"
          placeholder="e.g., Create a 15 days plan for my Amazon SDE interview (3 hrs/day)"
          value={goal}
          onFocus={() => {
            if (!isAuthenticated) onRequireAuth();
          }}
          onChange={(e) => setGoal(e.target.value)}
          disabled={generating || saving}
          style={{ flex: 1, marginBottom: 0 }}
        />
        {useMultiAgent && (
          <input
            type="number"
            min={1}
            max={16}
            value={dailyHours}
            onChange={(e) => setDailyHours(Number(e.target.value) || 4)}
            title="Daily hours available"
            style={{ width: '90px', marginBottom: 0 }}
          />
        )}
      </div>
      <button onClick={handleGenerate} disabled={!goal.trim() || generating || saving}>
        {generating ? 'Running AI...' : useMultiAgent ? '🤝 Run Multi-Agent Pipeline' : '✨ Generate Plan'}
      </button>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
        {STARTER_TEMPLATES.map((tpl) => (
          <button
            key={tpl.label}
            type="button"
            className="prompt-chip"
            style={{ width: 'auto' }}
            onClick={() => {
              if (!isAuthenticated) {
                onRequireAuth();
                return;
              }
              setGoal(tpl.goal);
            }}
          >
            {tpl.label}
          </button>
        ))}
      </div>

      {pipelineTrace.length > 0 && (
        <div className="ai-review-box" style={{ marginTop: '14px' }}>
          <div className="ai-review-header">
            <h4>🤝 Multi-Agent Pipeline Trace</h4>
            {criticReview && (
              <span className={`pill ${criticReview.approved ? 'pill-priority-low' : 'pill-score-medium'}`}>
                {criticReview.approved ? '✓ Critic Approved' : '⚠ Review Notes'} · {criticReview.totalEstimatedHours}h total
              </span>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
            {pipelineTrace.map((step, i) => (
              <div key={i} className="ai-subtask-card" style={{ padding: '10px' }}>
                <strong style={{ fontSize: '12.5px' }}>{i + 1}. {step.agent}</strong>
                <p className="ai-muted-text" style={{ marginTop: '4px' }}>{step.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {mainTask && (
        <div className="ai-review-box">
          <div className="ai-review-header">
            <h4>Review & Edit Generated Plan</h4>
            <span className="ai-review-count">{subtasks.length} subtask(s)</span>
          </div>

          {mainTask.alreadyExists && (
            <p className="ai-warning-text">
              A task with this main title already exists. Rename it below before saving.
            </p>
          )}

          {skippedNotice.length > 0 && (
            <p className="ai-muted-text">
              Skipped duplicate subtask(s): {skippedNotice.join(', ')}
            </p>
          )}

          {(studyStyle || recommendedFiles.length > 0) && (
            <div className="ai-subtask-card" style={{ marginBottom: '12px' }}>
              {studyStyle && (
                <p style={{ fontSize: '13px', marginBottom: recommendedFiles.length > 0 ? '6px' : 0 }}>
                  <strong>🎯 Recommended Study Style:</strong> {studyStyle}
                </p>
              )}
              {recommendedFiles.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                  <strong style={{ fontSize: '12.5px' }}>📂 Useful Files:</strong>
                  {recommendedFiles.map((file, i) => (
                    <span key={i} className="pill pill-muted">{file}</span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="ai-main-fields">
            <label className="field-label">Main Goal Title</label>
            <input
              type="text"
              value={mainTask.title}
              onChange={(e) => setMainTask({ ...mainTask, title: e.target.value })}
            />
            <input
              type="text"
              placeholder="Goal description"
              value={mainTask.description}
              onChange={(e) => setMainTask({ ...mainTask, description: e.target.value })}
            />
            <div className="ai-meta-row">
              <input
                type="text"
                placeholder="Category"
                value={mainTask.category}
                onChange={(e) => setMainTask({ ...mainTask, category: e.target.value })}
              />
              <select
                value={mainTask.priority}
                onChange={(e) => setMainTask({ ...mainTask, priority: e.target.value as 'low' | 'medium' | 'high' })}
                className="select-input"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <input
                type="date"
                value={mainTask.suggestedDueDate || ''}
                onChange={(e) => setMainTask({ ...mainTask, suggestedDueDate: e.target.value || null })}
              />
            </div>
            {mainTask.resources && mainTask.resources.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                {mainTask.resources.map((r, i) =>
                  r.url && /^https?:\/\//i.test(r.url) ? (
                    <a
                      key={i}
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pill pill-status-in-progress"
                      style={{ textDecoration: 'none' }}
                    >
                      📚 [{r.type}] {r.title} ↗
                    </a>
                  ) : (
                    <span key={i} className="pill pill-muted">
                      📚 [{r.type}] {r.title}
                    </span>
                  )
                )}
              </div>
            )}
          </div>

          <div className="ai-subtasks-list">
            {subtasks.map((sub, idx) => (
              <div key={idx} className="ai-subtask-card">
                <div className="ai-subtask-row">
                  <input
                    type="text"
                    value={sub.title}
                    onChange={(e) => updateSubtask(idx, { title: e.target.value })}
                    style={{ marginBottom: 0, flex: 1 }}
                  />
                  <select
                    value={sub.priority}
                    onChange={(e) => updateSubtask(idx, { priority: e.target.value as 'low' | 'medium' | 'high' })}
                    className="select-input"
                  >
                    <option value="low">low</option>
                    <option value="medium">medium</option>
                    <option value="high">high</option>
                  </select>
                  <input
                    type="number"
                    min={5}
                    max={4800}
                    value={sub.estimatedMinutes}
                    onChange={(e) => updateSubtask(idx, { estimatedMinutes: Number(e.target.value) || 30 })}
                    style={{ width: '80px', marginBottom: 0 }}
                    title="Estimated minutes"
                  />
                  <button
                    type="button"
                    className="delete-btn btn-inline"
                    onClick={() => removeSubtask(idx)}
                  >
                    Remove
                  </button>
                </div>
                <input
                  type="text"
                  value={sub.description}
                  onChange={(e) => updateSubtask(idx, { description: e.target.value })}
                  placeholder="Subtask description"
                  style={{ marginBottom: 0, fontSize: '13px', marginTop: '8px' }}
                />
                {sub.resources && sub.resources.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                    {sub.resources.map((r, rIdx) =>
                      r.url && /^https?:\/\//i.test(r.url) ? (
                        <a
                          key={rIdx}
                          href={r.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pill pill-status-in-progress"
                          style={{ textDecoration: 'none' }}
                        >
                          📚 [{r.type}] {r.title} ↗
                        </a>
                      ) : (
                        <span key={rIdx} className="pill pill-muted">
                          📚 [{r.type}] {r.title}
                        </span>
                      )
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="ai-review-actions">
            <button type="button" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save Plan to Board'}
            </button>
            <button type="button" onClick={handleDownloadGuide} className="btn-secondary">
              ⬇ Download Study Guide (.md)
            </button>
            <button
              type="button"
              onClick={handleDiscard}
              disabled={saving}
              className="btn-secondary"
            >
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
