const { computeScoreboard, buildFactSnapshot } = require('../services/scoreboard');
const { getInningsRoster, getMatchOversLimit } = require('../services/rosters');
const { scoreOverPredictions } = require('../services/predictions');
const { generateBallCommentary, generateInningsSummary } = require('../services/ai');

// Weighted delivery outcomes for realistic T20 simulation
const OUTCOMES = [
  { runs: 0, extras: 0, extraType: null, isLegal: true, isWicket: false, weight: 28 },
  { runs: 1, extras: 0, extraType: null, isLegal: true, isWicket: false, weight: 30 },
  { runs: 2, extras: 0, extraType: null, isLegal: true, isWicket: false, weight: 10 },
  { runs: 4, extras: 0, extraType: null, isLegal: true, isWicket: false, weight: 14 },
  { runs: 6, extras: 0, extraType: null, isLegal: true, isWicket: false, weight: 7 },
  { runs: 0, extras: 0, extraType: null, isLegal: true, isWicket: true, weight: 5 },
  { runs: 0, extras: 1, extraType: 'WD', isLegal: false, isWicket: false, weight: 4 },
  { runs: 1, extras: 1, extraType: 'NB', isLegal: false, isWicket: false, weight: 2 },
];

function pickOutcome() {
  const totalWeight = OUTCOMES.reduce((s, o) => s + o.weight, 0);
  let r = Math.random() * totalWeight;
  for (const outcome of OUTCOMES) {
    r -= outcome.weight;
    if (r <= 0) return outcome;
  }
  return OUTCOMES[0];
}

