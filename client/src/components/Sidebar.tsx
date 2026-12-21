import React from 'react';
import { Link } from 'react-router-dom';

export type NavSection =
  | 'overview'
  | 'ai-generator'
  | 'board'
  | 'prioritize'
  | 'schedule'
  | 'assistant'
  | 'twin'
  | 'insights'
  | 'risks'
  | 'plan-sheet'
  | 'admin'
  | 'about';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  token: string | null;
  user: { username?: string } | null;
  taskCount: number;
  doneCount: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

const CORE_ITEMS: { id: NavSection; icon: string; label: string }[] = [
  { id: 'overview', icon: '🏠', label: 'Overview' },
  { id: 'board', icon: '📋', label: 'Task Board' },
  { id: 'plan-sheet', icon: '📅', label: '30-Day Plan Sheet' }
];

const AI_ITEMS: { id: NavSection; icon: string; label: string }[] = [
  { id: 'ai-generator', icon: '✨', label: 'AI Plan Generator' },
  { id: 'prioritize', icon: '🎯', label: 'Smart Prioritization' },
  { id: 'schedule', icon: '🕒', label: 'Smart Schedule' },
  { id: 'assistant', icon: '🤖', label: 'AI Assistant Chat' },
  { id: 'twin', icon: '🧬', label: 'Digital Twin & Chief' },
  { id: 'insights', icon: '📊', label: 'Productivity Insights' },
  { id: 'risks', icon: '⚠️', label: 'Deadline Risk Radar' }
];

const SYSTEM_ITEMS: { id: NavSection; icon: string; label: string }[] = [
  { id: 'admin', icon: '🛡️', label: 'Admin Panel' },
  { id: 'about', icon: 'ℹ️', label: 'About WorkSphere AI' }
];

export default function Sidebar({
  activeSection,
  onSelectSection,
  isOpen,
  onOpen,
  onClose,
  token,
  user,
  taskCount,
  doneCount,
  theme,
  onToggleTheme
}: SidebarProps) {
  const completionPct = taskCount > 0 ? Math.round((doneCount / taskCount) * 100) : 0;

  const renderGroup = (title: string, items: { id: NavSection; icon: string; label: string }[]) => (
    <div className="sidebar-group">
      <div className="sidebar-group-label">{title}</div>
      <nav className="sidebar-nav" aria-label={title}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`sidebar-link ${activeSection === item.id ? 'active' : ''}`}
            onClick={() => {
              onSelectSection(item.id);
              onClose();
            }}
          >
            <span className="sidebar-icon">{item.icon}</span>
            <span className="sidebar-label">{item.label}</span>
            {item.id === 'board' && token && <span className="sidebar-badge">{taskCount}</span>}
          </button>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      {!isOpen && (
        <div
          className="sidebar-edge-trigger"
          onMouseEnter={onOpen}
          title="Move here to open sidebar"
        />
      )}
      {isOpen && <div className="sidebar-backdrop" onClick={onClose} />}
      <aside className={`sidebar ${isOpen ? 'open' : ''}`} onMouseLeave={onClose}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-row">
            <div className="sidebar-logo">🎯 WorkSphere AI</div>
            <span className="ai-status-pill">
              <span className="ai-status-dot" />
              AI Ready
            </span>
          </div>
          <span className="sidebar-tagline">Intelligent Productivity SaaS</span>
        </div>

        {token && (
          <div className="sidebar-progress-box">
            <div className="sidebar-progress-top">
              <span>Goal Progress</span>
              <strong>{completionPct}%</strong>
            </div>
            <div className="sidebar-progress-track">
              <div className="sidebar-progress-fill" style={{ width: `${completionPct}%` }} />
            </div>
            <div className="sidebar-progress-sub">
              {doneCount} of {taskCount} tasks completed
            </div>
          </div>
        )}

        <div className="sidebar-scroll-groups">
          {renderGroup('CORE WORKSPACE', CORE_ITEMS)}
          {renderGroup('AI INTELLIGENCE', AI_ITEMS)}
          {renderGroup('SYSTEM & ADMIN', SYSTEM_ITEMS)}
        </div>

        <div className="sidebar-footer">
          <button type="button" className="sidebar-theme-btn" onClick={onToggleTheme}>
            {theme === 'dark' ? '☀️ Switch to Day Mode' : '🌙 Switch to Night Mode'}
          </button>

          {token ? (
            <div className="sidebar-user">
              <div className="sidebar-user-name">👋 {user?.username || 'User'}</div>
              <button
                type="button"
                className="sidebar-logout"
                onClick={() => {
                  localStorage.removeItem('token');
                  localStorage.removeItem('user');
                  window.location.href = '/';
                }}
              >
                Logout
              </button>
            </div>
          ) : (
            <div className="sidebar-auth-links">
              <Link to="/login" className="btn-nav-outline">Login</Link>
              <Link to="/register" className="btn-nav-primary">Register</Link>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
