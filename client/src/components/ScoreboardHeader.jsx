import React from 'react';
import LiveStatusBadge from './LiveStatusBadge';
import { getBallBadge } from '../utils/ballStyle';

export default function ScoreboardHeader({
  match,
  scoreboard,
  inn1Score,
  matchResult,
  recentBalls = [],
  status,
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
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                ← All Matches
              </button>
            )}
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-pitch-700 text-xs font-extrabold text-white">
              KL
            </span>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                {match?.title || 'Krikbuzz Live'}
              </h1>
              <p className="text-xs text-slate-500 tabular-nums">
                {isCompleted
                  ? matchResult || 'Final Result'
                  : `Innings ${currentInnings}${target ? ` • Target ${target}` : ''}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Only show connection warning pill when disconnected/syncing on live matches */}
            {!isCompleted && status !== 'Live' && <LiveStatusBadge status={status} />}

            {!isCompleted && (
              <button
                type="button"
                onClick={onToggleNotifications}
                aria-pressed={wicketNotifications}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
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
                <span className="hidden rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 sm:inline">
                  {user.name} ({user.role})
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-lg bg-pitch-700 px-3 py-1 text-xs font-semibold text-white hover:bg-pitch-800"
              >
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Hero Broadcast Scoreboard Banner */}
        <div
          className="mt-2.5 flex flex-col gap-2.5 rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-sm lg:flex-row lg:items-center lg:justify-between"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3 lg:justify-start">
            <div className="flex items-baseline gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                {currentTeam}
              </span>
              <span className="text-2xl font-extrabold tabular-nums sm:text-3xl">
                {scoreboard.runs}/{scoreboard.wickets}
              </span>
              <span className="text-sm font-medium text-slate-300 tabular-nums">
                ({scoreboard.overs} ov)
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-300">
              <span>
                CRR: <strong className="text-white tabular-nums">{scoreboard.runRate}</strong>
              </span>
              <span>
                Extras: <strong className="text-white tabular-nums">{scoreboard.extrasTotal}</strong>
              </span>
              {target && !isCompleted && (
                <span>
                  Target: <strong className="text-emerald-300 tabular-nums">{target}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Two Active Batters (Striker* + Non-Striker), Current Bowler & Recent 6 Balls */}
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-2 text-xs text-slate-300 lg:border-t-0 lg:pt-0">
            {(striker || nonStriker) && (
              <div className="flex flex-wrap items-center gap-3 lg:border-l lg:border-slate-700 lg:pl-4">
                {striker && (
                  <span className="tabular-nums">
                    <strong className="text-emerald-400">{striker.name}*</strong>{' '}
                    <span className="font-semibold text-white">{striker.runs}</span>({striker.balls})
                  </span>
                )}
                {nonStriker && (
                  <span className="tabular-nums">
                    <span className="font-medium text-slate-200">{nonStriker.name}</span>{' '}
                    <span className="font-semibold text-white">{nonStriker.runs}</span>({nonStriker.balls})
                  </span>
                )}
              </div>
            )}

            {currentBowler && (
              <div className="border-l border-slate-700 pl-3 tabular-nums">
                <strong className="text-white">{currentBowler.name}</strong> {currentBowler.overs}-
                {currentBowler.runsConceded}-{currentBowler.wickets}
              </div>
            )}

            {recentBalls.length > 0 && (
              <div className="hidden items-center gap-1.5 border-l border-slate-700 pl-3 xl:flex">
                {recentBalls.slice(-6).map((b) => {
                  const badge = getBallBadge(b);
                  return (
                    <span
                      key={b.seq}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {user?.role === 'ADMIN' && !isCompleted && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onSimulate}
                disabled={simulating}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
              >
                {simulating ? 'Simulating...' : '+ Simulate Ball'}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
