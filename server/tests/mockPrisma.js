let idCounter = 1;
function nextId(prefix = 'id') {
  idCounter += 1;
  return `${prefix}_${idCounter}`;
}

/**
 * Lightweight in-memory Prisma-compatible mock for fast, deterministic
 * contract and WebSocket load tests without requiring an external PostgreSQL daemon.
 */
function createMockPrisma() {
  const users = [];
  const matches = [
    {
      id: 'demo',
      title: 'India vs Australia — 1st T20I',
      teamA: 'IND',
      teamB: 'AUS',
      status: 'LIVE',
      cycle: 1,
      currentInnings: 1,
      currentOver: 0,
      lastSeq: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];
  const balls = [];
  const predictions = [];
  const chatMessages = [];

  return {
    user: {
      async findUnique({ where }) {
        if (where.email) return users.find((u) => u.email === where.email) || null;
        if (where.id) return users.find((u) => u.id === where.id) || null;
        return null;
      },
      async create({ data }) {
        if (users.some((u) => u.email === data.email)) {
          const err = new Error('Unique constraint failed');
          err.code = 'P2002';
          throw err;
        }
        const user = { id: nextId('usr'), createdAt: new Date(), role: 'FAN', ...data };
        users.push(user);
        return user;
      },
      async upsert({ where, update, create }) {
        const existing = users.find((u) => u.email === where.email);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const user = { id: nextId('usr'), createdAt: new Date(), ...create };
        users.push(user);
        return user;
      },
    },
    match: {
      async findMany() {
        return [...matches];
      },
      async findUnique({ where }) {
        return matches.find((m) => m.id === where.id) || null;
      },
      async update({ where, data }) {
        const m = matches.find((x) => x.id === where.id);
        if (!m) throw new Error('Match not found');
        Object.assign(m, data, { updatedAt: new Date() });
        return m;
      },
      async upsert({ where, update, create }) {
        const m = matches.find((x) => x.id === where.id);
        if (m) {
          Object.assign(m, update, { updatedAt: new Date() });
          return m;
        }
        const created = { createdAt: new Date(), updatedAt: new Date(), ...create };
        matches.push(created);
        return created;
      },
    },
    ball: {
      async findMany({ where = {}, orderBy } = {}) {
        let res = balls.filter((b) => {
          if (where.matchId !== undefined && b.matchId !== where.matchId) return false;
          if (where.cycle !== undefined && b.cycle !== where.cycle) return false;
          if (where.innings !== undefined && b.innings !== where.innings) return false;
          if (where.over !== undefined && b.over !== where.over) return false;
          if (where.seq?.gt !== undefined && !(b.seq > where.seq.gt)) return false;
          return true;
        });
        if (orderBy?.seq === 'asc') {
          res = [...res].sort((a, b) => a.seq - b.seq);
        }
        return res;
      },
      async findFirst({ where = {} }) {
        return (
          balls.find((b) => {
            if (where.matchId !== undefined && b.matchId !== where.matchId) return false;
            if (where.cycle !== undefined && b.cycle !== where.cycle) return false;
            if (where.innings !== undefined && b.innings !== where.innings) return false;
            if (where.over !== undefined && b.over !== where.over) return false;
            return true;
          }) || null
        );
      },
      async count({ where = {} }) {
        return balls.filter((b) => {
          if (where.matchId !== undefined && b.matchId !== where.matchId) return false;
          if (where.cycle !== undefined && b.cycle !== where.cycle) return false;
          if (where.innings !== undefined && b.innings !== where.innings) return false;
          if (where.isWicket !== undefined && b.isWicket !== where.isWicket) return false;
          return true;
        }).length;
      },
      async create({ data }) {
        const ball = { id: nextId('ball'), createdAt: new Date(), ...data };
        balls.push(ball);
        return ball;
      },
      async update({ where, data }) {
        const b = balls.find((x) => x.id === where.id);
        if (b) Object.assign(b, data);
        return b;
      },
    },
    prediction: {
      async findMany({ where = {}, include } = {}) {
        const res = predictions.filter((p) => {
          if (where.matchId !== undefined && p.matchId !== where.matchId) return false;
          if (where.cycle !== undefined && p.cycle !== where.cycle) return false;
          if (where.innings !== undefined && p.innings !== where.innings) return false;
          if (where.over !== undefined && p.over !== where.over) return false;
          if (where.scored !== undefined && p.scored !== where.scored) return false;
          return true;
        });
        if (include?.user) {
          return res.map((p) => ({
            ...p,
            user: users.find((u) => u.id === p.userId) || { id: p.userId, name: 'Fan' },
          }));
        }
        return res;
      },
      async create({ data }) {
        const dup = predictions.find(
          (p) =>
            p.matchId === data.matchId &&
            p.cycle === data.cycle &&
            p.userId === data.userId &&
            p.innings === data.innings &&
            p.over === data.over
        );
        if (dup) {
          const err = new Error('Unique constraint failed');
          err.code = 'P2002';
          throw err;
        }
        const pred = {
          id: nextId('pred'),
          points: 0,
          scored: false,
          createdAt: new Date(),
          ...data,
        };
        predictions.push(pred);
        return pred;
      },
      async update({ where, data }) {
        const p = predictions.find((x) => x.id === where.id);
        if (p) Object.assign(p, data);
        return p;
      },
    },
    chatMessage: {
      async findMany({ where = {}, take, include } = {}) {
        let res = chatMessages.filter((m) =>
          where.matchId !== undefined ? m.matchId === where.matchId : true
        );
        res = [...res].sort((a, b) => b.createdAt - a.createdAt);
        if (take) res = res.slice(0, take);
        if (include?.user) {
          return res.map((m) => ({
            ...m,
            user: users.find((u) => u.id === m.userId) || { name: 'Fan' },
          }));
        }
        return res;
      },
      async create({ data, include }) {
        const msg = { id: nextId('chat'), createdAt: new Date(), ...data };
        chatMessages.push(msg);
        if (include?.user) {
          return {
            ...msg,
            user: users.find((u) => u.id === msg.userId) || { name: 'Fan' },
          };
        }
        return msg;
      },
    },
    async $transaction(ops) {
      return Promise.all(ops);
    },
  };
}

module.exports = {
  createMockPrisma,
};
