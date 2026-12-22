/**
 * Pure scoreboard computation from an array of ball deliveries.
 * Counts legal balls only (`isLegal === true`) for overs and run rate.
 *
 * @param {Array<{runs?: number, extras?: number, isWicket?: boolean, isLegal?: boolean}>} balls
 * @returns {{ runs: number, wickets: number, legalBalls: number, overs: string, runRate: number }}
 */
function computeScoreboard(balls = []) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const ball of balls) {
    runs += (ball.runs || 0) + (ball.extras || 0);
    if (ball.isWicket === true) {
      wickets += 1;
    }
    if (ball.isLegal === true) {
      legalBalls += 1;
    }
  }

  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  const runRate = legalBalls > 0 ? Number(((runs / legalBalls) * 6).toFixed(2)) : 0;

  return {
    runs,
    wickets,
    legalBalls,
    overs,
    runRate,
  };
}

module.exports = {
  computeScoreboard,
};
