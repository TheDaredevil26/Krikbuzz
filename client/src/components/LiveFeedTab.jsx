import React from 'react';
import { getBallBadge } from '../utils/ballStyle';
import ManhattanChart from './ManhattanChart';

export default function LiveFeedTab({ balls, scoreboard, inningsSummary }) {
  const recentBalls = [...balls].reverse().slice(0, 30);
  const currentBatters = scoreboard.currentBatters || [];
  const activeBowlers = scoreboard.activeBowlers || [];
  const lastWicket = scoreboard.lastWicket;
  const partnership = scoreboard.partnership || { runs: 0, balls: 0 };
  const overByOver = scoreboard.overByOver || [];

  return (
    <div className="space-y-4 animate-view-enter">
      {inningsSummary && inningsSummary.highlights?.length > 0 && (
        <section
          aria-label="Innings Summary"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm"
        >
          <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-800">
            Innings {inningsSummary.innings} AI Highlights
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-base text-emerald-950">
            {inningsSummary.highlights.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Only 2 Current Batters + Only Current & Previous Bowler */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-sm font-bold uppercase tracking-wider text-slate-600">
            At the Crease
          </div>
          {currentBatters.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">Waiting for batters...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-base">
                <thead className="border-b border-slate-100 text-sm text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Batter</th>
                    <th className="px-2 py-2 text-right font-semibold">R</th>
                    <th className="px-2 py-2 text-right font-semibold">B</th>
                    <th className="px-2 py-2 text-right font-semibold">4s</th>
                    <th className="px-2 py-2 text-right font-semibold">6s</th>
                    <th className="px-4 py-2 text-right font-semibold">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {currentBatters.map((b) => (
                    <tr
                      key={b.name}
                      className={b.isStriker ? 'bg-emerald-50/60' : 'bg-white'}
                    >
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {b.name}
                        {b.isStriker && (
                          <span className="ml-1 font-bold text-emerald-700">*</span>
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-sm font-bold uppercase tracking-wider text-slate-600">
            Bowlers
          </div>
          {activeBowlers.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">Waiting for first delivery...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-base">
                <thead className="border-b border-slate-100 text-sm text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Bowler</th>
                    <th className="px-2 py-2 text-right font-semibold">O</th>
                    <th className="px-2 py-2 text-right font-semibold">R</th>
                    <th className="px-2 py-2 text-right font-semibold">W</th>
                    <th className="px-4 py-2 text-right font-semibold">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeBowlers.map((bw) => (
                    <tr
                      key={bw.name}
                      className={bw.isCurrent ? 'bg-sky-50/60' : 'bg-white'}
                    >
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {bw.name}
                        {bw.isCurrent && (
                          <span className="ml-1 font-bold text-sky-700">*</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-right text-slate-600 tabular-nums">
                        {bw.overs}
                      </td>
                      <td className="px-2 py-2.5 text-right text-slate-600 tabular-nums">
                        {bw.runs}
                      </td>
                      <td className="px-2 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                        {bw.wickets}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums">
                        {bw.economy}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Current Partnership & Last Out Batsman Box */}
      <div className="grid gap-3 sm:grid-cols-2">
        <section
          aria-label="Current Partnership"
          className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm"
        >
          <span className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Partnership
          </span>
          <span className="text-base font-bold text-slate-900 tabular-nums">
            {partnership.runs} ({partnership.balls} balls)
          </span>
        </section>

        {lastWicket ? (
          <section
            aria-label="Last Wicket"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-3 shadow-sm"
          >
            <div className="flex flex-wrap items-center gap-2 text-sm sm:text-base">
              <span className="rounded-md bg-rose-600 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
                Last Wicket
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {lastWicket.batter} {lastWicket.runs} ({lastWicket.balls})
              </span>
              <span className="text-sm text-slate-600">{lastWicket.dismissal}</span>
            </div>
            <span className="text-sm font-medium text-rose-900 tabular-nums">
              {lastWicket.teamScoreAtFall} ({lastWicket.over})
            </span>
          </section>
        ) : (
          <section
            aria-label="Last Wicket"
            className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm"
          >
            <span className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Last Wicket
            </span>
            <span className="text-sm text-slate-400">No wickets fallen yet</span>
          </section>
        )}
      </div>

      <ManhattanChart overByOver={overByOver} />

      {/* Ball-by-ball timeline */}
      <section
        aria-label="Ball-by-ball feed"
        className="rounded-2xl border border-slate-200/80 bg-white shadow-sm"
      >
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="text-base font-bold text-slate-900">Ball-by-Ball Commentary</h2>
        </div>
        {recentBalls.length === 0 ? (
          <p className="p-6 text-center text-base text-slate-500">
            No deliveries yet in this innings. Live balls will appear every 2.5 seconds.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentBalls.map((ball) => {
              const badge = getBallBadge(ball);
              return (
                <li
                  key={ball.seq}
                  className="flex items-start gap-3.5 px-4 py-3.5 animate-ball-enter"
                >
                  <div className="flex shrink-0 flex-col items-center gap-1">
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold tabular-nums ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-sm font-medium text-slate-500 tabular-nums">
                      {ball.over}.{ball.ballInOver}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-sm text-slate-500">
                      <span className="font-semibold text-slate-800">
                        {ball.bowler} to {ball.batter}
                      </span>
                      <span className="tabular-nums">#{ball.seq}</span>
                    </div>
                    <p className="mt-1 text-base text-slate-700">
                      {ball.commentary || 'Generating commentary...'}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
