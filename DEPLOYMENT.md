# WorkSphere AI – Deployment & API Guide

## 1. Environment Variables

### Backend (`server/.env`)
See `server/.env.example`:
- `PORT=5000`
- `JWT_SECRET=<strong-random-secret>`
- `DATABASE_URL=<postgresql-connection-string>`
- `GEMINI_API_KEY=<your-google-ai-studio-key>`
- `GEMINI_MODEL=gemini-flash-lite-latest`
- `GROQ_API_KEY=<optional-groq-key>`
- `GROQ_MODEL=llama-3.3-70b-versatile`
- `AI_REQUEST_TIMEOUT_MS=45000`
- `AI_MAX_RETRIES=2`

### Frontend (`client/.env`)
See `client/.env.example`:
- `REACT_APP_API_URL=https://your-backend-url.onrender.com`

---

## 2. Database Migrations
Run all idempotent SQL migrations in `server/src/migrations/`:
```bash
cd server
npm run migrate
```

---

## 3. Free Cloud Deployment (Render + Vercel + Supabase/Neon)
1. **Database**: PostgreSQL on Supabase or Neon (`DATABASE_URL`).
2. **Backend (Render Web Service)**:
   - Root Directory: `server`
   - Build Command: `npm install && npm run migrate`
   - Start Command: `npm start`
   - Health Check Path: `/health`
   - Add all `server/.env` variables in Render → **Environment**.
3. **Frontend (Vercel)**:
   - Root Directory: `client`
   - Install Command: `npm install --legacy-peer-deps`
   - Build Command: `npm run build`
   - Output Directory: `build`
   - Add `REACT_APP_API_URL` pointing to your Render backend URL.

---

## 4. Docker Deployment
```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend: `http://localhost:5000` (`GET /health`)

---

## 5. API Reference

### Authentication
- `POST /api/auth/register` — `{ username, email, password }`
- `POST /api/auth/login` — `{ email, password }`

### Tasks
- `GET /api/tasks` — List authenticated user's tasks
- `POST /api/tasks` — Create task
- `PUT /api/tasks/:id` — Update task (`status`, `title`, `description`, `priority`)
- `DELETE /api/tasks/:id` — Delete task

### WorkSphere AI Endpoints (JWT + Rate Limited)
- `POST /api/ai/generate-tasks` — Generate reviewable 15–30 day plan from natural language
- `POST /api/ai/save-generated-tasks` — Save reviewed plan & dependencies transactionally
- `POST /api/ai/breakdown-task` — Break down a task into subtasks with completion criteria
- `POST /api/ai/save-breakdown` — Save reviewed subtasks & dependency DAG
- `POST /api/ai/prioritize-tasks` — Deterministic 0–100 priority scoring + AI focus summary
- `POST /api/ai/generate-schedule` — Generate validated non-overlapping daily schedule
- `POST /api/ai/save-schedule` — Save daily schedule
- `GET /api/ai/schedule?date=YYYY-MM-DD` — Retrieve saved daily schedule
- `POST /api/ai/assistant` — Context-grounded AI Productivity Assistant
- `GET /api/ai/assistant/history` — Retrieve conversation history
- `GET /api/ai/productivity-insights` — SQL-computed analytics + AI recommendations
- `GET /api/ai/deadline-risks` — Heuristic/historical deadline risk analysis
- `GET /health` — Service health check
