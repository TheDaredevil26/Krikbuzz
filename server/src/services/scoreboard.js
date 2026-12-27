const { getInningsRoster, getMatchOversLimit } = require('./rosters');

const DISMISSAL_TEMPLATES = [
  (bowler, fielders, idx) => `c ${fielders[idx % fielders.length]} b ${bowler}`,
  (bowler) => `b ${bowler}`,
  (bowler) => `lbw b ${bowler}`,
  (bowler, fielders, idx) => `c ${fielders[(idx + 1) % fielders.length]} b ${bowler}`,
];

/**
 * Pure scoreboard computation from an array of ball deliveries.
 * Counts legal balls only (`isLegal === true`) for overs and run rate.
 * Exposes currentBatters, activeBowlers, lastWicket, crr, rrr, and extrasTotal.
 *
 * @param {Array<Object>} balls
 * @param {Object} [options]
 */
function computeScoreboard(balls = [], options = {}) {
  const lineup = Array.isArray(options.lineup) && options.lineup.length >= 2 ? options.lineup : null;
  const fielders =
    Array.isArray(options.fielders) && options.fielders.length > 0
      ? options.fielders
      : ['Keeper', 'Slip', 'Mid-off', 'Deep Square'];

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extrasTotal = 0;
  const extrasByType = { WD: 0, NB: 0, LB: 0, B: 0 };

  const battersMap = new Map();
  const bowlersMap = new Map();
  const fallOfWickets = [];
  const bowlerOverOrder = [];
  const oversMap = new Map();
  let lastWicket = null;
  let partnershipRuns = 0;
  let partnershipBalls = 0;

  let striker = lineup ? lineup[0] : null;
  let nonStriker = lineup ? lineup[1] : null;
  let nextBatterIdx = lineup ? 2 : 0;

  if (lineup) {
    for (const starter of [striker, nonStriker]) {
      battersMap.set(starter, {
        name: starter,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissal: 'not out',
        strikeRate: 0,
      });
    }
  }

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

    const overIdx = Number(ball.over ?? Math.floor(Math.max(0, legalBalls - 1) / 6));
    if (!oversMap.has(overIdx)) {
      oversMap.set(overIdx, { over: overIdx, runs: 0, wickets: 0 });
    }
    const oStat = oversMap.get(overIdx);
    oStat.runs += totalBallRuns;
    if (isWicket) oStat.wickets += 1;

    partnershipRuns += totalBallRuns;
    if (isLegal) partnershipBalls += 1;

    const oversSoFar = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
    const batterName = ball.batter || striker || 'Unknown Batter';
    const bowlerName = ball.bowler || 'Unknown Bowler';

    if (bowlerOverOrder[bowlerOverOrder.length - 1] !== bowlerName) {
      bowlerOverOrder.push(bowlerName);
    }

    if (!battersMap.has(batterName)) {
      battersMap.set(batterName, {
        name: batterName,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissal: 'not out',
        strikeRate: 0,
      });
    }
    const bStat = battersMap.get(batterName);
    if (ball.extraType !== 'WD') {
      bStat.runs += batRuns;
      if (isLegal) {
        bStat.balls += 1;
      }
      if (batRuns === 4) bStat.fours += 1;
      if (batRuns === 6) bStat.sixes += 1;
    }
    bStat.strikeRate =
      bStat.balls > 0 ? Number(((bStat.runs / bStat.balls) * 100).toFixed(2)) : 0;

    if (isWicket) {
      bStat.out = true;
      const tmpl = DISMISSAL_TEMPLATES[(wickets - 1) % DISMISSAL_TEMPLATES.length];
      const dismissalText = tmpl(bowlerName, fielders, wickets);
      bStat.dismissal = dismissalText;
      const teamScoreAtFall = `${runs}/${wickets}`;
      fallOfWickets.push({
        wicketNumber: wickets,
        score: teamScoreAtFall,
        over: oversSoFar,
        batter: batterName,
        bowler: bowlerName,
      });
      lastWicket = {
        batter: batterName,
        runs: bStat.runs,
        balls: bStat.balls,
        bowler: bowlerName,
        dismissal: dismissalText,
        teamScoreAtFall,
        over: oversSoFar,
      };
      partnershipRuns = 0;
      partnershipBalls = 0;

      if (lineup && nextBatterIdx < lineup.length) {
        const incoming = lineup[nextBatterIdx];
        nextBatterIdx += 1;
        if (!battersMap.has(incoming)) {
          battersMap.set(incoming, {
            name: incoming,
            runs: 0,
            balls: 0,
            fours: 0,
            sixes: 0,
            out: false,
            dismissal: 'not out',
            strikeRate: 0,
          });
        }
        if (batterName === nonStriker) {
          nonStriker = incoming;
        } else {
          striker = incoming;
        }
      }
    } else if (lineup) {
      const runningRuns =
        ball.extraType === 'B' || ball.extraType === 'LB' ? extraRuns : batRuns;
      if (runningRuns % 2 === 1 && striker && nonStriker) {
        const tmp = striker;
        striker = nonStriker;
        nonStriker = tmp;
      }
    }

    // Bowler stats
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

    if (lineup && isLegal && legalBalls > 0 && legalBalls % 6 === 0 && striker && nonStriker) {
      const tmp = striker;
      striker = nonStriker;
      nonStriker = tmp;
    }
  }

  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  const runRate = legalBalls > 0 ? Number(((runs / legalBalls) * 6).toFixed(2)) : 0;
  const crr = runRate;

  // Required Run Rate (only when chasing in Innings 2 while live & runs < target)
  const target = typeof options.target === 'number' ? options.target : null;
  const totalInningsLegalBalls =
    typeof options.totalInningsLegalBalls === 'number' ? options.totalInningsLegalBalls : 0;
  const isCompleted = Boolean(options.isCompleted);

  let runsNeeded = null;
  let ballsRemaining = null;
  let rrr = null;

  if (target !== null && !isCompleted && runs < target && totalInningsLegalBalls > 0) {
    runsNeeded = Math.max(0, target - runs);
    ballsRemaining = Math.max(0, totalInningsLegalBalls - legalBalls);
    rrr =
      ballsRemaining > 0 && runsNeeded > 0
        ? Number(((runsNeeded / ballsRemaining) * 6).toFixed(2))
        : null;
  }

  const batterTable = Array.from(battersMap.values());
  const bowlerTable = Array.from(bowlersMap.values());
  const yetToBat = lineup ? lineup.filter((name) => !battersMap.has(name)) : [];

  const strikerStats = striker ? battersMap.get(striker) || null : null;
  const nonStrikerStats = nonStriker ? battersMap.get(nonStriker) || null : null;

  const currentBatters = [];
  if (wickets < 10) {
    if (strikerStats && !strikerStats.out) {
      currentBatters.push({
        name: strikerStats.name,
        runs: strikerStats.runs,
        balls: strikerStats.balls,
        fours: strikerStats.fours,
        sixes: strikerStats.sixes,
        strikeRate: strikerStats.strikeRate,
        isStriker: true,
      });
    }
    if (nonStrikerStats && !nonStrikerStats.out && nonStrikerStats.name !== strikerStats?.name) {
      currentBatters.push({
        name: nonStrikerStats.name,
        runs: nonStrikerStats.runs,
        balls: nonStrikerStats.balls,
        fours: nonStrikerStats.fours,
        sixes: nonStrikerStats.sixes,
        strikeRate: nonStrikerStats.strikeRate,
        isStriker: false,
      });
    }
  }

  const currentBowlerName =
    bowlerOverOrder.length > 0 ? bowlerOverOrder[bowlerOverOrder.length - 1] : null;
  const prevBowlerName =
    bowlerOverOrder.length > 1 ? bowlerOverOrder[bowlerOverOrder.length - 2] : null;

  const activeBowlers = [];
  if (currentBowlerName && bowlersMap.has(currentBowlerName)) {
    const bw = bowlersMap.get(currentBowlerName);
    activeBowlers.push({
      name: bw.name,
      overs: bw.overs,
      runs: bw.runsConceded,
      wickets: bw.wickets,
      economy: bw.economy,
      isCurrent: true,
    });
  }
  if (prevBowlerName && prevBowlerName !== currentBowlerName && bowlersMap.has(prevBowlerName)) {
    const bw = bowlersMap.get(prevBowlerName);
    activeBowlers.push({
      name: bw.name,
      overs: bw.overs,
      runs: bw.runsConceded,
      wickets: bw.wickets,
      economy: bw.economy,
      isCurrent: false,
    });
  }

  const currentBowler =
    currentBowlerName && bowlersMap.has(currentBowlerName)
      ? bowlersMap.get(currentBowlerName)
      : null;

  return {
    runs,
    wickets,
    legalBalls,
    overs,
    runRate,
    crr,
    rrr,
    target,
    runsNeeded,
    ballsRemaining,
    extrasTotal,
    extras: {
      total: extrasTotal,
      wd: extrasByType.WD,
      nb: extrasByType.NB,
      lb: extrasByType.LB,
      b: extrasByType.B,
      ...extrasByType,
    },
    striker: strikerStats,
    nonStriker: nonStrikerStats,
    currentBatters,
    currentBowler,
    activeBowlers,
    lastWicket,
    partnership: {
      runs: partnershipRuns,
      balls: partnershipBalls,
    },
    overByOver: Array.from(oversMap.values()).sort((a, b) => a.over - b.over),
    batterTable,
    bowlerTable,
    yetToBat,
    fallOfWickets,
  };
}

