import React, { useState } from 'react';

interface KanbanTask {
  id: number;
  title: string;
  description: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  category?: string | null;
  estimated_minutes?: number | null;
  due_date?: string | null;
  priority_score?: number | null;
  blocked_by_titles?: string[];
}

interface KanbanBoardProps {
  tasks: KanbanTask[];
  onMoveTask: (id: number, newStatus: 'todo' | 'in-progress' | 'done') => void;
  onEditTask: (task: KanbanTask) => void;
  onBreakdownTask: (task: KanbanTask) => void;
  onDeleteTask: (id: number) => void;
  breakingDownId: number | null;
}

const COLUMNS: { id: 'todo' | 'in-progress' | 'done'; title: string; dotColor: string }[] = [
  { id: 'todo', title: '📝 To Do', dotColor: '#f59e0b' },
  { id: 'in-progress', title: '⚡ In Progress', dotColor: '#38bdf8' },
  { id: 'done', title: '✅ Done', dotColor: '#34d399' }
];

export default function KanbanBoard({
  tasks,
  onMoveTask,
  onEditTask,
  onBreakdownTask,
  onDeleteTask,
  breakingDownId
}: KanbanBoardProps) {
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  const handleDrop = (targetStatus: 'todo' | 'in-progress' | 'done') => {
    setDragOverCol(null);
    if (draggedTaskId === null) return;
    const task = tasks.find((t) => t.id === draggedTaskId);
    if (task && task.status !== targetStatus) {
      onMoveTask(task.id, targetStatus);
    }
    setDraggedTaskId(null);
  };

  return (
    <div className="kanban-grid">
      {COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.id);
        return (
          <div
            key={col.id}
            className={`kanban-column ${dragOverCol === col.id ? 'kanban-drag-over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverCol(col.id);
            }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={() => handleDrop(col.id)}
          >
            <div className="kanban-col-header">
              <span className="kanban-col-title">
                <span className="kanban-dot" style={{ backgroundColor: col.dotColor }} />
                {col.title}
              </span>
              <span className="sidebar-badge">{colTasks.length}</span>
            </div>

            <div className="kanban-cards">
              {colTasks.length === 0 ? (
                <div className="kanban-empty">Drop tasks here</div>
              ) : (
                colTasks.map((task) => (
                  <div
                    key={task.id}
                    className={`kanban-card ${draggedTaskId === task.id ? 'kanban-dragging' : ''}`}
                    draggable
                    onDragStart={() => setDraggedTaskId(task.id)}
                    onDragEnd={() => {
                      setDraggedTaskId(null);
                      setDragOverCol(null);
                    }}
                  >
                    <div className="kanban-card-top">
                      <span className={`pill pill-priority-${task.priority}`}>{task.priority}</span>
                      {task.priority_score != null && (
                        <span className="pill pill-muted">{task.priority_score}/100</span>
                      )}
                    </div>
                    <h4 className="kanban-card-title">{task.title}</h4>
                    {task.description && <p className="kanban-card-desc">{task.description}</p>}
                    {task.blocked_by_titles && task.blocked_by_titles.length > 0 && (
                      <p className="ai-warning-text" style={{ fontSize: '11.5px', marginBottom: '6px' }}>
                        🔒 Blocked by: {task.blocked_by_titles.join(', ')}
                      </p>
                    )}
                    {(task.category || task.due_date) && (
                      <p className="task-meta" style={{ marginBottom: '8px' }}>
                        {task.category ? `📁 ${task.category}` : ''}
                        {task.category && task.due_date ? ' · ' : ''}
                        {task.due_date ? `📅 ${String(task.due_date).slice(0, 10)}` : ''}
                      </p>
                    )}
                    <div className="kanban-card-actions">
                      <button
                        type="button"
                        className="btn-secondary btn-small"
                        onClick={() => onEditTask(task)}
                      >
                        ✏️
                      </button>
                      {task.status !== 'done' && (
                        <button
                          type="button"
                          className="btn-small"
                          onClick={() => onBreakdownTask(task)}
                          disabled={breakingDownId === task.id}
                        >
                          {breakingDownId === task.id ? '...' : '⚡ Break Down'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="delete-btn btn-small"
                        onClick={() => onDeleteTask(task.id)}
                      >
                        🗑
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
