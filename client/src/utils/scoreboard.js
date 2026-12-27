/**
 * Client-side pure scoreboard computation matching server/src/services/scoreboard.js.
 * Counts legal balls only (`isLegal === true`) for overs and run rate.
 */
export function computeScoreboard(balls = []) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extrasTotal = 0;
  const battersMap = new Map();
  const bowlersMap = new Map();

  for (const ball of balls) {
    const batRuns = Number(ball.runs || 0);
    const extraRuns = Number(ball.extras || 0);
    const totalBallRuns = batRuns + extraRuns;
    const isLegal = ball.isLegal === true;
    const isWicket = ball.isWicket === true;

    runs += totalBallRuns;
    extrasTotal += extraRuns;
    if (isWicket) wickets += 1;
    if (isLegal) legalBalls += 1;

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
    if (ball.extraType !== 'WD') {
      bStat.runs += batRuns;
      if (isLegal) bStat.balls += 1;
      if (batRuns === 4) bStat.fours += 1;
      if (batRuns === 6) bStat.sixes += 1;
    }
    if (isWicket) bStat.out = true;
    bStat.strikeRate =
      bStat.balls > 0 ? Number(((bStat.runs / bStat.balls) * 100).toFixed(1)) : 0;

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
    if (ball.extraType !== 'B' && ball.extraType !== 'LB') {
      bwStat.runsConceded += totalBallRuns;
    }
    if (isLegal) bwStat.legalBalls += 1;
    if (isWicket) bwStat.wickets += 1;
    bwStat.overs = `${Math.floor(bwStat.legalBalls / 6)}.${bwStat.legalBalls % 6}`;
    bwStat.economy =
      bwStat.legalBalls > 0
        ? Number(((bwStat.runsConceded / bwStat.legalBalls) * 6).toFixed(2))
        : 0;
  }

  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  const runRate = legalBalls > 0 ? Number(((runs / legalBalls) * 6).toFixed(2)) : 0;

  return {
    runs,
    wickets,
    legalBalls,
    overs,
    runRate,
    extrasTotal,
    batterTable: Array.from(battersMap.values()),
    bowlerTable: Array.from(bowlersMap.values()),
  };
}
