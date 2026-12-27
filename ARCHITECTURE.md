# Krikbuzz Live — Architecture & Engineering Deep-Dives

## 1. System Architecture Diagram

```mermaid
flowchart LR
  Client["React PWA Client<br/>(Desktop Broadcast & Mobile Portrait)"]
  Express["Single-Origin Express API<br/>(REST + Static SPA)"]
  WSHub["Native ws Hub (/ws)<br/>(30s Heartbeat + Backpressure Guard)"]
  Ring["In-Memory Ring Buffer<br/>(Latest 100 Balls / Match)"]
  Redis["Redis Pub/Sub (Optional)<br/>(rediss:// TLS)"]
  Sim["Match Simulator<br/>(11-Player Cricket Rules)"]
  DB["PostgreSQL<br/>(Prisma ORM)"]
  AI["Gemini Flash-Lite<br/>(+ Local Deterministic Fallback)"]

  Client -->|"REST /api/*"| Express
  Client <-->|"WS /ws?matchId=&since="| WSHub
  Express <-->|Queries & Auth| DB
  Express -->|factSnapshot / Moderation| AI
  Sim -->|Persist Balls & Predictions| DB
  Sim -->|Broadcast Events| WSHub
  Sim -.->|Async Commentary & Summary| AI
  WSHub -->|"<2ms Replay"| Ring
  WSHub -->|Cold Replay| DB
  WSHub <-->|"Cross-Instance Fan-Out"| Redis
```

---

## 2. Data Model (`server/prisma/schema.prisma`)

- **`User`**: `id` (`cuid`), `email` (`@unique`), `passwordHash` (`bcryptjs`), `name`, `role` (`FAN` | `ADMIN`), `createdAt`.
- **`Match`**: `id` (e.g., `"demo"`, `"ind-eng-t20"`, `"mi-csk-t20"`), `title`, `teamA`, `teamB`, `status` (`LIVE` | `COMPLETED`), `cycle`, `currentInnings`, `currentOver`, `lastSeq`.
- **`Ball`**: `id`, `matchId`, `cycle`, `seq`, `innings`, `over` (0-indexed), `ballInOver` (1..6 for legal deliveries), `isLegal`, `runs`, `extras`, `extraType` (`WD` | `NB` | `LB` | `B` | `null`), `isWicket`, `batter`, `bowler`, `commentary`.
  - **Constraints & Indexes**: `@@unique([matchId, seq])`, `@@index([matchId, seq])`, `@@index([matchId, cycle, innings, over])`.
- **`Prediction`**: `id`, `matchId`, `cycle`, `userId`, `innings`, `over`, `bucket` (`"0-5"` | `"6-10"` | `"11+"`), `points`, `scored`.
  - **Constraints & Indexes**: `@@unique([matchId, cycle, userId, innings, over])` (enforces 1 prediction per user per over at the DB level), `@@index([matchId, cycle, innings, over, scored])`.
- **`ChatMessage`**: `id`, `matchId`, `userId`, `text`, `createdAt`, indexed on `[matchId, createdAt]`.

### Why `seq` Is Strictly Monotonically Increasing Across Demo Loops
Even when the always-live `demo` match finishes Innings 2 and rolls over to a new `cycle`, `Match.lastSeq` is **never reset to `0`**. Reconnecting WebSocket clients and `GET /api/matches/:id/balls?since=<seq>` queries rely on `seq > since` being globally ordered for a `matchId`; resetting `seq` would cause clients holding `lastSeq = 50` to miss balls `1..49` of the next match loop.

---

## 3. Engineering Trade-Offs & Walkthrough Deep-Dives

### Reconnect Replay (`syncing` Buffer + 100-Ball Ring Buffer + Postgres Fallback)
When a fan's mobile connection drops at `seq = 42` and reconnects to `/ws?matchId=demo&since=42`:
1. `wsHub` immediately places the socket in `syncing` state and buffers any live balls arriving during catch-up so no live delivery is lost mid-query.
2. It checks the per-match **100-ball in-memory ring buffer** first. If `since` falls within the buffer window, missed balls replay directly from RAM in `< 2ms` with zero database load. Otherwise, it queries PostgreSQL (`WHERE matchId = id AND seq > since ORDER BY seq ASC`).
3. It streams missed balls in order while tracking `lastSentSeq`, flushes buffered live balls where `seq > lastSentSeq`, and switches the socket to `live` direct fan-out.
4. On the client, `useMatchSocket` tracks seen `seq` numbers in a `Set` to guarantee zero duplicates.

### Anti-Hallucination AI Guardrails ("Ask the Match")
Passing raw ball-by-ball logs to an LLM invites arithmetic errors and hallucinated player stats. Instead:
1. `POST /api/matches/:id/ask` first runs deterministic SQL/JS aggregations (`buildFactSnapshot`) to compute exact `runs`, `wickets`, `overs`, `crr`, `rrr`, `extras`, `topScorer`, `bestBowler`, `fallOfWickets`, and `result`.
2. Only that verified `factSnapshot` JSON is passed to `gemini-3.5-flash-lite` (with `temperature: 0.1`), instructed to never invent numbers and to explicitly refuse questions not answerable from the JSON (e.g., weather, salaries, future outcomes).

### Native `ws` vs. Socket.IO & Single-Origin Serving vs. Split Deployments
- **Native `ws`**: Lighter framing overhead, direct control over the `syncing` buffer, single-pass `JSON.stringify` pre-serialization, `ws.bufferedAmount` backpressure checks, and exact `/ws?matchId=&since=` contract URLs without Socket.IO protocol overhead.
- **Single-Origin Serving**: Express serves `client/dist` when present (`server/src/index.js`), eliminating CORS preflights in production and allowing the React client to use relative `/api/*` and dynamic `wss://` / `ws://` URLs automatically.

### What Breaks First at 100,000 Concurrent Fans & Mitigations
1. **Reconnect Thundering Herd on PostgreSQL**: If 100k fans drop and reconnect simultaneously, 100k `SELECT * FROM Ball` queries would exhaust the DB connection pool. **Mitigation**: The 100-ball in-memory ring buffer absorbs recent reconnects in RAM, and client reconnects use jittered exponential backoff.
2. **Event-Loop CPU & Slow-Client Memory Bloat**: Calling `JSON.stringify` 100k times per ball saturates CPU, and slow 3G sockets queue megabytes in RAM. **Mitigation**: `wsHub` pre-serializes each event once before the fan-out loop, drops sends when `ws.bufferedAmount > 1_000_000`, and reaps dead sockets via a 30s `ping`/`pong` heartbeat.
3. **Single-Process Socket Ceiling**: One Node.js process cannot comfortably hold 100k+ concurrent TCP sockets. **Mitigation**: Setting `REDIS_URL` enables `ioredis` Pub/Sub (`krikbuzz:match:*`) across multiple stateless server instances behind a load balancer.
