# WorkSphere AI – Intelligent Task Management & Productivity Platform

**Live Demo:** [https://worksphere-ai.duckdns.org](https://worksphere-ai.duckdns.org)  
**Backend API:** [https://smart-task-manager-api-7agh.onrender.com/health](https://smart-task-manager-api-7agh.onrender.com/health)

WorkSphere AI is a full-stack, AI-powered SaaS productivity platform built with **React 19, TypeScript, Node.js, Express, PostgreSQL, Socket.io, Recharts, and Google Gemini / Groq**. It turns natural-language goals (JEE, DSA, SDE interviews, full-stack projects) into structured 15–30 day execution plans, breaks complex tasks into dependency-validated subtasks, scores priorities algorithmically, builds conflict-free daily schedules, and provides Digital Twin analytics and workflow automation.

---

## Key Features

1. **Multi-Agent AI Plan Generator & Study Guides** — 4-Agent pipeline (**Planner → Prioritizer → Scheduler → Critic**) generating 15–30 day plans with recommended **study styles**, **useful files**, **curated study resources**, a **Review & Edit** step, and 1-click **Markdown (`.md`) Study Guide** export.
2. **AI Task Breakdown & Workflow Automation** — Splits large tasks into subtasks with completion criteria and cycle-free parent-child dependencies; completing a prerequisite automatically unblocks and re-scores dependent tasks.
3. **3-Column Drag-and-Drop Kanban + List View** — Move tasks across **To Do**, **In Progress**, and **Done**, edit task details inline, and view dependency blocker badges (`🔒 Blocked by`).
4. **30-Day Plan Sheet + AI Auto-Replanning** — Rolling 30-day schedule table with CSV export and autonomous overdue-task rebalancing.
5. **Autonomous AI Cycle** — 1-click workflow (`POST /api/ai/autonomous-run`) that prioritizes tasks, replans overdue items, and saves today's schedule.
6. **AI Smart Daily Scheduler + Google Calendar** — Generates conflict-free time-blocked schedules with breaks, 1-click **Google Calendar** links, and `.ics` calendar export.
7. **Digital Twin, Chief of Staff & Goal Simulator** — Behavioral velocity & peak-window twin, per-project Digital Twins, executive Chief of Staff briefings, and a What-If Goal Achievement Simulator.
8. **AI Productivity Assistant & Knowledge Memory** — Context-grounded chat backed by PostgreSQL queries, persisted conversation history, and user-managed long-term Knowledge Memory.
9. **Advanced Analytics, Risk Radar & System Evaluation** — SQL-computed Recharts visualizations, explainability metadata, self-learning feedback (`👍 / 👎`), heuristic/historical deadline risk radar, and 8 live System Evaluation Metrics.
10. **Enterprise Security, RBAC & Developer API** — JWT + RBAC (`admin`, `manager`, `user`), Helmet, rate limiting, audit logs, `X-Request-Id` observability, `/api/v1/tasks` API keys, and outbound `task.completed` webhooks.
11. **Night / Dark Mode SaaS UI** — Auto-hide Left Sidebar, Day/Night toggle, and `Ctrl+K` Natural Language Command Palette.

---

## Architecture

```mermaid
flowchart LR
  Client["React 19 + TypeScript Client"] -->|"REST + JWT + Socket.io"| API["Express API + Helmet + RBAC + Rate Limiter"]
  API --> Services["Multi-Agent & Deterministic Services + Zod + EventBus"]
  Services --> DB[("PostgreSQL (Supabase)")]
  Services --> AI["AI Provider (Gemini / Groq + TTL Cache)"]
  Services --> Hooks["Outbound Webhooks + Developer API v1"]
```

---

## Tech Stack

- **Frontend**: React 19, TypeScript, React Router, Recharts, Socket.io Client, React Hot Toast, CSS3
- **Backend**: Node.js, Express, JWT (`jsonwebtoken`), `bcryptjs`, Zod, Helmet, `express-rate-limit`, Socket.io
- **Database**: PostgreSQL (`pg`) with 7 idempotent SQL migrations
- **AI**: Google Gemini (`@google/generative-ai`) & Groq (`groq-sdk`) with timeout failover, TTL caching, and token telemetry
- **Testing & DevOps**: Jest, Supertest, Playwright, Docker, Docker Compose, Nginx, GitHub Actions CI

---

## Local Setup

### 1. Backend
```bash
cd server
npm install
cp .env.example .env   # Add DATABASE_URL, JWT_SECRET, GEMINI_API_KEY
npm run migrate
npm run dev
```

### 2. Frontend
```bash
cd client
npm install --legacy-peer-deps
npm start
```

### 3. Run Tests
```bash
# Backend unit & integration tests (mocked AI & DB)
cd server
npm test

# Frontend production build
cd client
npm run build

# Frontend E2E tests (with app running on localhost:3000)
cd client
npm run test:e2e
```

---

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Render, Vercel, Docker Compose, and full API documentation.
