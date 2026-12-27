const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const { computeScoreboard, computeMatchResult } = require('../services/scoreboard');
const { getInningsRoster, getMatchOversLimit } = require('../services/rosters');

function createMatchesRouter(prisma, simulator) {
  const router = express.Router();

  router.get('/', async (_req, res, next) => {
    try {
      const rawMatches = await prisma.match.findMany({
        orderBy: { createdAt: 'asc' },
      });

      const matches = await Promise.all(
        rawMatches.map(async (m) => {
          const cycle = m.cycle || 1;
          const innings = m.currentInnings || 1;
          const cycleBalls = await prisma.ball.findMany({
            where: { matchId: m.id, cycle },
            orderBy: { seq: 'asc' },
          });

          const inn1Balls = cycleBalls.filter((b) => (b.innings || 1) === 1);
          const inn2Balls = cycleBalls.filter((b) => b.innings === 2);
          const r1 = getInningsRoster(m.id, 1);
          const r2 = getInningsRoster(m.id, 2);

          const inn1Score = computeScoreboard(inn1Balls, {
            lineup: r1.batters,
            fielders: r2.batters,
          });
          const inn2Score =
            inn2Balls.length > 0
              ? computeScoreboard(inn2Balls, {
                  lineup: r2.batters,
                  fielders: r1.batters,
                })
              : null;

          const activeScore = innings === 2 && inn2Score ? inn2Score : inn1Score;
          const activeBalls = innings === 2 && inn2Balls.length > 0 ? inn2Balls : inn1Balls;
          const target = innings === 2 || m.status === 'COMPLETED' ? inn1Score.runs + 1 : null;
          const result = computeMatchResult(m, inn1Score, inn2Score);

          return {
            ...m,
            oversPerInnings: getMatchOversLimit(m.id),
            summary: {
              runs: activeScore.runs,
              wickets: activeScore.wickets,
              overs: activeScore.overs,
              legalBalls: activeScore.legalBalls,
              runRate: activeScore.runRate,
              target,
              result,
              innings1: {
                runs: inn1Score.runs,
                wickets: inn1Score.wickets,
                overs: inn1Score.overs,
              },
              innings2: inn2Score
                ? {
                    runs: inn2Score.runs,
                    wickets: inn2Score.wickets,
                    overs: inn2Score.overs,
                  }
                : null,
              recentBalls: activeBalls.slice(-6).map((b) => ({
                seq: b.seq,
                runs: b.runs,
                extras: b.extras,
                extraType: b.extraType,
                isWicket: b.isWicket,
              })),
            },
          };
        })
      );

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
