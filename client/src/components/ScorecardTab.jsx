import React, { useMemo, useState } from 'react';
import { computeScoreboard, computeMatchResult } from '../utils/scoreboard';
import { getInningsRoster, getMatchOversLimit } from '../utils/rosters';

export default function ScorecardTab({ match, balls }) {
  const matchId = match?.id || 'demo';
  const oversLimit = getMatchOversLimit(matchId);
  const activeCycle = match?.cycle || 1;
  const activeInnings = match?.currentInnings || 1;
  const [selectedInnings, setSelectedInnings] = useState(activeInnings);

  const cycleBalls = useMemo(
    () => balls.filter((b) => (b.cycle || 1) === activeCycle),
    [balls, activeCycle]
  );

  const inn1Balls = useMemo(
    () => cycleBalls.filter((b) => (b.innings || 1) === 1),
    [cycleBalls]
  );
  const inn2Balls = useMemo(
    () => cycleBalls.filter((b) => b.innings === 2),
    [cycleBalls]
  );

  const roster1 = useMemo(() => getInningsRoster(matchId, 1), [matchId]);
  const roster2 = useMemo(() => getInningsRoster(matchId, 2), [matchId]);

  const inn1Score = useMemo(
    () =>
      computeScoreboard(inn1Balls, {
        lineup: roster1.batters,
        fielders: roster2.batters,
      }),
    [inn1Balls, roster1, roster2]
  );
  const inn2Score = useMemo(
    () =>
      computeScoreboard(inn2Balls, {
        lineup: roster2.batters,
        fielders: roster1.batters,
        target: inn1Balls.length > 0 ? inn1Score.runs + 1 : null,
        totalInningsLegalBalls: oversLimit * 6,
        isCompleted: match?.status === 'COMPLETED',
      }),
    [inn2Balls, inn1Balls.length, inn1Score.runs, oversLimit, match?.status, roster1, roster2]
  );

  const matchResult = useMemo(
    () => computeMatchResult(match, inn1Score, inn2Score),
    [match, inn1Score, inn2Score]
  );

  const viewingInnings = selectedInnings === 2 && inn2Balls.length > 0 ? 2 : selectedInnings;
  const currentBalls = viewingInnings === 2 ? inn2Balls : inn1Balls;
  const scoreboard = viewingInnings === 2 ? inn2Score : inn1Score;

  const strikerName = scoreboard.striker?.name;
  const nonStrikerName = scoreboard.nonStriker?.name;
  const currentBowlerName = scoreboard.currentBowler?.name;

  const orderedBatters = useMemo(() => {
    const active = scoreboard.batterTable.filter((b) => !b.out);
    const out = scoreboard.batterTable.filter((b) => b.out);
    return [...active, ...out];
  }, [scoreboard.batterTable]);

  return (
    <div className="space-y-4 animate-view-enter">
      {matchResult && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-base font-bold text-emerald-900 shadow-sm">
          🏆 {matchResult}
        </div>
      )}

      {/* Innings Switcher */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm">
        {[
          { num: 1, team: match?.teamA || 'IND', score: inn1Score },
          { num: 2, team: match?.teamB || 'AUS', score: inn2Score },
        ].map((inn) => {
          const isSelected = viewingInnings === inn.num;
          return (
            <button
              key={inn.num}
              type="button"
              onClick={() => setSelectedInnings(inn.num)}
              className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-left transition ${
                isSelected
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div>
                <div className="text-sm font-bold uppercase tracking-wider opacity-75">
                  Innings {inn.num} • {inn.team}
                </div>
                <div className="text-base font-extrabold tabular-nums">
                  {inn.score.runs}/{inn.score.wickets}
                </div>
              </div>
              <div className="text-right text-sm opacity-80 tabular-nums">
                <div>{inn.score.overs} ov</div>
                <div>RR {inn.score.runRate}</div>
              </div>
            </button>
          );
        })}
      </div>

      {currentBalls.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-base text-slate-500 shadow-sm">
          Innings {viewingInnings} has not started yet.
        </div>
      ) : (
        <>
          {/* Full Batting Table */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
                Batting — {viewingInnings === 1 ? match?.teamA || 'IND' : match?.teamB || 'AUS'}
              </h2>
              <span className="text-sm font-semibold text-slate-500 tabular-nums">
                CRR: {scoreboard.runRate}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-base">
                <thead className="border-b border-slate-100 text-sm uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Batter</th>
                    <th className="px-2 py-2.5 font-semibold">Dismissal</th>
                    <th className="px-2 py-2.5 text-right font-semibold">R</th>
                    <th className="px-2 py-2.5 text-right font-semibold">B</th>
                    <th className="px-2 py-2.5 text-right font-semibold">4s</th>
                    <th className="px-2 py-2.5 text-right font-semibold">6s</th>
                    <th className="px-4 py-2.5 text-right font-semibold">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orderedBatters.map((b) => {
                    const isCrease = !b.out;
                    const isStriker = b.name === strikerName && isCrease;
                    const isNonStriker = b.name === nonStrikerName && isCrease;
                    return (
                      <tr
                        key={b.name}
                        className={isCrease ? 'bg-emerald-50/40' : 'bg-white'}
                      >
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {b.name}
                          {isStriker && (
                            <span className="ml-1 font-bold text-emerald-700" title="Striker">
                              *
                            </span>
                          )}
                          {isNonStriker && match?.status !== 'COMPLETED' && (
                            <span className="ml-1.5 text-sm font-medium text-slate-500">
                              (non-striker)
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-sm">
                          {b.out ? (
                            <span className="font-medium text-slate-600">{b.dismissal}</span>
                          ) : (
                            <span className="font-semibold text-emerald-700">not out</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                          {b.runs}
                        </td>
                        <td className="px-2 py-2.5 text-right text-slate-600 tabular-nums">
                          {b.balls}
                        </td>
                        <td className="px-2 py-2.5 text-right text-slate-600 tabular-nums">
                          {b.fours}
                        </td>
                        <td className="px-2 py-2.5 text-right text-slate-600 tabular-nums">
                          {b.sixes}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums">
                          {b.strikeRate}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {scoreboard.yetToBat.length > 0 && (
              <div className="border-t border-slate-100 bg-white px-4 py-3 text-sm text-slate-600">
                <span className="font-semibold text-slate-700">Yet to Bat: </span>
                {scoreboard.yetToBat.join(', ')}
              </div>
            )}

            <div className="divide-y divide-slate-100 border-t border-slate-200 bg-slate-50/60 text-sm sm:text-base">
              <div className="flex items-center justify-between px-4 py-2.5">
                <span className="font-medium text-slate-600">Extras</span>
                <span className="text-slate-700 tabular-nums">
                  <strong className="font-bold text-slate-900">{scoreboard.extras.total}</strong>{' '}
                  (WD {scoreboard.extras.WD}, NB {scoreboard.extras.NB}, LB {scoreboard.extras.LB}, B{' '}
                  {scoreboard.extras.B})
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5 font-bold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">
                  {scoreboard.runs}/{scoreboard.wickets} ({scoreboard.overs} ov, RR{' '}
                  {scoreboard.runRate})
                </span>
              </div>
            </div>
          </section>

          {/* Fall of Wickets Strip */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              Fall of Wickets
            </h3>
            {scoreboard.fallOfWickets.length === 0 ? (
              <p className="mt-1.5 text-sm text-slate-500">No wickets have fallen yet.</p>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {scoreboard.fallOfWickets.map((w) => (
                  <span
                    key={w.wicketNumber}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-sm font-medium text-rose-900 tabular-nums"
                  >
                    <strong>{w.score}</strong> ({w.batter}, {w.over} ov)
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Full Bowling Table */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
                Bowling
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-base">
                <thead className="border-b border-slate-100 text-sm uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Bowler</th>
                    <th className="px-2 py-2.5 text-right font-semibold">O</th>
                    <th className="px-2 py-2.5 text-right font-semibold">R</th>
                    <th className="px-2 py-2.5 text-right font-semibold">W</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scoreboard.bowlerTable.map((bw) => {
                    const isBowling =
                      bw.name === currentBowlerName && match?.status !== 'COMPLETED';
                    return (
                      <tr
                        key={bw.name}
                        className={isBowling ? 'bg-sky-50/50' : 'bg-white'}
                      >
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {bw.name}
                          {isBowling && (
                            <span className="ml-2 rounded bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-700">
                              Bowling
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right text-slate-600 tabular-nums">
                          {bw.overs}
                        </td>
                        <td className="px-2 py-2.5 text-right text-slate-600 tabular-nums">
                          {bw.runsConceded}
                        </td>
                        <td className="px-2 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                          {bw.wickets}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums">
                          {bw.economy}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
