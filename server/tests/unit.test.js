const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { computeScoreboard, buildFactSnapshot } = require('../src/services/scoreboard');
const { scorePrediction, bucketForRuns } = require('../src/services/predictions');
const { moderateChatMessage, askTheMatch } = require('../src/services/ai');
const { signToken, requireAuth, requireRole } = require('../src/middleware/auth');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('computeScoreboard & buildFactSnapshot', () => {
  it('returns zeroes for empty balls array', () => {
    const sb = computeScoreboard([]);
    assert.equal(sb.runs, 0);
    assert.equal(sb.wickets, 0);
    assert.equal(sb.legalBalls, 0);
    assert.equal(sb.overs, '0.0');
    assert.equal(sb.runRate, 0);
  });

  it('counts legal balls only for overs and runRate while including extras in runs', () => {
    const balls = [
      { runs: 4, extras: 0, isLegal: true, isWicket: false, batter: 'V. Kohli', bowler: 'M. Starc' },
      { runs: 0, extras: 1, extraType: 'WD', isLegal: false, isWicket: false, batter: 'V. Kohli', bowler: 'M. Starc' },
      { runs: 6, extras: 1, extraType: 'NB', isLegal: false, isWicket: false, batter: 'V. Kohli', bowler: 'M. Starc' },
      { runs: 1, extras: 0, isLegal: true, isWicket: false, batter: 'V. Kohli', bowler: 'M. Starc' },
      { runs: 0, extras: 0, isLegal: true, isWicket: true, batter: 'R. Sharma', bowler: 'M. Starc' },
      { runs: 2, extras: 0, isLegal: true, isWicket: false, batter: 'S. Yadav', bowler: 'P. Cummins' },
      { runs: 0, extras: 0, isLegal: true, isWicket: false, batter: 'S. Yadav', bowler: 'P. Cummins' },
      { runs: 4, extras: 0, isLegal: true, isWicket: false, batter: 'S. Yadav', bowler: 'P. Cummins' },
      { runs: 1, extras: 0, isLegal: true, isWicket: false, batter: 'S. Yadav', bowler: 'P. Cummins' },
    ];

    const sb = computeScoreboard(balls);
    assert.equal(sb.runs, 20);
    assert.equal(sb.wickets, 1);
    assert.equal(sb.legalBalls, 7);
    assert.equal(sb.overs, '1.1');
    assert.equal(sb.runRate, 17.14);
    assert.equal(sb.extras.total, 2);

    const snapshot = buildFactSnapshot(balls, { id: 'demo', title: 'IND vs AUS', teamA: 'IND', teamB: 'AUS', status: 'LIVE', cycle: 1, currentInnings: 1, currentOver: 1 });
    assert.equal(snapshot.topScorer.name, 'V. Kohli');
    assert.equal(snapshot.topScorer.runs, 11);
    assert.equal(snapshot.bestBowler.name, 'M. Starc');
    assert.equal(snapshot.bestBowler.wickets, 1);
  });
});

describe('scorePrediction', () => {
  it('maps runs to buckets and awards 10 / 3 / 0 points accurately', () => {
    assert.equal(bucketForRuns(0), '0-5');
    assert.equal(bucketForRuns(5), '0-5');
    assert.equal(bucketForRuns(6), '6-10');
    assert.equal(bucketForRuns(10), '6-10');
    assert.equal(bucketForRuns(11), '11+');

    assert.equal(scorePrediction('0-5', 4), 10);
    assert.equal(scorePrediction('0-5', 8), 3);
    assert.equal(scorePrediction('0-5', 14), 0);
    assert.equal(scorePrediction('6-10', 2), 3);
    assert.equal(scorePrediction('6-10', 9), 10);
    assert.equal(scorePrediction('6-10', 12), 3);
    assert.equal(scorePrediction('11+', 15), 10);
    assert.equal(scorePrediction('11+', 7), 3);
    assert.equal(scorePrediction('11+', 3), 0);
  });
});

