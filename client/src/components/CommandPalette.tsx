import React, { useState, useEffect } from 'react';
import { NavSection } from './Sidebar';

interface CommandItem {
  id: string;
  label: string;
  icon: string;
  action: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSection: (sec: NavSection) => void;
  onToggleTheme: () => void;
  onPrioritizeTasks?: () => void;
  onRunAutonomous?: () => void;
  onQuickAddTask?: (title: string) => void;
}

export default function CommandPalette({
  isOpen,
  onClose,
  onSelectSection,
  onToggleTheme,
  onPrioritizeTasks,
  onRunAutonomous,
  onQuickAddTask
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) setQuery('');
  }, [isOpen]);

  if (!isOpen) return null;

  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();

  // Natural Language Application Control matching
  const nlMatch = lower.match(/^(?:add|create)\s+task[:\s]+(.+)$/i);
  const dynamicCommands: CommandItem[] = [];

  if (nlMatch && nlMatch[1] && onQuickAddTask) {
    const newTitle = trimmed.replace(/^(?:add|create)\s+task[:\s]+/i, '').trim();
    dynamicCommands.push({
      id: 'nl-create-task',
      icon: '➕',
      label: `Create task: "${newTitle}"`,
      action: () => onQuickAddTask(newTitle)
    });
  }

  const commands: CommandItem[] = [
    ...dynamicCommands,
    ...(onRunAutonomous
      ? [{ id: 'nl-autonomous', icon: '⚡', label: 'Run Autonomous AI Cycle (Prioritize + Replan + Schedule)', action: onRunAutonomous }]
      : []),
    ...(onPrioritizeTasks
      ? [{ id: 'nl-prioritize', icon: '🎯', label: 'Prioritize all my tasks now', action: onPrioritizeTasks }]
      : []),
    { id: 'overview', icon: '🏠', label: 'Go to Dashboard Overview', action: () => onSelectSection('overview') },
    { id: 'ai-generator', icon: '✨', label: 'Open AI Plan Generator (Multi-Agent)', action: () => onSelectSection('ai-generator') },
    { id: 'board', icon: '📋', label: 'Open Kanban & Task Board', action: () => onSelectSection('board') },
    { id: 'prioritize', icon: '🎯', label: 'Open Smart Prioritization', action: () => onSelectSection('prioritize') },
    { id: 'schedule', icon: '🕒', label: 'Open Smart Schedule + Google Calendar', action: () => onSelectSection('schedule') },
    { id: 'assistant', icon: '🤖', label: 'Open AI Assistant + Knowledge Memory', action: () => onSelectSection('assistant') },
    { id: 'twin', icon: '🧬', label: 'Open Digital Twin, Chief of Staff & Simulator', action: () => onSelectSection('twin') },
    { id: 'insights', icon: '📊', label: 'Open Advanced Analytics & Insights', action: () => onSelectSection('insights') },
    { id: 'risks', icon: '⚠️', label: 'Open Deadline Risk Radar', action: () => onSelectSection('risks') },
    { id: 'plan-sheet', icon: '📅', label: 'Open 30-Day Plan Sheet + Auto-Replan', action: () => onSelectSection('plan-sheet') },
    { id: 'admin', icon: '🛡️', label: 'Open Admin Control Panel', action: () => onSelectSection('admin') },
    { id: 'theme', icon: '🌗', label: 'Toggle Night / Day Theme', action: onToggleTheme }
  ];

  const filtered = commands.filter((c) =>
    c.label.toLowerCase().includes(lower)
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: '540px', padding: '16px' }} onClick={(e) => e.stopPropagation()}>
        <input
          type="text"
          autoFocus
          placeholder='Try "prioritize", "open schedule", or "create task: Review SQL"...'
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'Enter' && filtered[0]) {
              filtered[0].action();
              onClose();
            }
          }}
          className="modal-input"
          style={{ width: '100%', marginBottom: '12px' }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '320px', overflowY: 'auto' }}>
          {filtered.length === 0 ? (
            <p className="ai-muted-text" style={{ textAlign: 'center', padding: '12px' }}>No matching commands.</p>
          ) : (
            filtered.map((cmd) => (
              <button
                key={cmd.id}
                type="button"
                className="sidebar-link"
                style={{ border: '1px solid var(--border)', background: 'var(--bg-elevated)' }}
                onClick={() => {
                  cmd.action();
                  onClose();
                }}
              >
                <span className="sidebar-icon">{cmd.icon}</span>
                <span className="sidebar-label">{cmd.label}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
