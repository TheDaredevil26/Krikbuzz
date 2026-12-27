# Krikbuzz Live

A real-time, mobile-first cricket match centre built with **Node.js + Express + `ws`**, **PostgreSQL + Prisma**, **React + Vite + Tailwind CSS**, and **grounded AI**.

---

## Quick Start

### 1. Configure Environment
```bash
cp server/.env.example server/.env
# Edit server/.env with your PostgreSQL DATABASE_URL (and optional GEMINI_API_KEY / REDIS_URL)
```

### 2. Install Dependencies & Initialize Database
```bash
npm --prefix server install
npm --prefix client install
npm --prefix server exec prisma db push
npm run seed
```

### 3. Run Backend & Frontend
```bash
# Terminal 1: Express + ws server (http://localhost:4000) with auto-running demo simulator
npm run dev

# Terminal 2: Vite React PWA client (http://localhost:5173)
npm run dev:client
```

### Seeded Accounts
- **Admin**: `admin@krikbuzz.live` / `admin123`
- **Fan**: `fan@krikbuzz.live` / `fan123`

---

## Architecture Overview

- **`/server`**:
  - `src/services/scoreboard.js` — Pure `computeScoreboard(balls)` (counts **legal balls only** for overs and run rate) + `buildFactSnapshot(balls, match)`.
  - `src/services/predictions.js` — Pure `scorePrediction(bucket, actualRuns)` (`10` exact / `3` adjacent / `0` otherwise), over-locking, and transactional scoring.
  - `src/services/ai.js` — Non-blocking ball commentary, chat moderation (fast profanity filter + optional LLM), grounded `askTheMatch(question, factSnapshot)`, and 3-highlight innings summaries.
  - `src/realtime/wsHub.js` — Native `ws` server at `/ws?matchId=<id>&since=<seq>` with `syncing` buffer, DB replay, deduplicated drain, and optional Redis Pub/Sub (`REDIS_URL`).
  - `src/realtime/simulator.js` — Always-live demo match simulator emitting 1 ball every 2.5s, looping forever across cycles while keeping `seq` strictly monotonically increasing.
- **`/client`**:
  - Mobile-first light-theme React PWA (`manifest.json`, `sw.js`, `localStorage` offline scorecard cache).
  - Sticky `aria-live="polite"` scoreboard header with `Live` / `Syncing` / `Reconnecting...` status badge and Wicket Notifications toggle.
  - 4 tabs: **Live Feed**, **Predict & Leaderboard**, **Chat**, and **Ask the Match** (with Web Speech API **Voice Ask**).

---

## REST & WebSocket Contract

| Endpoint | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Returns `{ "status": "ok" }` |
| `/api/auth/signup` | `POST` | Public | Register `FAN` user, returns `{ token, user }` (`201`) |
| `/api/auth/login` | `POST` | Public | Authenticate user, returns `{ token, user }` (`200`) |
| `/api/matches` | `GET` | Public | List matches (includes `id: "demo"`) |
| `/api/matches/:id/balls?since=<seq>` | `GET` | Public | Balls with `seq > since` ordered by `seq ASC` |
| `/api/matches/:id/simulate` | `POST` | `ADMIN` | Advance 1 ball (`401` unauth, `403` `FAN`) |
| `/api/matches/:id/predictions` | `POST` | Bearer | Submit over prediction (`409` if locked or duplicate) |
| `/api/matches/:id/leaderboard` | `GET` | Public | Sorted prediction leaderboard |
| `/api/matches/:id/chat` | `GET` / `POST` | Public / Bearer | Chat history & moderated chat (`429` >5/10s, `422` toxic) |
| `/api/matches/:id/ask` | `POST` | Public | Grounded Q&A from PostgreSQL fact snapshot |
| `/ws?matchId=<id>&since=<seq>` | `WS` | Public | Live `ball`, `commentary`, `chat`, `score_update`, `innings_summary` |

---

## Automated Tests

```bash
npm run test:unit       # Pure scoreboard, prediction scoring, AI grounding, auth middleware
npm run test:contract   # Full REST API contract (auth, RBAC, predictions, chat 422/429, ask)
npm run test:ws         # 50-client <1s fan-out + 10-client disconnect & replay verification
npm run build:client    # Vite production build check
```

---

## Engineering Deep-Dives

### 1. Reconnect Replay Without Gaps or Duplicates
When a mobile client drops offline at `seq = 42` and reconnects to `/ws?matchId=demo&since=42`:
1. The server places the socket in `syncing` state and buffers any live balls arriving during catch-up.
2. It queries PostgreSQL for `matchId = id AND seq > 42 ORDER BY seq ASC` and streams missed balls while tracking `lastSentSeq`.
3. It flushes buffered live balls where `seq > lastSentSeq`, then switches the socket to `live` direct fan-out.
4. On the client, `useMatchSocket` tracks seen `seq` values in a `Set` so even overlapping REST hydration and WS replay frames are deduplicated.

### 2. Grounded AI ("Ask the Match")
LLMs must never invent cricket scores or player stats. Every `POST /api/matches/:id/ask` request first computes a deterministic `factSnapshot` directly from PostgreSQL (`runs`, `wickets`, `overs`, `runRate`, `extras`, `topScorer`, `bestBowler`, `fallOfWickets`). Only that JSON snapshot is passed to the LLM (or deterministic fallback when no API key is set), with strict instructions to refuse any question not answerable from the snapshot.

### 3. Scaling to 100,000 Concurrent Fans
- **Multi-instance WebSocket fan-out**: Setting `REDIS_URL` switches `wsHub` from in-memory fan-out to Redis Pub/Sub (`krikbuzz:match:<id>`), allowing horizontal scaling across stateless Node.js pods behind a load balancer.
- **Database read offloading**: At 100k reconnects after a network blip, querying `Ball` directly per socket would saturate PostgreSQL. In production, cache the recent `seq` window per match in Redis Sorted Sets (`ZRANGEBYSCORE`) and use read replicas for cold replay.
- **Edge & backpressure**: Terminate TLS/WS at an edge proxy, cap per-socket send buffer (`ws.bufferedAmount`), and batch `score_update` payloads if delivery rate spikes.
