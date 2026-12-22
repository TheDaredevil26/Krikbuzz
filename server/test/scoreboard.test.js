const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { computeScoreboard } = require('../src/lib/scoreboard');

describe('computeScoreboard', () => {
  it('returns zeroes for empty balls array', () => {
    assert.deepEqual(computeScoreboard([]), {
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      overs: '0.0',
      runRate: 0,
    });
  });

  it('counts legal balls only for overs and runRate, while including wides/no-balls in runs', () => {
    const balls = [
      { runs: 4, extras: 0, isLegal: true, isWicket: false },
      { runs: 0, extras: 1, extraType: 'WD', isLegal: false, isWicket: false },
      { runs: 6, extras: 1, extraType: 'NB', isLegal: false, isWicket: false },
      { runs: 1, extras: 0, isLegal: true, isWicket: false },
      { runs: 0, extras: 0, isLegal: true, isWicket: true },
      { runs: 2, extras: 0, isLegal: true, isWicket: false },
      { runs: 0, extras: 0, isLegal: true, isWicket: false },
      { runs: 4, extras: 0, isLegal: true, isWicket: false },
      { runs: 1, extras: 0, isLegal: true, isWicket: false },
    ];

    // Total runs = 4 + 1 + 7 + 1 + 0 + 2 + 0 + 4 + 1 = 20
    // Legal balls = 7 -> overs = "1.1"
    // Run rate = (20 / 7) * 6 = 17.142857... -> 17.14
    assert.deepEqual(computeScoreboard(balls), {
      runs: 20,
      wickets: 1,
      legalBalls: 7,
      overs: '1.1',
      runRate: 17.14,
    });
  });

  it('returns runRate 0 when only illegal balls have been bowled', () => {
    const balls = [
      { runs: 0, extras: 1, extraType: 'WD', isLegal: false, isWicket: false },
      { runs: 4, extras: 1, extraType: 'NB', isLegal: false, isWicket: false },
    ];

    assert.deepEqual(computeScoreboard(balls), {
      runs: 6,
      wickets: 0,
      legalBalls: 0,
      overs: '0.0',
      runRate: 0,
    });
  });
});
