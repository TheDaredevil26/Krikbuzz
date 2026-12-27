/**
 * Pure scoreboard computation from an array of ball deliveries.
 * Counts legal balls only (`isLegal === true`) for overs and run rate.
 * Also computes batterTable, bowlerTable, extras breakdown, and fallOfWickets.
 *
 * @param {Array<Object>} balls
 */
function computeScoreboard(balls = []) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extrasTotal = 0;
  const extrasByType = { WD: 0, NB: 0, LB: 0, B: 0 };

  const battersMap = new Map();
  const bowlersMap = new Map();
  const fallOfWickets = [];

  for (const ball of balls) {
    const batRuns = Number(ball.runs || 0);
    const extraRuns = Number(ball.extras || 0);
    const totalBallRuns = batRuns + extraRuns;
    const isLegal = ball.isLegal === true;
    const isWicket = ball.isWicket === true;

    runs += totalBallRuns;
    extrasTotal += extraRuns;
    if (ball.extraType && extrasByType[ball.extraType] !== undefined) {
      extrasByType[ball.extraType] += extraRuns;
    }
    if (isWicket) {
      wickets += 1;
    }
    if (isLegal) {
      legalBalls += 1;
    }

    const oversSoFar = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

    // Batter stats
    const batterName = ball.batter || 'Unknown Batter';
    if (!battersMap.has(batterName)) {
      battersMap.set(batterName, {
        name: batterName,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        strikeRate: 0,
      });
    }
    const bStat = battersMap.get(batterName);
    // Wides do not count as balls faced by batter; bat runs on NB/legal count
    if (ball.extraType !== 'WD') {
      bStat.runs += batRuns;
      if (isLegal) {
        bStat.balls += 1;
      }
      if (batRuns === 4) bStat.fours += 1;
      if (batRuns === 6) bStat.sixes += 1;
    }
    if (isWicket) {
      bStat.out = true;
      fallOfWickets.push({
        wicketNumber: wickets,
        score: `${runs}/${wickets}`,
        over: oversSoFar,
        batter: batterName,
        bowler: ball.bowler || 'Unknown Bowler',
      });
    }
    bStat.strikeRate =
      bStat.balls > 0 ? Number(((bStat.runs / bStat.balls) * 100).toFixed(2)) : 0;

    // Bowler stats
    const bowlerName = ball.bowler || 'Unknown Bowler';
    if (!bowlersMap.has(bowlerName)) {
      bowlersMap.set(bowlerName, {
        name: bowlerName,
        legalBalls: 0,
        overs: '0.0',
        runsConceded: 0,
        wickets: 0,
        economy: 0,
      });
    }
    const bwStat = bowlersMap.get(bowlerName);
    // Byes and Leg Byes don't count against bowler runs conceded
    if (ball.extraType !== 'B' && ball.extraType !== 'LB') {
      bwStat.runsConceded += totalBallRuns;
    }
    if (isLegal) {
      bwStat.legalBalls += 1;
    }
    if (isWicket) {
      bwStat.wickets += 1;
    }
    bwStat.overs = `${Math.floor(bwStat.legalBalls / 6)}.${bwStat.legalBalls % 6}`;
    bwStat.economy =
      bwStat.legalBalls > 0
        ? Number(((bwStat.runsConceded / bwStat.legalBalls) * 6).toFixed(2))
        : 0;
  }

  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  const runRate = legalBalls > 0 ? Number(((runs / legalBalls) * 6).toFixed(2)) : 0;

  const batterTable = Array.from(battersMap.values());
  const bowlerTable = Array.from(bowlersMap.values());

  return {
    runs,
    wickets,
    legalBalls,
    overs,
    runRate,
    extras: {
      total: extrasTotal,
      ...extrasByType,
    },
    batterTable,
    bowlerTable,
    fallOfWickets,
  };
}

/**
 * Build a deterministic, grounded JSON fact snapshot from match + balls.
 * Used as the sole context for Ask the Match AI Q&A.
 */
function buildFactSnapshot(balls = [], match = null) {
  const innings1Balls = balls.filter((b) => (b.innings || 1) === 1);
  const innings2Balls = balls.filter((b) => b.innings === 2);

  const currentInnings = match?.currentInnings || (innings2Balls.length > 0 ? 2 : 1);
  const activeBalls = currentInnings === 2 && innings2Balls.length > 0 ? innings2Balls : innings1Balls;
  const activeScoreboard = computeScoreboard(activeBalls);

  const allBatters = [
    ...computeScoreboard(innings1Balls).batterTable.map((b) => ({ ...b, innings: 1 })),
    ...computeScoreboard(innings2Balls).batterTable.map((b) => ({ ...b, innings: 2 })),
  ];
  const allBowlers = [
    ...computeScoreboard(innings1Balls).bowlerTable.map((b) => ({ ...b, innings: 1 })),
    ...computeScoreboard(innings2Balls).bowlerTable.map((b) => ({ ...b, innings: 2 })),
  ];

  const topScorer =
    activeScoreboard.batterTable.length > 0
      ? [...activeScoreboard.batterTable].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]
      : null;

  const bestBowler =
    activeScoreboard.bowlerTable.length > 0
      ? [...activeScoreboard.bowlerTable].sort(
          (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
        )[0]
      : null;

  const lastBall = balls.length > 0 ? balls[balls.length - 1] : null;

  return {
    match: match
      ? {
          id: match.id,
          title: match.title,
          teamA: match.teamA,
          teamB: match.teamB,
          status: match.status,
          cycle: match.cycle || 1,
          currentInnings: match.currentInnings,
          currentOver: match.currentOver,
        }
      : null,
    totalDeliveries: balls.length,
    currentInnings,
    scoreboard: {
      runs: activeScoreboard.runs,
      wickets: activeScoreboard.wickets,
      overs: activeScoreboard.overs,
      legalBalls: activeScoreboard.legalBalls,
      runRate: activeScoreboard.runRate,
      extras: activeScoreboard.extras,
    },
    innings1: innings1Balls.length > 0 ? computeScoreboard(innings1Balls) : null,
    innings2: innings2Balls.length > 0 ? computeScoreboard(innings2Balls) : null,
    topScorer,
    bestBowler,
    batterTable: activeScoreboard.batterTable,
    bowlerTable: activeScoreboard.bowlerTable,
    allBatters,
    allBowlers,
    fallOfWickets: activeScoreboard.fallOfWickets,
    lastBall: lastBall
      ? {
          seq: lastBall.seq,
          innings: lastBall.innings,
          over: lastBall.over,
          ballInOver: lastBall.ballInOver,
          runs: lastBall.runs,
          extras: lastBall.extras,
          extraType: lastBall.extraType,
          isWicket: lastBall.isWicket,
          batter: lastBall.batter,
          bowler: lastBall.bowler,
          commentary: lastBall.commentary,
        }
      : null,
  };
}

module.exports = {
  computeScoreboard,
  buildFactSnapshot,
};
