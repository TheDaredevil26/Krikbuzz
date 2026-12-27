# Krikbuzz Live

A real-time, mobile-first cricket match centre built with **Node.js + Express + `ws`**, **PostgreSQL + Prisma**, **Redis Pub/Sub**, **React + Vite + Tailwind CSS**, and **grounded AI**.

---

## Architecture Overview

```mermaid
flowchart LR
  C["React PWA Client<br/>(Desktop Broadcast & Mobile)"] -->|REST /api/*| E["Express API"]
  C <-->|"WS /ws?matchId=&since="| W["wsHub (30s Heartbeat)"]
  S["Match Simulator<br/>(11-Player Cricket Rules)"] -->|persist| DB[(PostgreSQL + Prisma)]
  S -->|broadcast| W
  W -->|"<2ms Replay"| RB["In-Memory Ring Buffer<br/>(Latest 100 Balls)"]
  W <-->|"Pub/Sub (rediss://)"| R[(Redis / Upstash)]
  W -->|cold replay| DB
  E <-->|stats & auth| DB
  E -->|factSnapshot / mod| AI["Gemini Flash-Lite<br/>(+ Local Fallbacks)"]
```

- **`/server`**:
  - `src/services/rosters.js` & `src/services/scoreboard.js` — 11-player squads, `computeScoreboard(balls, options)` (two active batters, strike rotation, `currentBatters`, `activeBowlers`, `lastWicket`, `partnership`, `overByOver`, `crr`, `rrr`, `extrasTotal`), and `buildFactSnapshot`.
  - `src/services/predictions.js` — Pure `scorePrediction(bucket, actualRuns)` (`10` exact / `3` adjacent / `0` otherwise), over-locking, and transactional scoring.
  - `src/services/ai.js` — Non-blocking ball commentary (8s cooldown), chat moderation (regex + optional LLM), grounded `askTheMatch(question, factSnapshot)`, and 3-highlight innings summaries.
  - `src/realtime/wsHub.js` — Native `ws` hub with `syncing` buffer, 100-ball in-memory ring buffer, pre-serialized fan-out, `bufferedAmount` backpressure guard, 30s `ping`/`pong` heartbeat, and Redis Pub/Sub (`rediss://` TLS).
  - `src/realtime/simulator.js` — Always-live `demo` & `ind-eng-t20` simulators + `COMPLETED` match protection (`mi-csk-t20`).
- **`/client`**:
  - Responsive broadcast UI: Landing Page with 3 match cards + cricket news & stats spotlight, and Match Centre (`>= 1024px` 65%/35% landscape dashboard, `< 1024px` single-column portrait tabs).
  - **Live Feed** (2 crease batters, current/previous bowler, Partnership & Last Wicket, SVG Manhattan chart, ball-by-ball feed, broadcast `FOUR!`/`SIX!`/`WICKET!` pulse, sync latency badge), **Full Scorecard**, **Predict & Leaderboard**, **Fan Chat**, and **Ask the Match** (with Voice Ask & PWA offline cache).

---

## Local Setup & Running

### 1. Configure Environment
```bash
cp server/.env.example server/.env
# Set DATABASE_URL (PostgreSQL), and optionally GEMINI_API_KEY and REDIS_URL (rediss://...)
```

### 2. Install, Push Schema & Seed
```bash
npm --prefix server install
npm --prefix client install
cd server
npx prisma db push
npm run seed
cd ..
```

### 3. Run Backend & Frontend
```bash
# Terminal 1: Express + ws server (http://localhost:4000)
npm run dev

# Terminal 2: Vite React PWA client (http://localhost:5173)
npm run dev:client
```

### 4. Multi-Instance Redis Pub/Sub Test (G1)
```powershell
# Terminal A (Simulator ON, Port 4000):
npm run dev

# Terminal B (Simulator OFF, Port 4001):
$env:PORT=4001; $env:ENABLE_SIMULATOR="false"; npm --prefix server run start
```

### Seeded Accounts
- **Admin**: `admin@krikbuzz.live` / `admin123`
- **Fan**: `fan@krikbuzz.live` / `fan123`

---

