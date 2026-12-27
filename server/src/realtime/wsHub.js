const { WebSocketServer, WebSocket } = require('ws');

const RING_BUFFER_SIZE = 100;
const HEARTBEAT_INTERVAL_MS = 30_000;
const MAX_BUFFERED_AMOUNT = 1_000_000;

function createWsHub(prisma) {
  let wss = null;
  let heartbeatTimer = null;
  // Map<matchId, Set<clientEntry>>
  const clientsByMatch = new Map();
  // In-memory ring buffer of latest 100 balls per match for <2ms reconnect replay
  const ringBufferByMatch = new Map();

  let redisPub = null;
  let redisSub = null;

  if (process.env.REDIS_URL) {
    try {
      const Redis = require('ioredis');
      const isTls = process.env.REDIS_URL.startsWith('rediss://');
      const baseRedisOpts = {
        lazyConnect: true,
        ...(isTls ? { tls: {} } : {}),
      };
      redisPub = new Redis(process.env.REDIS_URL, { ...baseRedisOpts, maxRetriesPerRequest: 1 });
      redisSub = new Redis(process.env.REDIS_URL, { ...baseRedisOpts, maxRetriesPerRequest: null });
      redisPub.on('error', (err) => console.warn('[wsHub] Redis pub error:', err.message));
      redisSub.on('error', (err) => console.warn('[wsHub] Redis sub error:', err.message));

      redisSub.on('ready', () => {
        console.log('[wsHub] Redis Pub/Sub connected');
        redisSub.psubscribe('krikbuzz:match:*').catch((err) => {
          console.warn('[wsHub] Redis psubscribe failed:', err.message);
        });
      });

      redisSub.on('pmessage', (_pattern, channel, rawMessage) => {
        const matchId = channel.replace(/^krikbuzz:match:/, '');
        try {
          const payload = JSON.parse(rawMessage);
          if (payload && payload.type === 'ball' && payload.ball) {
            pushToRingBuffer(matchId, payload.ball);
          }
          localFanOut(matchId, payload, rawMessage);
        } catch {
          // ignore malformed pubsub message
        }
      });

      redisPub.connect().catch((err) => {
        console.warn('[wsHub] Redis pub connect failed, falling back to local fan-out:', err.message);
      });
      redisSub.connect().catch((err) => {
        console.warn('[wsHub] Redis sub connect failed, falling back to local fan-out:', err.message);
      });
    } catch (err) {
      console.warn('[wsHub] Redis unavailable, using in-memory fan-out:', err.message);
      redisPub = null;
      redisSub = null;
    }
  }

  function pushToRingBuffer(matchId, ball) {
    if (!ball || typeof ball.seq !== 'number') return;
    let ring = ringBufferByMatch.get(matchId);
    if (!ring) {
      ring = [];
      ringBufferByMatch.set(matchId, ring);
    }
    if (ring.length > 0 && ring[ring.length - 1].seq >= ball.seq) {
      return;
    }
    ring.push(ball);
    if (ring.length > RING_BUFFER_SIZE) {
      ring.shift();
    }
  }

  function getMissedFromRingBuffer(matchId, since) {
    if (since <= 0) return null;
    const ring = ringBufferByMatch.get(matchId);
    if (!ring || ring.length === 0) return null;
    const oldestSeq = ring[0].seq;
    if (since < oldestSeq - 1) return null;
    return ring.filter((b) => b.seq > since);
  }

  function addClient(matchId, entry) {
    if (!clientsByMatch.has(matchId)) {
      clientsByMatch.set(matchId, new Set());
    }
    clientsByMatch.get(matchId).add(entry);
  }

  function removeClient(matchId, entry) {
    const set = clientsByMatch.get(matchId);
    if (!set) return;
    set.delete(entry);
    if (set.size === 0) {
      clientsByMatch.delete(matchId);
    }
  }

  function safeSendRaw(ws, serialized) {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > MAX_BUFFERED_AMOUNT) return;
    ws.send(serialized);
  }

  function localFanOut(matchId, payload, preSerialized = null) {
    const set = clientsByMatch.get(matchId);
    if (!set || set.size === 0) return;

    const isBall = payload && payload.type === 'ball';
    const serialized = preSerialized || JSON.stringify(payload);

    for (const entry of set) {
      if (entry.ws.readyState !== WebSocket.OPEN) continue;

      if (entry.state === 'syncing') {
        if (isBall) {
          entry.buffer.push(payload);
        } else {
          entry.otherBuffer.push(payload);
        }
      } else {
        if (isBall) {
          if (typeof payload.seq === 'number' && payload.seq <= entry.lastSentSeq) {
            continue;
          }
          if (typeof payload.seq === 'number') {
            entry.lastSentSeq = payload.seq;
          }
        }
        safeSendRaw(entry.ws, serialized);
      }
    }
  }

  function broadcast(matchId, payload) {
    if (payload && payload.type === 'ball' && payload.ball) {
      pushToRingBuffer(matchId, payload.ball);
    }

    const serialized = JSON.stringify(payload);
    if (redisPub && redisPub.status === 'ready') {
      redisPub.publish(`krikbuzz:match:${matchId}`, serialized).catch(() => {
        localFanOut(matchId, payload, serialized);
      });
      return;
    }
    localFanOut(matchId, payload, serialized);
  }

  function attach(httpServer) {
    wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    heartbeatTimer = setInterval(() => {
      if (!wss) return;
      for (const ws of wss.clients) {
        if (ws.isAlive === false) {
          ws.terminate();
          continue;
        }
        ws.isAlive = false;
        ws.ping();
      }
    }, HEARTBEAT_INTERVAL_MS);
    if (typeof heartbeatTimer.unref === 'function') {
      heartbeatTimer.unref();
    }

    wss.on('connection', async (ws, req) => {
      ws.isAlive = true;
      ws.on('pong', () => {
        ws.isAlive = true;
      });

      let matchId = 'demo';
      let since = 0;

      try {
        const url = new URL(req.url || '/ws', 'http://localhost');
        matchId = url.searchParams.get('matchId') || 'demo';
        const rawSince = Number(url.searchParams.get('since') || 0);
        since = Number.isInteger(rawSince) && rawSince >= 0 ? rawSince : 0;
      } catch {
        matchId = 'demo';
        since = 0;
      }

      // 1. Place socket in syncing state and buffer incoming live balls
      const entry = {
        ws,
        state: 'syncing',
        lastSentSeq: since,
        buffer: [],
        otherBuffer: [],
      };
      addClient(matchId, entry);

      ws.on('close', () => {
        removeClient(matchId, entry);
      });

      ws.on('error', () => {
        removeClient(matchId, entry);
      });

      try {
        // 2. Try <2ms in-memory ring buffer first; fall back to PostgreSQL if needed
        let missedBalls = getMissedFromRingBuffer(matchId, since);
        if (missedBalls === null) {
          missedBalls = await prisma.ball.findMany({
            where: {
              matchId,
              seq: { gt: since },
            },
            orderBy: { seq: 'asc' },
          });
          for (const b of missedBalls) {
            pushToRingBuffer(matchId, b);
          }
        }

        // 3. Send missed balls in order, tracking lastSentSeq
        for (const ball of missedBalls) {
          if (ws.readyState !== WebSocket.OPEN) break;
          safeSendRaw(
            ws,
            JSON.stringify({
              type: 'ball',
              seq: ball.seq,
              ball,
            })
          );
          entry.lastSentSeq = ball.seq;
        }

        // 4. Flush buffered live balls where seq > lastSentSeq
        for (const buffered of entry.buffer) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (typeof buffered.seq === 'number' && buffered.seq > entry.lastSentSeq) {
            safeSendRaw(ws, JSON.stringify(buffered));
            entry.lastSentSeq = buffered.seq;
          }
        }
        entry.buffer = [];

        for (const other of entry.otherBuffer) {
          if (ws.readyState !== WebSocket.OPEN) break;
          safeSendRaw(ws, JSON.stringify(other));
        }
        entry.otherBuffer = [];

        // 5. Switch socket to live direct fan-out
        entry.state = 'live';
      } catch (err) {
        console.error('[wsHub] Reconnect replay failed:', err);
        entry.state = 'live';
      }
    });

    return wss;
  }

  async function close() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (wss) {
      for (const client of wss.clients) {
        client.terminate();
      }
      await new Promise((resolve) => wss.close(resolve));
      wss = null;
    }
    if (redisPub) await redisPub.quit().catch(() => {});
    if (redisSub) await redisSub.quit().catch(() => {});
  }

  return {
    attach,
    broadcast,
    close,
    getClientCount: (matchId) => (clientsByMatch.get(matchId) ? clientsByMatch.get(matchId).size : 0),
  };
}

module.exports = {
  createWsHub,
};
