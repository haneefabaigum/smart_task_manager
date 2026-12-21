import React from 'react';

interface AboutProjectProps {
  onNavigate: (section: 'ai-generator' | 'board' | 'plan-sheet') => void;
}

export default function AboutProject({ onNavigate }: AboutProjectProps) {
  return (
    <div className="about-wrapper">
      <div className="about-hero">
        <h2>About WorkSphere AI</h2>
        <p>
          WorkSphere AI is an intelligent full-stack productivity platform that turns natural-language goals
          into structured, actionable 15–30 day execution plans, parent-child subtasks, and trackable daily schedules.
        </p>
      </div>

      <div className="about-grid">
        <div className="about-card">
          <h4>✨ AI Goal-to-Plan Generator</h4>
          <p>
            Describe any goal (e.g., <em>"15-day Amazon SDE interview prep, 3 hrs/day"</em>) and review or edit
            AI-generated tasks, priorities, durations, and dates before saving to PostgreSQL.
          </p>
          <button type="button" className="btn-small" onClick={() => onNavigate('ai-generator')}>
            Open AI Generator
          </button>
        </div>

        <div className="about-card">
          <h4>⚡ Smart Task Breakdown</h4>
          <p>
            Split large tasks into focused subtasks with completion criteria and validated, cycle-free
            parent-child dependencies.
          </p>
          <button type="button" className="btn-small" onClick={() => onNavigate('board')}>
            Open Task Board
          </button>
        </div>

        <div className="about-card">
          <h4>📅 30-Day Plan Sheet</h4>
          <p>
            View your scheduled tasks day-by-day across a 30-day rolling window with category tags,
            priority indicators, and one-click status updates.
          </p>
          <button type="button" className="btn-small" onClick={() => onNavigate('plan-sheet')}>
            Open Plan Sheet
          </button>
        </div>

        <div className="about-card">
          <h4>🛠️ Architecture & Tech Stack</h4>
          <ul className="about-list">
            <li><strong>Frontend:</strong> React, TypeScript, React Router, Toast UX</li>
            <li><strong>Backend:</strong> Node.js, Express, JWT Auth, Rate Limiting, Zod</li>
            <li><strong>Database:</strong> PostgreSQL with relational task dependencies</li>
            <li><strong>AI Layer:</strong> Centralized Gemini provider with timeout failover</li>
          </ul>
        </div>
      </div>

      <div className="about-roadmap">
        <h4>🚀 Upcoming Intelligence Modules</h4>
        <div className="roadmap-pills">
          <span className="pill pill-muted">Module 3: Smart Prioritization (0–100 Score)</span>
          <span className="pill pill-muted">Module 4: AI Daily Scheduling</span>
          <span className="pill pill-muted">Module 5: AI Productivity Assistant</span>
          <span className="pill pill-muted">Module 6: Analytics & Insights</span>
          <span className="pill pill-muted">Module 7: Deadline Risk Prediction</span>
        </div>
      </div>
    </div>
  );
}
