const { WebSocketServer, WebSocket } = require('ws');

function createWsHub(prisma) {
  let wss = null;
  // Map<matchId, Set<clientEntry>>
  const clientsByMatch = new Map();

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
          localFanOut(matchId, payload);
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

  function safeSend(ws, payload) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function localFanOut(matchId, payload) {
    const set = clientsByMatch.get(matchId);
    if (!set) return;

    const isBall = payload && payload.type === 'ball';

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
        safeSend(entry.ws, payload);
      }
    }
  }

  function broadcast(matchId, payload) {
    if (redisPub && redisPub.status === 'ready') {
      redisPub.publish(`krikbuzz:match:${matchId}`, JSON.stringify(payload)).catch(() => {
        localFanOut(matchId, payload);
      });
      return;
    }
    localFanOut(matchId, payload);
  }

  function attach(httpServer) {
    wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    wss.on('connection', async (ws, req) => {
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
        // 2. Query DB for all balls where matchId = id AND seq > since ORDER BY seq ASC
        const missedBalls = await prisma.ball.findMany({
          where: {
            matchId,
            seq: { gt: since },
          },
          orderBy: { seq: 'asc' },
        });

        // 3. Send missed balls in order, tracking lastSentSeq
        for (const ball of missedBalls) {
          if (ws.readyState !== WebSocket.OPEN) break;
          safeSend(ws, {
            type: 'ball',
            seq: ball.seq,
            ball,
          });
          entry.lastSentSeq = ball.seq;
        }

        // 4. Flush buffered live balls where seq > lastSentSeq
        for (const buffered of entry.buffer) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (typeof buffered.seq === 'number' && buffered.seq > entry.lastSentSeq) {
            safeSend(ws, buffered);
            entry.lastSentSeq = buffered.seq;
          }
        }
        entry.buffer = [];

        for (const other of entry.otherBuffer) {
          if (ws.readyState !== WebSocket.OPEN) break;
          safeSend(ws, other);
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
