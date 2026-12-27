const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { WebSocket } = require('ws');
const { createApp } = require('../src/app');
const { createWsHub } = require('../src/realtime/wsHub');
const { createSimulator } = require('../src/realtime/simulator');
const { createMockPrisma } = require('./mockPrisma');

function connectClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const received = [];
    ws.on('message', (raw) => {
      try {
        received.push(JSON.parse(raw.toString()));
      } catch {
        // ignore
      }
    });
    ws.on('open', () => resolve({ ws, received }));
    ws.on('error', reject);
  });
}

describe('WebSocket Load & Reconnect Replay', () => {
  let server;
  let wsBaseUrl;
  let wsHub;
  let simulator;
  let prisma;

  before(async () => {
    prisma = createMockPrisma();
    wsHub = createWsHub(prisma);
    simulator = createSimulator(prisma, wsHub);
    const app = createApp({ prisma, wsHub, simulator });
    server = http.createServer(app);
    wsHub.attach(server);

    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    wsBaseUrl = `ws://127.0.0.1:${port}/ws`;
  });

  after(async () => {
    await wsHub.close();
    await new Promise((resolve) => server.close(resolve));
  });

  it('fans out live balls to 50 concurrent clients in < 1 second', async () => {
    const clients = await Promise.all(
      Array.from({ length: 50 }, () => connectClient(`${wsBaseUrl}?matchId=demo&since=0`))
    );

    const start = Date.now();
    const ball = await simulator.simulateNextBall('demo');

    // Wait until all 50 clients receive seq === ball.seq
    await Promise.all(
      clients.map(
        ({ received }) =>
          new Promise((resolve, reject) => {
            const deadline = Date.now() + 1000;
            const check = () => {
              if (received.some((m) => m.type === 'ball' && m.seq === ball.seq)) {
                return resolve();
              }
              if (Date.now() > deadline) {
                return reject(new Error('Timed out waiting for WS fan-out within 1s'));
              }
              setTimeout(check, 10);
            };
            check();
          })
      )
    );

    const elapsedMs = Date.now() - start;
    assert.ok(elapsedMs < 1000, `Expected < 1000ms fan-out, got ${elapsedMs}ms`);

    for (const { ws } of clients) {
      ws.close();
    }
  });

  it('replays missed balls without gaps or duplicates for 10 reconnecting clients', async () => {
    // Client starts at seq 1 (already saw ball 1)
    const initialClients = await Promise.all(
      Array.from({ length: 10 }, () => connectClient(`${wsBaseUrl}?matchId=demo&since=1`))
    );
    for (const { ws } of initialClients) ws.close();

    // Emit 3 balls while those 10 clients are disconnected (seq 2, 3, 4)
    const b2 = await simulator.simulateNextBall('demo');
    const b3 = await simulator.simulateNextBall('demo');
    const b4 = await simulator.simulateNextBall('demo');

    // Reconnect all 10 with since=1
    const reconnected = await Promise.all(
      Array.from({ length: 10 }, () => connectClient(`${wsBaseUrl}?matchId=demo&since=1`))
    );

    // Emit 1 more live ball (seq 5) during/right after reconnect
    const b5 = await simulator.simulateNextBall('demo');

    await Promise.all(
      reconnected.map(
        ({ received }) =>
          new Promise((resolve, reject) => {
            const deadline = Date.now() + 1500;
            const check = () => {
              const ballSeqs = received.filter((m) => m.type === 'ball').map((m) => m.seq);
              if (ballSeqs.includes(b5.seq)) {
                assert.deepEqual(ballSeqs, [b2.seq, b3.seq, b4.seq, b5.seq]);
                return resolve();
              }
              if (Date.now() > deadline) {
                return reject(new Error(`Missing replayed balls; got ${JSON.stringify(ballSeqs)}`));
              }
              setTimeout(check, 15);
            };
            check();
          })
      )
    );

    for (const { ws } of reconnected) ws.close();
  });
});
