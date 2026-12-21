# WorkSphere AI – Intelligent Task Management & Productivity Platform

WorkSphere AI is a full-stack, AI-powered SaaS productivity platform built with **React, TypeScript, Node.js, Express, PostgreSQL, Socket.io, and Google Gemini / Groq**. It turns natural-language goals into structured 15–30 day execution plans, breaks complex tasks into dependency-validated subtasks, scores priorities algorithmically, builds conflict-free daily schedules, and provides analytics and deadline risk predictions.

---

## Key Features

1. **AI Goal-to-Plan Generator** — Converts goals (e.g., *"15-day Amazon SDE interview plan, 3 hrs/day"*) into a structured main goal + subtasks with a **Review & Edit** step before saving.
2. **AI Task Breakdown** — Splits large tasks into subtasks with completion criteria and cycle-free parent-child dependencies.
3. **3-Column Drag-and-Drop Kanban + List View** — Move tasks across **To Do**, **In Progress**, and **Done**, edit task details inline, and view dependency blocker badges (`🔒 Blocked by`).
4. **30-Day Plan Sheet** — Rolling 30-day schedule table with categories, priorities, estimated time, and one-click status updates.
5. **Hybrid Smart Prioritization** — Deterministic `0–100` scoring (`Critical`, `High`, `Medium`, `Low`) factoring in deadline urgency, importance, blocking dependencies, effort, and status, plus an AI focus summary.
6. **AI Smart Daily Scheduler** — Generates non-overlapping time-blocked schedules with breaks, respecting available hours and task dependencies.
7. **AI Productivity Assistant** — Context-grounded chat assistant backed by real PostgreSQL queries and persisted conversation history.
8. **Productivity Insights & Deadline Risk Radar** — SQL-computed metrics visualized with **Recharts**, plus heuristic/historical deadline risk analysis.
9. **Real-Time Multi-Tab Sync** — User-isolated **Socket.io** rooms (`user:${userId}`) for live board updates.
10. **Night / Dark Mode SaaS UI** — Auto-hide Left Sidebar (hover left edge or click `☰`) with Day/Night theme toggle.

---

## Architecture

```mermaid
flowchart LR
  Client["React + TypeScript Client"] -->|"REST + JWT + Socket.io"| API["Express API + Rate Limiter"]
  API --> Services["AI & Algorithmic Services + Zod"]
  Services --> DB[("PostgreSQL")]
  Services --> AI["AI Provider (Gemini / Groq)"]
```

---

## Tech Stack

- **Frontend**: React, TypeScript, React Router, Recharts, Socket.io Client, React Hot Toast
- **Backend**: Node.js, Express, JWT (`jsonwebtoken`), `bcryptjs`, Zod, `express-rate-limit`, Socket.io
- **Database**: PostgreSQL (`pg`) with idempotent SQL migrations
- **AI**: Google Gemini (`@google/generative-ai`) & Groq (`groq-sdk`) with timeout failover and token usage logging
- **Testing & DevOps**: Jest, Supertest, Playwright, Docker, Docker Compose, GitHub Actions CI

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

# Frontend E2E tests (with app running on localhost:3000)
cd client
npm run test:e2e
```

---

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Render, Vercel, Docker Compose, and full API documentation.
