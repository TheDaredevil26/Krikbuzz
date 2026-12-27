const VALID_BUCKETS = ['0-5', '6-10', '11+'];

/**
 * Map actual runs in an over to its bucket.
 * @param {number} actualRuns
 * @returns {"0-5" | "6-10" | "11+"}
 */
function bucketForRuns(actualRuns) {
  if (actualRuns <= 5) return '0-5';
  if (actualRuns <= 10) return '6-10';
  return '11+';
}

/**
 * Pure prediction scoring function:
 * - 10 points: exact bucket match
 * - 3 points: adjacent bucket (0-5 <-> 6-10, 6-10 <-> 11+)
 * - 0 points: otherwise
 *
 * @param {string} predictedBucket
 * @param {number} actualRuns
 * @returns {number}
 */
function scorePrediction(predictedBucket, actualRuns) {
  const predIdx = VALID_BUCKETS.indexOf(predictedBucket);
  if (predIdx === -1) return 0;

  const actualBucket = bucketForRuns(actualRuns);
  const actualIdx = VALID_BUCKETS.indexOf(actualBucket);

  const diff = Math.abs(predIdx - actualIdx);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

/**
 * Check whether an over is already locked (started or completed) for predictions.
 * An over is locked if the match has already reached or passed that over in the current/later innings,
 * or if any ball for `(matchId, cycle, innings, over)` already exists in DB.
 */
async function isOverLocked(prisma, { matchId, cycle, innings, over }) {
  const existingBall = await prisma.ball.findFirst({
    where: { matchId, cycle, innings, over },
    select: { id: true },
  });
  if (existingBall) return true;

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { currentInnings: true, currentOver: true },
  });
  if (!match) return true;

  if (innings < match.currentInnings) return true;
  if (innings === match.currentInnings && over < match.currentOver) return true;

  return false;
}

/**
 * Score all unscored predictions for a completed over.
 */
async function scoreOverPredictions(prisma, { matchId, cycle, innings, over }) {
  const overBalls = await prisma.ball.findMany({
    where: { matchId, cycle, innings, over },
    select: { runs: true, extras: true },
  });

  const actualRuns = overBalls.reduce(
    (sum, b) => sum + Number(b.runs || 0) + Number(b.extras || 0),
    0
  );

  const unscored = await prisma.prediction.findMany({
    where: { matchId, cycle, innings, over, scored: false },
  });

  if (unscored.length === 0) {
    return { actualRuns, scoredCount: 0 };
  }

  await prisma.$transaction(
    unscored.map((pred) =>
      prisma.prediction.update({
        where: { id: pred.id },
        data: {
          points: scorePrediction(pred.bucket, actualRuns),
          scored: true,
        },
      })
    )
  );

  return { actualRuns, scoredCount: unscored.length };
}

module.exports = {
  VALID_BUCKETS,
  bucketForRuns,
  scorePrediction,
  isOverLocked,
  scoreOverPredictions,
};
