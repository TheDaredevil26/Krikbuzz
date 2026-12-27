const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');

function createMatchesRouter(prisma, simulator) {
  const router = express.Router();

  router.get('/', async (_req, res, next) => {
    try {
      const matches = await prisma.match.findMany({
        orderBy: { createdAt: 'asc' },
      });
      return res.status(200).json({ matches });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id/balls', async (req, res, next) => {
    try {
      const { id } = req.params;
      const rawSince = req.query.since;
      let since = 0;

      if (rawSince !== undefined && rawSince !== '') {
        since = Number(rawSince);
        if (!Number.isInteger(since) || since < 0) {
          return res.status(400).json({ error: 'since must be a non-negative integer' });
        }
      }

      const match = await prisma.match.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const balls = await prisma.ball.findMany({
        where: {
          matchId: id,
          seq: { gt: since },
        },
        orderBy: { seq: 'asc' },
      });

      return res.status(200).json({ balls });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/simulate', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
    try {
      const ball = await simulator.simulateNextBall(req.params.id);
      return res.status(200).json({ ball });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = createMatchesRouter;