describe('AI moderation & grounded askTheMatch', () => {
  it('blocks abusive messages and allows clean fan messages', async () => {
    const clean = await moderateChatMessage('What a cover drive by Kohli!');
    assert.equal(clean.allowed, true);

    const toxic = await moderateChatMessage('You are an idiot');
    assert.equal(toxic.allowed, false);
  });

  it('answers grounded questions from snapshot and refuses out-of-scope questions', async () => {
    const snapshot = buildFactSnapshot(
      [{ seq: 1, innings: 1, over: 0, ballInOver: 1, runs: 4, extras: 0, isLegal: true, isWicket: false, batter: 'V. Kohli', bowler: 'M. Starc' }],
      { id: 'demo', title: 'IND vs AUS', teamA: 'IND', teamB: 'AUS', status: 'LIVE', cycle: 1, currentInnings: 1, currentOver: 0 }
    );
    const scorerAnswer = await askTheMatch('Who is the top scorer?', snapshot);
    assert.match(scorerAnswer, /V\. Kohli/);
    assert.match(scorerAnswer, /4 runs/);

    const weatherAnswer = await askTheMatch('What is the weather forecast tomorrow?', snapshot);
    assert.match(weatherAnswer, /cannot be answered|stored match facts/i);
  });

  it('tracks striker/nonStriker rotation, yetToBat, and completed match results', async () => {
    const lineup = ['R. Sharma', 'S. Gill', 'V. Kohli', 'S. Yadav'];
    const balls = [
      { seq: 1, innings: 1, over: 0, ballInOver: 1, runs: 1, extras: 0, isLegal: true, isWicket: false, batter: 'R. Sharma', bowler: 'M. Starc' },
      { seq: 2, innings: 1, over: 0, ballInOver: 2, runs: 4, extras: 0, isLegal: true, isWicket: false, batter: 'S. Gill', bowler: 'M. Starc' },
      { seq: 3, innings: 1, over: 0, ballInOver: 3, runs: 0, extras: 0, isLegal: true, isWicket: true, batter: 'S. Gill', bowler: 'M. Starc' },
    ];
    const sb = computeScoreboard(balls, {
      lineup,
      fielders: ['T. Head'],
      target: 25,
      totalInningsLegalBalls: 18,
    });
    assert.equal(sb.striker.name, 'V. Kohli');
    assert.equal(sb.nonStriker.name, 'R. Sharma');
    assert.deepEqual(sb.yetToBat, ['S. Yadav']);
    assert.equal(sb.currentBatters.length, 2);
    assert.equal(sb.currentBatters[0].isStriker, true);
    assert.equal(sb.activeBowlers.length, 1);
    assert.equal(sb.activeBowlers[0].isCurrent, true);
    assert.equal(sb.lastWicket.batter, 'S. Gill');
    assert.equal(sb.lastWicket.runs, 4);
    assert.equal(sb.crr, 10);
    assert.equal(sb.rrr, 8);
    assert.equal(sb.runsNeeded, 20);
    assert.equal(sb.ballsRemaining, 15);

    const completedSnapshot = buildFactSnapshot(
      [
        { seq: 1, innings: 1, over: 0, ballInOver: 1, runs: 6, extras: 0, isLegal: true, isWicket: false, batter: 'R. Sharma', bowler: 'K. Ahmed' },
        { seq: 2, innings: 2, over: 0, ballInOver: 1, runs: 4, extras: 0, isLegal: true, isWicket: false, batter: 'R. Gaikwad', bowler: 'T. Boult' },
      ],
      { id: 'mi-csk-t20', title: 'Mumbai vs Chennai', teamA: 'MI', teamB: 'CSK', status: 'COMPLETED', currentInnings: 2, currentOver: 5 }
    );
    const winAnswer = await askTheMatch('Who won the match and by how much?', completedSnapshot);
    assert.match(winAnswer, /MI won by 2 runs/);
  });
});

describe('auth middleware', () => {
  it('enforces Bearer JWT and ADMIN role', () => {
    const unauthRes = createMockRes();
    let called = false;
    requireAuth({ headers: {} }, unauthRes, () => { called = true; });
    assert.equal(called, false);
    assert.equal(unauthRes.statusCode, 401);

    const token = signToken({ id: 'u1', email: 'fan@krikbuzz.live', name: 'Fan', role: 'FAN' });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const authRes = createMockRes();
    requireAuth(req, authRes, () => { called = true; });
    assert.equal(called, true);
    assert.equal(req.user.role, 'FAN');

    const roleRes = createMockRes();
    let adminCalled = false;
    requireRole('ADMIN')(req, roleRes, () => { adminCalled = true; });
    assert.equal(adminCalled, false);
    assert.equal(roleRes.statusCode, 403);
  });
});
