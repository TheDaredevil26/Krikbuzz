const express = require('express');
const { buildFactSnapshot } = require('../services/scoreboard');
const { askTheMatch } = require('../services/ai');

function createAskRouter(prisma) {
  const router = express.Router({ mergeParams: true });

  router.post('/:id/ask', async (req, res, next) => {
    try {
      const matchId = req.params.id;
      const { question } = req.body || {};

      if (typeof question !== 'string' || !question.trim()) {
        return res.status(400).json({ error: 'question is required' });
      }

      const match = await prisma.match.findUnique({ where: { id: matchId } });
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const balls = await prisma.ball.findMany({
        where: {
          matchId,
          cycle: match.cycle || 1,
        },
        orderBy: { seq: 'asc' },
      });

      const factSnapshot = buildFactSnapshot(balls, match);
      const answer = await askTheMatch(question, factSnapshot);

      return res.status(200).json({ answer });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = createAskRouter;
