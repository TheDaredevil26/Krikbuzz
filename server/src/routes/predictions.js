const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { VALID_BUCKETS, isOverLocked } = require('../services/predictions');

function createPredictionsRouter(prisma) {
  const router = express.Router({ mergeParams: true });

  router.post('/:id/predictions', requireAuth, async (req, res, next) => {
    try {
      const matchId = req.params.id;
      const { innings, over, bucket } = req.body || {};

      if (
        !Number.isInteger(innings) ||
        innings < 1 ||
        innings > 2 ||
        !Number.isInteger(over) ||
        over < 0 ||
        !VALID_BUCKETS.includes(bucket)
      ) {
        return res.status(400).json({
          error: 'Invalid prediction payload. Expected innings (1|2), over (>=0), and bucket ("0-5"|"6-10"|"11+").',
        });
      }

      const match = await prisma.match.findUnique({ where: { id: matchId } });
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const cycle = match.cycle || 1;
      const locked = await isOverLocked(prisma, { matchId, cycle, innings, over });
      if (locked) {
        return res.status(409).json({ error: 'Predictions are locked once the over starts' });
      }

      const prediction = await prisma.prediction.create({
        data: {
          matchId,
          cycle,
          userId: req.user.id,
          innings,
          over,
          bucket,
        },
      });

      return res.status(201).json({ prediction });
    } catch (err) {
      if (err && err.code === 'P2002') {
        return res.status(409).json({ error: 'You already submitted a prediction for this over' });
      }
      return next(err);
    }
  });

  router.get('/:id/leaderboard', async (req, res, next) => {
    try {
      const matchId = req.params.id;
      const match = await prisma.match.findUnique({
        where: { id: matchId },
        select: { id: true },
      });
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const predictions = await prisma.prediction.findMany({
        where: { matchId },
        include: {
          user: { select: { id: true, name: true } },
        },
      });

      const totals = new Map();
      for (const pred of predictions) {
        const current = totals.get(pred.userId) || {
          userId: pred.userId,
          name: pred.user?.name || 'Fan',
          points: 0,
        };
        current.points += pred.points;
        totals.set(pred.userId, current);
      }

      const leaderboard = Array.from(totals.values()).sort(
        (a, b) => b.points - a.points || a.name.localeCompare(b.name)
      );

      return res.status(200).json({ leaderboard });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = createPredictionsRouter;
