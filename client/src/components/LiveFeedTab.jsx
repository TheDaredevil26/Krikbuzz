import React from 'react';

function ballBadge(ball) {
  if (ball.isWicket) return { label: 'W', cls: 'bg-rose-600 text-white' };
  if (ball.extraType === 'WD') return { label: 'WD', cls: 'bg-amber-500 text-white' };
  if (ball.extraType === 'NB') return { label: 'NB', cls: 'bg-amber-600 text-white' };
  if (ball.runs === 6) return { label: '6', cls: 'bg-purple-600 text-white' };
  if (ball.runs === 4) return { label: '4', cls: 'bg-emerald-600 text-white' };
  return { label: String(ball.runs), cls: 'bg-slate-200 text-slate-800' };
}

export default function LiveFeedTab({ balls, scoreboard, inningsSummary }) {
  const recentBalls = [...balls].reverse().slice(0, 30);

  return (
    <div className="space-y-4">
      {inningsSummary && inningsSummary.highlights?.length > 0 && (
        <section
          aria-label="Innings Summary"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5"
        >
          <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            Innings {inningsSummary.innings} AI Highlights (Cycle #{inningsSummary.cycle})
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-emerald-950">
            {inningsSummary.highlights.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Mini Batter & Bowler Tables */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-600">
            Batters
          </div>
          {scoreboard.batterTable.length === 0 ? (
            <p className="p-3 text-xs text-slate-500">Waiting for first delivery...</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="px-3 py-1.5 font-medium">Batter</th>
                  <th className="px-2 py-1.5 text-right font-medium">R</th>
                  <th className="px-2 py-1.5 text-right font-medium">B</th>
                  <th className="px-3 py-1.5 text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scoreboard.batterTable.map((b) => (
                  <tr key={b.name}>
                    <td className="px-3 py-1.5 font-medium text-slate-900">
                      {b.name} {b.out ? <span className="text-rose-600">(out)</span> : '*'}
                    </td>
                    <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{b.runs}</td>
                    <td className="px-2 py-1.5 text-right text-slate-600 tabular-nums">{b.balls}</td>
                    <td className="px-3 py-1.5 text-right text-slate-600 tabular-nums">
                      {b.strikeRate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-600">
            Bowlers
          </div>
          {scoreboard.bowlerTable.length === 0 ? (
            <p className="p-3 text-xs text-slate-500">Waiting for first delivery...</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="px-3 py-1.5 font-medium">Bowler</th>
                  <th className="px-2 py-1.5 text-right font-medium">O</th>
                  <th className="px-2 py-1.5 text-right font-medium">R</th>
                  <th className="px-3 py-1.5 text-right font-medium">W</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scoreboard.bowlerTable.map((bw) => (
                  <tr key={bw.name}>
                    <td className="px-3 py-1.5 font-medium text-slate-900">{bw.name}</td>
                    <td className="px-2 py-1.5 text-right text-slate-600 tabular-nums">
                      {bw.overs}
                    </td>
                    <td className="px-2 py-1.5 text-right text-slate-600 tabular-nums">
                      {bw.runsConceded}
                    </td>
                    <td className="px-3 py-1.5 text-right font-semibold tabular-nums">
                      {bw.wickets}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Ball-by-ball timeline */}
      <section aria-label="Ball-by-ball feed" className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-3.5 py-2.5">
          <h2 className="text-sm font-bold text-slate-900">Ball-by-Ball Commentary</h2>
        </div>
        {recentBalls.length === 0 ? (
          <p className="p-4 text-center text-sm text-slate-500">
            No deliveries yet in this cycle. Live balls will appear every 2.5 seconds.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentBalls.map((ball) => {
              const badge = ballBadge(ball);
              return (
                <li key={ball.seq} className="flex items-start gap-3 px-3.5 py-3">
                  <div className="flex shrink-0 flex-col items-center gap-1">
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                      {ball.over}.{ball.ballInOver}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">
                        {ball.bowler} to {ball.batter}
                      </span>
                      <span className="tabular-nums">#{ball.seq}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">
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
