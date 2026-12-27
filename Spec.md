# Krikbuzz Live — Technical Contract & Specification

## Stack
- Frontend: React + Vite + Tailwind CSS (mobile-first, light theme)
- Backend: Node.js + Express + `ws` (native WebSockets)
- Database: PostgreSQL + Prisma ORM
- AI: LLM API (Gemini Flash / Groq) or local model — always async for commentary, grounded fact-JSON only for Q&A.

## Roles & Auth
- Roles: `FAN` (default on signup) and `ADMIN`.
- Auth: JWT Bearer token (`Authorization: Bearer <token>`).
- Passwords hashed with `bcrypt`.

## Required REST API Contract

### Health
- `GET /api/health`
  - Response `200`: `{ "status": "ok" }`

### Auth
- `POST /api/auth/signup`
  - Body: `{ "email": string, "password": string, "name": string }`
  - Response `201`: `{ "token": string, "user": { "id", "email", "name", "role" } }`
- `POST /api/auth/login`
  - Body: `{ "email": string, "password": string }`
  - Response `200`: `{ "token": string, "user": { "id", "email", "name", "role" } }`

### Matches & Balls
- `GET /api/matches`
  - Response `200`: `{ "matches": [...] }` (must include match with `id: "demo"`).
- `GET /api/matches/:id/balls?since=<seq>`
  - Returns every ball with `seq > since` ordered by `seq ASC`.
  - Default `since` is `0` if omitted.
  - Response `200`: `{ "balls": [...] }`

### Simulator (Admin Only)
- `POST /api/matches/:id/simulate`
  - Auth: Bearer token required, `role === "ADMIN"` enforced server-side (`403` for `FAN`, `401` for unauthenticated).
  - Manually advances or controls ball simulation.
  - Note: Match `id: "demo"` auto-runs in the background on server boot at >= 1 ball every 3 seconds, looping forever.

### Predictions
- `POST /api/matches/:id/predictions`
  - Auth: Bearer token required.
  - Body: `{ "innings": number, "over": number, "bucket": "0-5" | "6-10" | "11+" }`
  - Rules:
    - Locked once that `over` starts (reject with `409` or `400`).
    - One prediction per user per `(matchId, innings, over)` enforced by DB unique constraint (reject duplicate with `409`).
    - Scoring triggered automatically when the over completes:
      - `10` points: exact bucket match.
      - `3` points: adjacent bucket (`0-5` <-> `6-10`, `6-10` <-> `11+`).
      - `0` points: otherwise.
- `GET /api/matches/:id/leaderboard`
  - Response `200`: `{ "leaderboard": [{ "userId", "name", "points" }] }` sorted descending.

### Fan Chat
- `POST /api/matches/:id/chat`
  - Auth: Bearer token required.
  - Body: `{ "text": string }`
  - Rate limit: **5 messages per 10 seconds** per user (return `429` if exceeded).
  - AI Moderation: Block abusive/toxic messages with **HTTP `422`** before saving or broadcasting.
  - Clean messages are persisted and broadcast via WebSocket as `{ "type": "chat", ... }`.

### Ask the Match (Grounded AI)
- `POST /api/matches/:id/ask`
  - Body: `{ "question": string }`
  - Response `200`: `{ "answer": string }`
  - Rules:
    - Compute deterministic stats from PostgreSQL first (top scorer, best bowler, fall of wickets, current over, run rate, extras).
    - Pass ONLY the verified JSON snapshot to the LLM.
    - Never invent numbers or stats. Refuse politely if the question cannot be answered from the stored data.

## Required WebSocket Contract
- Endpoint: `/ws?matchId=<id>&since=<seq>`
- Every ball event MUST be JSON with:
  - `"type": "ball"`
  - `"seq": <strictly increasing integer>`
- Reconnect Replay Protocol:
  1. On connect, place socket in `syncing` state and buffer incoming live balls.
  2. Query DB for all balls where `matchId = id AND seq > since ORDER BY seq ASC`.
  3. Send missed balls in order, tracking `lastSentSeq`.
  4. Flush buffered live balls where `seq > lastSentSeq`.
  5. Switch socket to `live` direct fan-out.
