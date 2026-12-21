import React from 'react';
import { NavSection } from './Sidebar';

interface AboutProjectProps {
  onNavigate: (section: NavSection) => void;
}

export default function AboutProject({ onNavigate }: AboutProjectProps) {
  return (
    <div className="about-wrapper">
      <div className="about-hero">
        <h2>About WorkSphere AI</h2>
        <p>
          WorkSphere AI is a full-stack, AI-powered SaaS productivity platform that combines a 4-Agent AI Pipeline,
          deterministic prioritization & scheduling algorithms, Digital Twin analytics, and workflow automation
          to turn any goal (JEE, DSA, SDE interviews, or full-stack projects) into structured execution.
        </p>
      </div>

      <div className="about-grid">
        <div className="about-card">
          <h4>🤝 Multi-Agent Plan Generator & Study Guides</h4>
          <p>
            4-Agent pipeline (Planner → Prioritizer → Scheduler → Critic) generating 15–30 day plans with
            recommended study styles, useful files, curated resources, and 1-click Markdown guide export.
          </p>
          <button type="button" className="btn-small" onClick={() => onNavigate('ai-generator')}>
            Open AI Generator
          </button>
        </div>

        <div className="about-card">
          <h4>📋 Drag-and-Drop Kanban & Workflow Automation</h4>
          <p>
            3-column Kanban & List views, inline task editing, AI Task Breakdown, dependency blocker badges,
            and automatic unblocking + priority re-scoring when prerequisite tasks finish.
          </p>
          <button type="button" className="btn-small" onClick={() => onNavigate('board')}>
            Open Task Board
          </button>
        </div>

        <div className="about-card">
          <h4>🕒 Smart Scheduler & Google Calendar</h4>
          <p>
            Generates conflict-free daily focus blocks with breaks within your working hours, validated against
            task dependencies, with 1-click Google Calendar links and <code>.ics</code> export.
          </p>
          <button type="button" className="btn-small" onClick={() => onNavigate('schedule')}>
            Open Smart Schedule
          </button>
        </div>

        <div className="about-card">
          <h4>🧬 Digital Twin, Chief of Staff & Simulator</h4>
          <p>
            Personalized velocity & peak-window twin, Digital Project Twins, executive Chief of Staff briefings,
            and a What-If Goal Achievement Simulator.
          </p>
          <button type="button" className="btn-small" onClick={() => onNavigate('twin')}>
            Open Digital Twin
          </button>
        </div>

        <div className="about-card">
          <h4>🤖 AI Assistant & Knowledge Memory</h4>
          <p>
            Context-grounded assistant backed by PostgreSQL queries, persistent conversation history,
            and user-managed Knowledge Memory across all AI workflows.
          </p>
          <button type="button" className="btn-small" onClick={() => onNavigate('assistant')}>
            Open AI Assistant
          </button>
        </div>

        <div className="about-card">
          <h4>📊 Advanced Analytics & Risk Radar</h4>
          <p>
            SQL-computed completion trends, category performance, focus hours, AI explainability & feedback,
            and heuristic/historical deadline risk predictions.
          </p>
          <button type="button" className="btn-small" onClick={() => onNavigate('insights')}>
            Open Insights
          </button>
        </div>
      </div>

      <div className="about-card" style={{ marginBottom: '16px' }}>
        <h4>🛠️ Production Tech Stack & Enterprise Architecture</h4>
        <ul className="about-list">
          <li><strong>Frontend:</strong> React 19, TypeScript, React Router, Recharts, Socket.io Client, Night/Day Mode, <code>Ctrl+K</code> NL Command Palette</li>
          <li><strong>Backend:</strong> Node.js, Express.js, JWT + RBAC, Helmet, Rate Limiting, Zod, EventBus, Observability (<code>X-Request-Id</code>)</li>
          <li><strong>Database:</strong> PostgreSQL (<code>pg</code>) with 7 idempotent migrations on Supabase</li>
          <li><strong>AI Layer:</strong> Google Gemini & Groq provider abstraction with TTL cache, token telemetry, and self-learning feedback</li>
          <li><strong>Integrations & DevOps:</strong> Developer API (<code>/api/v1/tasks</code>), Outbound Webhooks, Jest, Supertest, Playwright, Docker, GitHub Actions</li>
        </ul>
      </div>

      <div className="about-roadmap">
        <h4>✅ Live Platform Capabilities</h4>
        <div className="roadmap-pills">
          <span className="pill pill-priority-low">Autonomous AI Cycle</span>
          <span className="pill pill-priority-low">AI Auto-Replanning</span>
          <span className="pill pill-priority-low">30-Day Plan Sheet + CSV</span>
          <span className="pill pill-priority-low">RBAC & Audit Logs</span>
          <span className="pill pill-priority-low">8 System Evaluation Metrics</span>
        </div>
      </div>
    </div>
  );
}
