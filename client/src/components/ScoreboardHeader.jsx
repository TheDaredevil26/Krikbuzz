import React from 'react';

export default function ScoreboardHeader({
  match,
  scoreboard,
  status,
  user,
  wicketNotifications,
  onToggleNotifications,
  onOpenAuth,
  onLogout,
  onSimulate,
  simulating,
}) {
  const statusStyles = {
    Live: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    Syncing: 'bg-amber-100 text-amber-800 border-amber-300',
    'Reconnecting...': 'bg-rose-100 text-rose-800 border-rose-300',
  };

  const dotStyles = {
    Live: 'bg-emerald-600 animate-pulse',
    Syncing: 'bg-amber-500 animate-pulse',
    'Reconnecting...': 'bg-rose-600',
  };

  const currentTeam =
    (match?.currentInnings || 1) === 1 ? match?.teamA || 'IND' : match?.teamB || 'AUS';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-3xl px-3 py-3 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-pitch-700 text-xs font-bold text-white">
              KL
            </span>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                {match?.title || 'Krikbuzz Live — Demo Match'}
              </h1>
              <p className="text-xs text-slate-500">
                Cycle #{match?.cycle || 1} • Innings {match?.currentInnings || 1}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                statusStyles[status] || statusStyles.Syncing
              }`}
              role="status"
              aria-label={`Connection status: ${status}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${dotStyles[status] || dotStyles.Syncing}`}
              />
              {status}
            </span>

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

        <div
          className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-white"
          aria-live="polite"
        >
          <div className="flex items-baseline gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              {currentTeam}
            </span>
            <span className="text-2xl font-extrabold tabular-nums">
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
            {user?.role === 'ADMIN' && (
              <button
                type="button"
                onClick={onSimulate}
                disabled={simulating}
                className="rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
              >
                {simulating ? 'Simulating...' : '+ Simulate Ball'}
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