- Other WS event types:
  - `{ "type": "commentary", "seq": number, "commentary": string }` (non-blocking patch)
  - `{ "type": "chat", "id": string, "userName": string, "text": string, "createdAt": string }`
  - `{ "type": "score_update", ... }` (optional convenience payload)

## Scoreboard Calculation Rules
- `runs`: sum of `runs` + `extras` across all deliveries in the innings.
- `wickets`: count of `isWicket === true`.
- `overs`: count of **legal balls only** (`isLegal === true`). Wides and no-balls add runs/extras but do NOT increment legal ball count. Display as `Math.floor(legalBalls / 6) + "." + (legalBalls % 6)`.
- `runRate`: `legalBalls > 0 ? Number(((runs / legalBalls) * 6).toFixed(2)) : 0`.




# Krikbuzz Live — Complete Engineering Specification

## 1. Overview & Architecture
Build **Krikbuzz Live**, a real-time, mobile-first cricket match centre.

### Monorepo Layout
- `/server` — Node.js, Express, `ws` (native WebSockets), Prisma ORM, PostgreSQL, optional Redis Pub/Sub.
- `/client` — React, Vite, Tailwind CSS (clean light theme, mobile-first, PWA-enabled).
- `/server/tests` — Unit tests, full API contract tests, and a 50-client WebSocket load & reconnect replay test.

### Environment Variables (`/server/.env.example`)
- `PORT=4000`
- `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/krikbuzz`
- `JWT_SECRET=super-secret-dev-key`
- `GEMINI_API_KEY=` (or `GROQ_API_KEY=` — if empty, gracefully fall back to deterministic local templates/moderators so tests never crash)
- `REDIS_URL=` (optional; enables multi-instance WebSocket pub/sub when provided)

---

## 2. Database Schema (`server/prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  FAN
  ADMIN
}

enum MatchStatus {
  LIVE
  COMPLETED
}

model User {
  id           String        @id @default(cuid())
  email        String        @unique
  passwordHash String
  name         String
  role         Role          @default(FAN)
  createdAt    DateTime      @default(now())

  predictions  Prediction[]
  chatMessages ChatMessage[]
}

model Match {
  id             String        @id
  title          String
  teamA          String
  teamB          String
  status         MatchStatus   @default(LIVE)
  cycle          Int           @default(1)
  currentInnings Int           @default(1)
  currentOver    Int           @default(0)
  lastSeq        Int           @default(0)
  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt

  balls          Ball[]
  predictions    Prediction[]
  chatMessages   ChatMessage[]
}

model Ball {
  id         String   @id @default(cuid())
  matchId    String
  cycle      Int      @default(1)
  seq        Int
  innings    Int
  over       Int      // 0-indexed over (0 = 1st over)
  ballInOver Int      // 1..6 for legal balls; current legal count for extras
  isLegal    Boolean  @default(true)
  runs       Int      @default(0)
  extras     Int      @default(0)
  extraType  String?  // "WD" | "NB" | "LB" | "B" | null
  isWicket   Boolean  @default(false)
  batter     String
  bowler     String
  commentary String?
  createdAt  DateTime @default(now())

  match      Match    @relation(fields: [matchId], references: [id], onDelete: Cascade)

  @@unique([matchId, seq])
  @@index([matchId, seq])
  @@index([matchId, cycle, innings, over])
}

model Prediction {
  id        String   @id @default(cuid())
  matchId   String
  cycle     Int      @default(1)
  userId    String
  innings   Int
  over      Int
  bucket    String   // "0-5" | "6-10" | "11+"
  points    Int      @default(0)
  scored    Boolean  @default(false)
  createdAt DateTime @default(now())

  match     Match    @relation(fields: [matchId], references: [id], onDelete: Cascade)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([matchId, cycle, userId, innings, over])
  @@index([matchId, userId])
  @@index([matchId, cycle, innings, over, scored])
}

model ChatMessage {
  id        String   @id @default(cuid())
  matchId   String
  userId    String
  text      String
  createdAt DateTime @default(now())

  match     Match    @relation(fields: [matchId], references: [id], onDelete: Cascade)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([matchId, createdAt])
}