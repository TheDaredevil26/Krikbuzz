import React, { useEffect, useState } from 'react';
import { apiFetch } from '../utils/api';
import { getBallBadge } from '../utils/ballStyle';
import LiveStatusBadge from './LiveStatusBadge';
import {
  LEAD_STORY,
  CRICKET_ARTICLES,
  STATS_SPOTLIGHT,
  UPCOMING_FIXTURES,
} from '../data/editorial';

const TEAM_COLORS = {
  IND: 'bg-sky-600 text-white',
  AUS: 'bg-amber-400 text-slate-950',
  ENG: 'bg-blue-700 text-white',
  MI: 'bg-blue-600 text-white',
  CSK: 'bg-yellow-400 text-slate-950',
};

export default function LandingPage({
  onSelectMatch,
  user,
  onOpenAuth,
  onLogout,
}) {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeArticle, setActiveArticle] = useState(null);

  async function loadMatches() {
    try {
      const data = await apiFetch('/api/matches');
      setMatches(data.matches || []);
      setError(null);
    } catch (err) {
      setError(err.message || 'Unable to load live matches');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMatches();
    const timer = setInterval(loadMatches, 3000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 pb-12 animate-view-enter">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-pitch-700 text-xs font-extrabold text-white shadow-sm">
              KL
            </span>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                Krikbuzz Live
              </h1>
              <p className="text-xs text-slate-500">Live Scores, Scorecards &amp; Cricket Editorial</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="hidden rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 sm:inline">
                  {user.name} ({user.role})
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Sign out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-lg bg-pitch-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-pitch-800"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 pt-6 sm:px-6">
        {/* Match Centre Strip / Grid */}
        <section aria-label="Match Centre">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                Match Centre
              </h2>
              <p className="text-xs text-slate-500 sm:text-sm">
                Tap any match for live ball-by-ball commentary, full scorecard, predictions &amp; AI Q&amp;A.
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
              <span>{error}</span>
              <button
                type="button"
                onClick={loadMatches}
                className="rounded-lg bg-white px-3 py-1 font-semibold text-rose-700 shadow-sm hover:bg-rose-100"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-52 animate-pulse rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
                >
                  <div className="h-4 w-24 rounded bg-slate-200" />
                  <div className="mt-4 h-6 w-3/4 rounded bg-slate-200" />
                  <div className="mt-6 h-8 w-1/2 rounded bg-slate-200" />
                </div>
              ))}
            </div>
          ) : matches.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
              <p className="text-sm font-medium text-slate-600">
                No matches available right now.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {matches.map((match) => {
                const isCompleted = match.status === 'COMPLETED';
                const summary = match.summary || {
                  runs: 0,
                  wickets: 0,
                  overs: '0.0',
                  legalBalls: 0,
                  runRate: 0,
                  recentBalls: [],
                };
                const inn1 = summary.innings1;
                const inn2 = summary.innings2;
                const oversLimit = match.oversPerInnings || 3;
                const progressPct = isCompleted
                  ? 100
                  : Math.min(100, Math.round(((summary.legalBalls || 0) / (oversLimit * 6)) * 100));

                return (
                  <button
                    key={match.id}
                    type="button"
                    onClick={() => onSelectMatch(match.id)}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-pitch-600/50 hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          {isCompleted ? `${oversLimit}-Over Match` : `Innings ${match.currentInnings || 1}`}
                        </span>
                        <LiveStatusBadge status={match.status || 'LIVE'} compact />
                      </div>

                      <h3 className="mt-2 text-base font-bold text-slate-900 group-hover:text-pitch-700">
                        {match.title}
                      </h3>

                      {/* Both teams & scores */}
                      <div className="mt-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-extrabold ${
                                TEAM_COLORS[match.teamA] || 'bg-slate-800 text-white'
                              }`}
                            >
                              {match.teamA}
                            </span>
                            <span className="text-base font-semibold text-slate-800 sm:text-lg">
                              {match.teamA}
                            </span>
                          </div>
                          <span className="text-2xl font-bold text-slate-900 tabular-nums">
                            {inn1 ? `${inn1.runs}/${inn1.wickets}` : `${summary.runs}/${summary.wickets}`}{' '}
                            <span className="text-sm font-medium text-slate-500">
                              ({inn1 ? inn1.overs : summary.overs} ov)
                            </span>
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-extrabold ${
                                TEAM_COLORS[match.teamB] || 'bg-slate-700 text-white'
                              }`}
                            >
                              {match.teamB}
                            </span>
                            <span className="text-base font-semibold text-slate-800 sm:text-lg">
                              {match.teamB}
                            </span>
                          </div>
                          <span className="text-2xl font-bold text-slate-900 tabular-nums">
                            {inn2 ? (
                              <>
                                {inn2.runs}/{inn2.wickets}{' '}
                                <span className="text-sm font-medium text-slate-500">
                                  ({inn2.overs} ov)
                                </span>
                              </>
                            ) : (
                              <span className="text-sm font-medium text-slate-400">Yet to bat</span>
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Result or CRR + Progress */}
                      {isCompleted && summary.result ? (
                        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">
                          {summary.result}
                        </p>
                      ) : (
                        <>
                          <div className="mt-3 flex items-center justify-between text-sm text-slate-500 tabular-nums">
                            <span>
                              Overs: <strong className="text-slate-800">{summary.overs}</strong> /{' '}
                              {oversLimit}.0
                            </span>
                            <span>
                              CRR: <strong className="text-slate-800">{summary.runRate}</strong>
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-pitch-600 transition-all duration-300"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-1.5">
                        {(summary.recentBalls || []).length === 0 ? (
                          <span className="text-sm text-slate-400">
                            Starting first over...
                          </span>
                        ) : (
                          summary.recentBalls.map((b) => {
                            const badge = getBallBadge(b);
                            return (
                              <span
                                key={b.seq}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold tabular-nums ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                            );
                          })
                        )}
                      </div>
                      <span className="text-sm font-semibold text-pitch-700 group-hover:underline">
                        {isCompleted ? 'Scorecard →' : 'Watch Live →'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Portal Editorial + Sidebar Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Featured Cricket News & Editorial (Main Column) */}
          <section aria-label="Featured Cricket News" className="space-y-5 lg:col-span-8">
            <h2 className="text-lg font-bold text-slate-900">Featured Stories</h2>

            {/* Lead Story Card */}
            <button
              type="button"
              onClick={() => setActiveArticle(LEAD_STORY)}
              className="group block w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white text-left shadow-sm transition hover:border-pitch-600/40 hover:shadow-md"
            >
              <div className="grid md:grid-cols-5">
                <div className="relative flex min-h-[11rem] flex-col justify-between bg-gradient-to-br from-pitch-800 via-emerald-700 to-slate-900 p-5 text-white md:col-span-2">
                  <span className="inline-block w-fit rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider backdrop-blur-sm">
                    {LEAD_STORY.category}
                  </span>
                  <svg
                    viewBox="0 0 120 60"
                    className="mt-4 h-16 w-full text-emerald-300/35"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle cx="90" cy="30" r="22" stroke="currentColor" strokeWidth="2" />
                    <path d="M12 48 L60 18 L108 42" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="flex flex-col justify-between p-5 md:col-span-3">
                  <div>
                    <h3 className="text-lg font-extrabold leading-snug text-slate-900 group-hover:text-pitch-700">
                      {LEAD_STORY.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600">{LEAD_STORY.excerpt}</p>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      By <strong className="text-slate-700">{LEAD_STORY.author}</strong> •{' '}
                      {LEAD_STORY.readTime}
                    </span>
                    <span className="font-semibold text-pitch-700 group-hover:underline">
                      Read story →
                    </span>
                  </div>
                </div>
              </div>
            </button>

            {/* 4 Cricket Articles Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {CRICKET_ARTICLES.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setActiveArticle(art)}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:border-pitch-600/40 hover:shadow-md"
                >
                  <div>
                    <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      {art.category}
                    </span>
                    <h3 className="mt-2.5 text-sm font-bold leading-snug text-slate-900 group-hover:text-pitch-700 sm:text-base">
                      {art.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-600 sm:text-sm">{art.excerpt}</p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                    <span>
                      {art.author} • {art.readTime}
                    </span>
                    <span className="font-semibold text-pitch-700 group-hover:underline">
                      Read →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Right Sidebar: Quick Stats Spotlight + Upcoming Fixtures */}
          <aside className="space-y-5 lg:col-span-4">
            <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Quick Stats Spotlight
                </h2>
              </div>
              <ul className="divide-y divide-slate-100">
                {STATS_SPOTLIGHT.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-center justify-between px-4 py-3 text-xs sm:text-sm"
                  >
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                        {item.label}
                      </p>
                      <p className="font-semibold text-slate-900">{item.player}</p>
                    </div>
                    <span className="rounded-lg bg-pitch-50 px-2.5 py-1 text-xs font-bold text-pitch-800 tabular-nums">
                      {item.stat}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Upcoming Fixtures
                </h2>
              </div>
              <ul className="divide-y divide-slate-100">
                {UPCOMING_FIXTURES.map((fix) => (
                  <li key={fix.id} className="px-4 py-3">
                    <p className="text-sm font-bold text-slate-900">{fix.match}</p>
                    <p className="mt-0.5 text-xs font-medium text-pitch-700">{fix.date}</p>
                    <p className="text-xs text-slate-500">{fix.venue}</p>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      </main>

      {/* Article Reader Modal */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs animate-view-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="article-modal-title"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <span className="rounded-full bg-pitch-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-pitch-800">
                {activeArticle.category}
              </span>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Close article"
                className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <h2
              id="article-modal-title"
              className="mt-3 text-xl font-extrabold leading-snug text-slate-900"
            >
              {activeArticle.title}
            </h2>
            <p className="mt-1.5 text-xs text-slate-500">
              By <strong className="text-slate-700">{activeArticle.author}</strong> •{' '}
              {activeArticle.readTime}
            </p>

            <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
              {activeArticle.paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>

            <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Close Article
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