## REST & WebSocket Contract

| Endpoint | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Returns `{ "status": "ok" }` |
| `/api/auth/signup` | `POST` | Public | Register `FAN` user (ignores client `role`), returns `{ token, user }` (`201`) |
| `/api/auth/login` | `POST` | Public | Authenticate user, returns `{ token, user }` (`200`) |
| `/api/matches` | `GET` | Public | List matches (`demo`, `ind-eng-t20`, `mi-csk-t20`) with live summaries |
| `/api/matches/:id/balls?since=<seq>` | `GET` | Public | Balls with `seq > since` ordered by `seq ASC` |
| `/api/matches/:id/simulate` | `POST` | `ADMIN` | Advance 1 ball (`401` unauth, `403` `FAN`, `409` if `COMPLETED`) |
| `/api/matches/:id/predictions` | `POST` | Bearer | Submit over prediction (`409` if locked or duplicate) |
| `/api/matches/:id/leaderboard` | `GET` | Public | Sorted prediction leaderboard |
| `/api/matches/:id/chat` | `GET` / `POST` | Public / Bearer | Chat history & moderated chat (`429` >5/10s, `422` toxic) |
| `/api/matches/:id/ask` | `POST` | Public | Grounded Q&A from PostgreSQL fact snapshot |
| `/ws?matchId=<id>&since=<seq>` | `WS` | Public | Live `ball`, `commentary`, `chat`, `score_update`, `innings_summary` |

---

## Automated Tests

```bash
cd server
npm run test:unit       # Pure scoreboard, cricket rules, prediction scoring, AI grounding, auth
npm run test:contract   # Full REST API contract (auth, RBAC, predictions, chat 422/429, ask)
npm run test:ws         # 50-client <1s fan-out (p50/p95/max) + 10-client disconnect & replay

cd ../client
npm run build           # Vite production build check
```

---

## Engineering Deep-Dives

### 1. How a Reconnecting Fan Gets Missed Balls Without Gaps or Duplicates
When a mobile client drops offline at `seq = 42` and reconnects to `/ws?matchId=demo&since=42`:
1. `wsHub` places the socket in `syncing` state and buffers any live balls arriving during catch-up.
2. It checks the per-match **100-ball in-memory ring buffer** first (`<2ms` RAM replay when `since` is within the window), falling back to PostgreSQL (`matchId = id AND seq > since ORDER BY seq ASC`) only for cold/older replays.
3. Missed balls are streamed in order while tracking `lastSentSeq`, buffered live balls with `seq > lastSentSeq` are flushed, and the socket switches to `live` fan-out.
4. On the client, `useMatchSocket` deduplicates by `seq` using a `Set`.

### 2. How AI Hallucination Is Prevented ("Ask the Match")
Every `POST /api/matches/:id/ask` request first computes a deterministic `factSnapshot` directly from PostgreSQL (`runs`, `wickets`, `overs`, `crr`, `rrr`, `extras`, `topScorer`, `bestBowler`, `fallOfWickets`, `result`). Only that JSON snapshot is passed to the LLM (or deterministic fallback), with strict instructions to refuse any question not answerable from the stored facts.

### 3. What Breaks First at 100,000 Concurrent Fans & Mitigations
- **Database Thundering Herd on Reconnect**: If 100k mobile fans reconnect simultaneously after a cell tower blip, 100k `SELECT * FROM Ball` queries would saturate PostgreSQL. **Mitigation**: `wsHub` serves recent replays from its **100-ball in-memory ring buffer** in `<2ms` with zero DB hits.
- **Per-Socket Serialization & Slow Mobile Clients**: Serializing JSON 100,000 times per ball burns CPU, and slow 3G clients bloat memory. **Mitigation**: `wsHub` calls `JSON.stringify` **once** per event, skips sockets with `bufferedAmount > 1MB`, and reaps zombie connections via a 30s `ping`/`pong` heartbeat.
- **Single-Node Socket Limit**: One Node.js process cannot hold 100k+ sockets comfortably. **Mitigation**: `REDIS_URL` (`rediss://`) enables Redis Pub/Sub across stateless backend pods behind a load balancer.
