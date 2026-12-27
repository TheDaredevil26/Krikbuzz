import React from 'react';
import LiveStatusBadge from './LiveStatusBadge';
import { getBallBadge } from '../utils/ballStyle';

function formatExtrasBreakdown(extras) {
  if (!extras || !extras.total) return '';
  const parts = [];
  if (extras.WD) parts.push(`WD ${extras.WD}`);
  if (extras.NB) parts.push(`NB ${extras.NB}`);
  if (extras.LB) parts.push(`LB ${extras.LB}`);
  if (extras.B) parts.push(`B ${extras.B}`);
  return parts.join(', ');
}

export default function ScoreboardHeader({
  match,
  scoreboard,
  inn1Score,
  matchResult,
  recentBalls = [],
  status,
  eventPulse,
  syncLatencyMs,
  user,
  wicketNotifications,
  onToggleNotifications,
  onOpenAuth,
  onLogout,
  onSimulate,
  simulating,
  onBack,
}) {
  const isCompleted = match?.status === 'COMPLETED';
  const currentInnings = match?.currentInnings || 1;
  const currentTeam = currentInnings === 1 ? match?.teamA || 'IND' : match?.teamB || 'AUS';
  const target = currentInnings === 2 && inn1Score ? inn1Score.runs + 1 : null;
  const extrasSub = formatExtrasBreakdown(scoreboard.extras);

  const striker = scoreboard.striker;
  const nonStriker = scoreboard.nonStriker;
  const currentBowler = scoreboard.currentBowler;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-3 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                ← All Matches
              </button>
            )}
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-pitch-700 text-xs font-extrabold text-white">
              KL
            </span>
            <div>
              <h1 className="text-base font-bold text-slate-900 sm:text-lg">
                {match?.title || 'Krikbuzz Live'}
              </h1>
              <p className="text-sm text-slate-500 tabular-nums">
                {isCompleted
                  ? matchResult || 'Final Result'
                  : `Innings ${currentInnings}${target ? ` • Target ${target}` : ''}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isCompleted && status !== 'Live' && <LiveStatusBadge status={status} />}

            {!isCompleted && (
              <button
                type="button"
                onClick={onToggleNotifications}
                aria-pressed={wicketNotifications}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                  wicketNotifications
                    ? 'border-pitch-700 bg-pitch-50 text-pitch-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
                title="Toggle Wicket Notifications"
              >
                {wicketNotifications ? '🔔 Wickets On' : '🔕 Wickets Off'}
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-1.5">
                <span className="hidden rounded-md bg-slate-100 px-2.5 py-1 text-sm font-medium text-slate-700 sm:inline">
                  {user.name} ({user.role})
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-lg bg-pitch-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-pitch-800"
              >
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Hero Broadcast Scoreboard Banner */}
        <div
          className="mt-3 flex flex-col gap-3 rounded-2xl bg-slate-900 px-4 py-3.5 text-white shadow-sm"
          aria-live="polite"
        >
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-sm font-bold uppercase tracking-wider text-emerald-400">
                {currentTeam}
              </span>
              <span className="text-4xl font-extrabold tabular-nums sm:text-5xl">
                {scoreboard.runs}/{scoreboard.wickets}
              </span>
              <span className="text-lg font-semibold text-slate-300 tabular-nums sm:text-xl">
                ({scoreboard.overs} ov)
              </span>
              {eventPulse && (
                <span
                  className={`rounded-full px-3 py-0.5 text-sm font-extrabold tracking-wide shadow-sm animate-ball-enter ${
                    eventPulse.tone === 'crimson'
                      ? 'bg-red-600 text-white'
                      : eventPulse.tone === 'indigo'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-emerald-500 text-slate-950'
                  }`}
                >
                  {eventPulse.label}
                </span>
              )}
            </div>

            {/* Two Active Batters & Current Bowler */}
            <div className="flex flex-wrap items-center gap-4 text-sm text-slate-300 sm:text-base">
              {(striker || nonStriker) && (
                <div className="flex flex-wrap items-center gap-4">
                  {striker && (
                    <span className="tabular-nums">
                      <strong className="text-emerald-400">{striker.name}*</strong>{' '}
                      <span className="font-bold text-white">{striker.runs}</span>({striker.balls})
                    </span>
                  )}
                  {nonStriker && (
                    <span className="tabular-nums">
                      <span className="font-medium text-slate-200">{nonStriker.name}</span>{' '}
                      <span className="font-bold text-white">{nonStriker.runs}</span>({nonStriker.balls})
                    </span>
                  )}
                </div>
              )}

              {currentBowler && (
                <div className="border-l border-slate-700 pl-4 tabular-nums">
                  <strong className="text-white">{currentBowler.name}</strong> {currentBowler.overs}-
                  {currentBowler.runsConceded}-{currentBowler.wickets}
                </div>
              )}
            </div>
          </div>

          {/* CRR, RRR & Extras Metrics Strip + Recent Balls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-2.5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-semibold tabular-nums sm:text-base">
              <span>
                <span className="text-slate-400">CRR</span>{' '}
                <span className="text-white">{scoreboard.crr ?? scoreboard.runRate}</span>
              </span>

              {scoreboard.rrr !== null && scoreboard.rrr !== undefined && (
                <span>
                  <span className="text-emerald-400">RRR</span>{' '}
                  <span className="text-emerald-300">{scoreboard.rrr}</span>
                  <span className="ml-2 text-sm font-medium text-slate-300">
                    (Need {scoreboard.runsNeeded} off {scoreboard.ballsRemaining} balls)
                  </span>
                </span>
              )}

              <span title={extrasSub || 'No extras'}>
                <span className="text-slate-400">Extras</span>{' '}
                <span className="text-white">{scoreboard.extrasTotal}</span>
                {extrasSub && (
                  <span className="ml-1.5 text-sm font-normal text-slate-400">
                    ({extrasSub})
                  </span>
                )}
              </span>

              {!isCompleted && status === 'Live' && syncLatencyMs !== null && (
                <span className="text-xs font-medium text-slate-400 tabular-nums">
                  Synced • {syncLatencyMs}ms
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {recentBalls.length > 0 && (
                <div className="hidden items-center gap-1.5 sm:flex">
                  {recentBalls.slice(-6).map((b) => {
                    const badge = getBallBadge(b);
                    return (
                      <span
                        key={b.seq}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold tabular-nums ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    );
                  })}
                </div>
              )}

              {user?.role === 'ADMIN' && !isCompleted && (
                <button
                  type="button"
                  onClick={onSimulate}
                  disabled={simulating}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {simulating ? 'Simulating...' : '+ Simulate Ball'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