function createSimulator(prisma, wsHub) {
  const queues = new Map();
  let demoTimer = null;

  function enqueue(matchId, fn) {
    const prev = queues.get(matchId) || Promise.resolve();
    const next = prev.then(fn, fn);
    queues.set(matchId, next);
    return next;
  }

  async function simulateNextBall(matchId = 'demo') {
    return enqueue(matchId, async () => {
      const match = await prisma.match.findUnique({ where: { id: matchId } });
      if (!match) {
        throw Object.assign(new Error('Match not found'), { status: 404 });
      }
      if (match.status === 'COMPLETED') {
        throw Object.assign(new Error('Match is already completed'), { status: 409 });
      }

      const cycle = match.cycle || 1;
      const innings = match.currentInnings || 1;
      const over = match.currentOver || 0;
      const oversLimit = getMatchOversLimit(matchId);

      const roster = getInningsRoster(matchId, innings);
      const oppositeRoster = getInningsRoster(matchId, innings === 1 ? 2 : 1);

      const inningsBallsBefore = await prisma.ball.findMany({
        where: { matchId, cycle, innings },
        orderBy: { seq: 'asc' },
      });

      const preScore = computeScoreboard(inningsBallsBefore, {
        lineup: roster.batters,
        fielders: oppositeRoster.batters,
      });

      const overBalls = inningsBallsBefore.filter((b) => b.over === over);
      const legalBallsInOver = overBalls.filter((b) => b.isLegal).length;

      const outcome = pickOutcome();
      const nextLegalCount = outcome.isLegal ? legalBallsInOver + 1 : legalBallsInOver;

      const batter = preScore.striker?.name || roster.batters[0];
      const bowler = roster.bowlers[over % roster.bowlers.length];
      const nextSeq = (match.lastSeq || 0) + 1;

      const ball = await prisma.ball.create({
        data: {
          matchId,
          cycle,
          seq: nextSeq,
          innings,
          over,
          ballInOver: Math.max(1, nextLegalCount),
          isLegal: outcome.isLegal,
          runs: outcome.runs,
          extras: outcome.extras,
          extraType: outcome.extraType,
          isWicket: outcome.isWicket,
          batter,
          bowler,
          commentary: null,
        },
      });

      let target = null;
      let targetReached = false;
      if (innings === 2) {
        const inn1Balls = await prisma.ball.findMany({
          where: { matchId, cycle, innings: 1 },
          orderBy: { seq: 'asc' },
        });
        const inn1Score = computeScoreboard(inn1Balls);
        target = inn1Score.runs + 1;
      }

      const allInningsBalls = [...inningsBallsBefore, ball];
      const postScore = computeScoreboard(allInningsBalls, {
        lineup: roster.batters,
        fielders: oppositeRoster.batters,
        target,
        totalInningsLegalBalls: oversLimit * 6,
      });

      if (target !== null && postScore.runs >= target) {
        targetReached = true;
      }

      const overCompleted = outcome.isLegal && nextLegalCount >= 6;
      const allOut = postScore.wickets >= 10;
      const maxOversReached = overCompleted && over + 1 >= oversLimit;
      const inningsCompleted = allOut || maxOversReached || targetReached;

      let nextInnings = innings;
      let nextOver = overCompleted ? over + 1 : over;
      let nextCycle = cycle;

      if (inningsCompleted) {
        if (innings === 1) {
          nextInnings = 2;
          nextOver = 0;
        } else {
          // Always-live matches loop seamlessly while keeping lastSeq strictly monotonic
          nextCycle = cycle + 1;
          nextInnings = 1;
          nextOver = 0;
        }
      }

      await prisma.match.update({
        where: { id: matchId },
        data: {
          lastSeq: nextSeq,
          cycle: nextCycle,
          currentInnings: nextInnings,
          currentOver: nextOver,
          status: 'LIVE',
        },
      });

      // 1. Immediate WebSocket ball broadcast
      wsHub.broadcast(matchId, {
        type: 'ball',
        seq: ball.seq,
        emittedAt: Date.now(),
        ball,
      });

      // 2. Score update convenience payload (includes striker & nonStriker)
      wsHub.broadcast(matchId, {
        type: 'score_update',
        matchId,
        cycle,
        innings,
        currentOver: nextOver,
        scoreboard: postScore,
      });

      // 3. Non-blocking async commentary patch
      generateBallCommentary(ball)
        .then(async (commentary) => {
          if (!commentary) return;
          await prisma.ball.update({
            where: { id: ball.id },
            data: { commentary },
          });
          wsHub.broadcast(matchId, {
            type: 'commentary',
            seq: ball.seq,
            commentary,
          });
        })
        .catch(() => {});

      // 4. Score over predictions when over completes
      if (overCompleted) {
        const result = await scoreOverPredictions(prisma, {
          matchId,
          cycle,
          innings,
          over,
        });
        if (result.scoredCount > 0) {
          wsHub.broadcast(matchId, {
            type: 'leaderboard_update',
            matchId,
            innings,
            over,
          });
        }
      }

      // 5. Async 3-highlight AI innings summary (G2)
      if (inningsCompleted) {
        const cycleBalls = await prisma.ball.findMany({
          where: { matchId, cycle },
          orderBy: { seq: 'asc' },
        });
        const snapshot = buildFactSnapshot(cycleBalls, match);
        generateInningsSummary(snapshot, innings)
          .then((highlights) => {
            wsHub.broadcast(matchId, {
              type: 'innings_summary',
              matchId,
              cycle,
              innings,
              highlights,
            });
          })
          .catch(() => {});
      }

      return ball;
    });
  }

  function startDemoLoop(intervalMs = 2500) {
    if (demoTimer) return;
    let tickCount = 0;
    demoTimer = setInterval(() => {
      tickCount += 1;
      simulateNextBall('demo').catch((err) => {
        console.error('[simulator] Demo tick failed:', err.message);
      });
      if (tickCount % 2 === 0) {
        simulateNextBall('ind-eng-t20').catch(() => {});
      }
    }, intervalMs);
    if (typeof demoTimer.unref === 'function') {
      demoTimer.unref();
    }
  }

  function stopDemoLoop() {
    if (demoTimer) {
      clearInterval(demoTimer);
      demoTimer = null;
    }
  }

  return {
    simulateNextBall,
    startDemoLoop,
    stopDemoLoop,
  };
}

module.exports = {
  createSimulator,
};