function computeMatchResult(match, inn1Score, inn2Score) {
  if (!match || !inn1Score || !inn2Score) return null;
  if (match.status !== 'COMPLETED') return null;

  const teamA = match.teamA || 'Team A';
  const teamB = match.teamB || 'Team B';
  const target = inn1Score.runs + 1;

  if (inn2Score.runs >= target) {
    const wicketsLeft = Math.max(1, 10 - inn2Score.wickets);
    return `${teamB} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
  }
  if (inn1Score.runs > inn2Score.runs) {
    const runMargin = inn1Score.runs - inn2Score.runs;
    return `${teamA} won by ${runMargin} run${runMargin === 1 ? '' : 's'}`;
  }
  return 'Match Tied';
}

/**
 * Build a deterministic, grounded JSON fact snapshot from match + balls.
 */
function buildFactSnapshot(balls = [], match = null) {
  const matchId = match?.id || 'demo';
  const oversLimit = getMatchOversLimit(matchId);
  const roster1 = getInningsRoster(matchId, 1);
  const roster2 = getInningsRoster(matchId, 2);

  const innings1Balls = balls.filter((b) => (b.innings || 1) === 1);
  const innings2Balls = balls.filter((b) => b.innings === 2);

  const innings1 =
    innings1Balls.length > 0
      ? computeScoreboard(innings1Balls, {
          lineup: roster1.batters,
          fielders: roster2.batters,
        })
      : null;

  const target = innings1 && ((match?.currentInnings || 1) === 2 || match?.status === 'COMPLETED')
    ? innings1.runs + 1
    : null;

  const innings2 =
    innings2Balls.length > 0
      ? computeScoreboard(innings2Balls, {
          lineup: roster2.batters,
          fielders: roster1.batters,
          target,
          totalInningsLegalBalls: oversLimit * 6,
          isCompleted: match?.status === 'COMPLETED',
        })
      : null;

  const currentInnings = match?.currentInnings || (innings2Balls.length > 0 ? 2 : 1);
  const activeScoreboard =
    (currentInnings === 2 && innings2) || innings1 || computeScoreboard([]);

  const allBatters = [
    ...(innings1 ? innings1.batterTable.map((b) => ({ ...b, innings: 1, team: match?.teamA })) : []),
    ...(innings2 ? innings2.batterTable.map((b) => ({ ...b, innings: 2, team: match?.teamB })) : []),
  ];
  const allBowlers = [
    ...(innings1 ? innings1.bowlerTable.map((b) => ({ ...b, innings: 1, team: match?.teamB })) : []),
    ...(innings2 ? innings2.bowlerTable.map((b) => ({ ...b, innings: 2, team: match?.teamA })) : []),
  ];

  const topScorer =
    allBatters.length > 0
      ? [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]
      : null;

  const bestBowler =
    allBowlers.length > 0
      ? [...allBowlers].sort(
          (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
        )[0]
      : null;

  const result = computeMatchResult(match, innings1, innings2);
  const lastBall = balls.length > 0 ? balls[balls.length - 1] : null;

  return {
    match: match
      ? {
          id: match.id,
          title: match.title,
          teamA: match.teamA,
          teamB: match.teamB,
          status: match.status,
          currentInnings: match.currentInnings,
          currentOver: match.currentOver,
          oversPerInnings: oversLimit,
        }
      : null,
    totalDeliveries: balls.length,
    currentInnings,
    target,
    result,
    scoreboard: {
      runs: activeScoreboard.runs,
      wickets: activeScoreboard.wickets,
      overs: activeScoreboard.overs,
      legalBalls: activeScoreboard.legalBalls,
      runRate: activeScoreboard.runRate,
      crr: activeScoreboard.crr,
      rrr: activeScoreboard.rrr,
      runsNeeded: activeScoreboard.runsNeeded,
      ballsRemaining: activeScoreboard.ballsRemaining,
      extrasTotal: activeScoreboard.extrasTotal,
      extras: activeScoreboard.extras,
      currentBatters: activeScoreboard.currentBatters,
      activeBowlers: activeScoreboard.activeBowlers,
      lastWicket: activeScoreboard.lastWicket,
    },
    innings1,
    innings2,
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
  computeMatchResult,
  buildFactSnapshot,
};
