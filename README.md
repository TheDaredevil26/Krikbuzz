# Krikbuzz Live

**Live Demo:** `https://krikbuzz-sgnj.onrender.com`

A real-time, mobile-first cricket match centre built with **Node.js + Express + `ws`**, **PostgreSQL + Prisma**, **Redis Pub/Sub**, **React + Vite + Tailwind CSS**, and **grounded AI**. Features live ball-by-ball commentary, 11-player cricket rules (two batters at the crease, strike/bowler rotation, CRR/RRR, Manhattan chart, full scorecard), over predictions with live leaderboard, moderated fan chat, and grounded AI Q&A.

---

## Setup & Local Run

### 1. Prerequisites
- **Node.js** `20+` (or `22.x`)
- **PostgreSQL** (local or Neon)
- *(Optional)* **Redis** (`redis://` or `rediss://` for multi-instance WebSocket scaling)
- *(Optional)* **Gemini API Key** (`GEMINI_API_KEY` — deterministic local fallbacks run automatically if unset)

### 2. Configure Environment
```bash
cp server/.env.example server/.env
# Edit server/.env with your PostgreSQL DATABASE_URL and JWT_SECRET
# Optional: GEMINI_API_KEY, GEMINI_MODEL=gemini-3.5-flash-lite, REDIS_URL
```

### 3. Install, Push Schema & Seed Database
```bash
npm --prefix server install
npm --prefix client install
cd server
npx prisma db push
npm run seed
cd ..
```

### 4. Run Backend & Frontend
```bash
# Terminal 1: Express + ws server (http://localhost:4000)
npm run dev

# Terminal 2: Vite React PWA client (http://localhost:5173)
npm run dev:client
```

### 5. Multi-Instance Redis Pub/Sub Mode (G1)
```powershell
# Terminal A (Simulator ON, Port 4000):
npm run dev

# Terminal B (Simulator OFF, Port 4001):
$env:PORT=4001; $env:ENABLE_SIMULATOR="false"; npm --prefix server run start
```

### 6. Run Automated Tests & Production Build
```bash
cd server
npm run test:unit       # Scoreboard, cricket rules, prediction scoring, AI grounding, auth
npm run test:contract   # Full REST API contract (auth, RBAC, predictions, chat 422/429, ask)
npm run test:ws         # 50-client <1s fan-out (p50/p95/max) + 10-client disconnect & replay

cd ../client
npm run build           # Vite production build check
```

---

## Test Logins

Seeded via `server/prisma/seed.js`:

| Role | Email | Password | Capabilities |
| --- | --- | --- | --- |
| **ADMIN** | `admin@krikbuzz.live` | `admin123` | All fan features + `+ Simulate Ball` (`POST /api/matches/:id/simulate`) |
| **FAN** | `fan@krikbuzz.live` | `fan123` | Over predictions, leaderboard, fan chat, Ask the Match |

> **Note:** Public signup (`POST /api/auth/signup`) ignores any client-supplied `role` and always creates `FAN` accounts.

---

## Feature Status Table

| ID | Requirement | Status | Implementation Notes |
| --- | --- | --- | --- |
| **M1** | Auth & Roles (`FAN` / `ADMIN`) | Done | `bcryptjs` hashing, JWT Bearer auth (`requireAuth`, `requireRole`), `401`/`403` enforcement |
| **M2** | Live Feed, Simulator & Rules | Done | Monotonic `seq`, 2.5s `demo` loop, 11-player rosters, 2 crease batters, legal-ball overs, CRR/RRR |
| **M3** | Realtime & Reconnect Replay | Done | Native `ws` `/ws?matchId=&since=`, `syncing` buffer, 100-ball ring buffer + Postgres replay |
| **M4** | Predictions & Leaderboard | Done | `0-5`/`6-10`/`11+` buckets, over-lock (`409`), DB unique constraint (`409`), auto-scoring (`10`/`3`/`0`) |
| **M5** | Fan Chat, Rate Limit & Mod | Done | Persisted + WS broadcast, 5 msg/10s sliding window (`429`), AI/regex moderation (`422`) |
| **M6a** | Async Ball Commentary | Done | Non-blocking `generateBallCommentary` patches DB + WS (`{ type: "commentary", seq, commentary }`) |
| **M6b** | Grounded Ask the Match | Done | Deterministic `factSnapshot` from Postgres; strict LLM prompt + refusal for unanswerable queries |
| **M7** | Product Quality & Layout | Done | Light-theme broadcast UI, responsive laptop (`>=1024px`) vs mobile (`<1024px`), `tabular-nums`, ARIA |
| **G1** | Multi-Instance WS Scaling | Done | `ioredis` Pub/Sub (`rediss://` TLS + `maxRetriesPerRequest: null`), graceful local fallback |
| **G2** | AI Innings Summary | Done | Auto-generates 3-highlight summary on innings end and broadcasts via `innings_summary` |
| **Bonus 1** | Wicket Push Notifications | Done | Opt-in toggle in header using Browser `Notification` API + in-app alert banner |
| **Bonus 2** | PWA Offline Scorecard | Done | `manifest.json`, `sw.js` shell caching, `localStorage` scorecard cache with DB-reset detection |
| **Bonus 3** | Voice "Ask the Match" | Done | Web Speech API (`SpeechRecognition`) mic button with listening state & browser fallback |

---

## AI Usage Log

### Development AI Usage
- **Tools Used:** Antigravity + Gemini.
- **Scope:** Used to scaffold the Express/Prisma/Vite structure, implement and verify REST/WebSocket contract adherence, refactor the cricket rules engine (11-player squads, strike/bowler rotation, target chase, completed match seeding), and generate unit, contract, and 50-client WebSocket load tests.
- **Verification:** Every generated route, formula, and UI component was reviewed and verified by running `test:unit`, `test:contract`, `test:ws`, and `vite build`.

### Runtime AI Usage
- **Model:** `gemini-3.5-flash-lite` (configurable via `GEMINI_MODEL`).
- **Use Cases:**
  1. **Async Ball Commentary:** Non-blocking 1-line delivery commentary with an 8-second cooldown to protect free-tier quota.
  2. **Chat Moderation (`422`):** Fast profanity regex + optional LLM classification before persisting or broadcasting.
  3. **Grounded "Ask the Match":** Receives ONLY a deterministic `factSnapshot` JSON computed from PostgreSQL and refuses out-of-scope questions.
  4. **Innings Summaries (G2):** Generates 3 concise highlights when an innings concludes.
- **Resilience:** HTTP `429`, network timeouts, or missing `GEMINI_API_KEY` silently fall back to deterministic local templates/answers without crashing or logging stack traces.
