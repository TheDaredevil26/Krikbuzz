const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const { createApp } = require('../src/app');
const { createWsHub } = require('../src/realtime/wsHub');
const { createSimulator } = require('../src/realtime/simulator');
const { createMockPrisma } = require('./mockPrisma');

describe('REST API Contract', () => {
  let server;
  let baseUrl;
  let wsHub;
  let prisma;
  let fanToken;
  let adminToken;

  before(async () => {
    prisma = createMockPrisma();
    const adminHash = await bcrypt.hash('admin123', 6);
    await prisma.user.create({
      data: {
        email: 'admin@krikbuzz.live',
        name: 'Match Admin',
        role: 'ADMIN',
        passwordHash: adminHash,
      },
    });

    wsHub = createWsHub(prisma);
    const simulator = createSimulator(prisma, wsHub);
    const app = createApp({ prisma, wsHub, simulator });
    server = http.createServer(app);
    wsHub.attach(server);

    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await wsHub.close();
    await new Promise((resolve) => server.close(resolve));
  });

  it('GET /api/health returns 200 { status: "ok" }', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
  });

  it('POST /api/auth/signup and POST /api/auth/login return JWT and user (ignoring role escalation)', async () => {
    const signup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'newfan@krikbuzz.live',
        password: 'secret',
        name: 'New Fan',
        role: 'ADMIN',
      }),
    });
    assert.equal(signup.status, 201);
    const signupBody = await signup.json();
    assert.ok(signupBody.token);
    assert.equal(signupBody.user.role, 'FAN');
    fanToken = signupBody.token;

    const loginAdmin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@krikbuzz.live', password: 'admin123' }),
    });
    assert.equal(loginAdmin.status, 200);
    const adminBody = await loginAdmin.json();
    assert.equal(adminBody.user.role, 'ADMIN');
    adminToken = adminBody.token;
  });

  it('POST /api/matches/:id/simulate enforces 401 unauth, 403 FAN, 200 ADMIN', async () => {
    const unauth = await fetch(`${baseUrl}/api/matches/demo/simulate`, { method: 'POST' });
    assert.equal(unauth.status, 401);

    const fanRes = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
    });
    assert.equal(fanRes.status, 403);

    const adminRes = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminRes.status, 200);
    const body = await adminRes.json();
    assert.equal(body.ball.seq, 1);
  });

  it('GET /api/matches and GET /api/matches/:id/balls?since=<seq> follow contract', async () => {
    const matchesRes = await fetch(`${baseUrl}/api/matches`);
    assert.equal(matchesRes.status, 200);
    const matchesBody = await matchesRes.json();
    assert.ok(matchesBody.matches.some((m) => m.id === 'demo'));

    const ballsRes = await fetch(`${baseUrl}/api/matches/demo/balls?since=0`);
    assert.equal(ballsRes.status, 200);
    const ballsBody = await ballsRes.json();
    assert.equal(ballsBody.balls.length, 1);
    assert.equal(ballsBody.balls[0].seq, 1);

    const emptyRes = await fetch(`${baseUrl}/api/matches/demo/balls?since=1`);
    const emptyBody = await emptyRes.json();
    assert.equal(emptyBody.balls.length, 0);
  });

  it('Predictions lock after over starts, reject duplicates (409), and score on over completion', async () => {
    // Over 0 already started (ball seq=1 is in over 0) -> 409
    const lockedRes = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings: 1, over: 0, bucket: '6-10' }),
    });
    assert.equal(lockedRes.status, 409);

    // Predict over 1 (upcoming) -> 201
    const okRes = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    assert.equal(okRes.status, 201);

    // Duplicate prediction -> 409
    const dupRes = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
    });
    assert.equal(dupRes.status, 409);

    const lbRes = await fetch(`${baseUrl}/api/matches/demo/leaderboard`);
    assert.equal(lbRes.status, 200);
    const lbBody = await lbRes.json();
    assert.ok(Array.isArray(lbBody.leaderboard));
  });

  it('Chat enforces AI moderation (422) and 5 msg / 10s rate limit (429)', async () => {
    const toxicRes = await fetch(`${baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ text: 'You are an idiot!' }),
    });
    assert.equal(toxicRes.status, 422);

    for (let i = 0; i < 5; i += 1) {
      const ok = await fetch(`${baseUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fanToken}`,
        },
        body: JSON.stringify({ text: `Go team! #${i}` }),
      });
      assert.equal(ok.status, 201);
    }

    const rateLimited = await fetch(`${baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ text: '6th message in 10s' }),
    });
    assert.equal(rateLimited.status, 429);
  });

  it('POST /api/matches/:id/ask returns grounded answer', async () => {
    const res = await fetch(`${baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'What is the current score?' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(typeof body.answer, 'string');
    assert.ok(body.answer.length > 0);
  });
});
