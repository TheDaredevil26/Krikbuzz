import React, { useEffect, useMemo, useState } from 'react';
import { useMatchSocket } from './hooks/useMatchSocket';
import { computeScoreboard, computeMatchResult } from './utils/scoreboard';
import { getInningsRoster, getMatchOversLimit } from './utils/rosters';
import { apiFetch } from './utils/api';
import LandingPage from './components/LandingPage';
import ScoreboardHeader from './components/ScoreboardHeader';
import LiveFeedTab from './components/LiveFeedTab';
import ScorecardTab from './components/ScorecardTab';
import PredictTab from './components/PredictTab';
import ChatTab from './components/ChatTab';
import AskTab from './components/AskTab';
import AuthModal from './components/AuthModal';

const MOBILE_TABS = [
  { id: 'live', label: 'Live Feed' },
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'predict', label: 'Predict' },
  { id: 'chat', label: 'Chat' },
  { id: 'ask', label: 'Ask' },
];

const DESKTOP_MAIN_TABS = [
  { id: 'live', label: 'Live Feed' },
  { id: 'scorecard', label: 'Full Scorecard' },
];

const DESKTOP_SIDE_TABS = [
  { id: 'predict', label: 'Predict' },
  { id: 'chat', label: 'Fan Chat' },
  { id: 'ask', label: 'Ask AI' },
];

export default function App() {
  const [selectedMatchId, setSelectedMatchId] = useState(null);
  const [mobileTab, setMobileTab] = useState('live');
  const [desktopMainTab, setDesktopMainTab] = useState('live');
  const [desktopSideTab, setDesktopSideTab] = useState('predict');

  const [authOpen, setAuthOpen] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [wicketNotifications, setWicketNotifications] = useState(false);

  const [token, setToken] = useState(() => localStorage.getItem('krikbuzz_token') || '');
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem('krikbuzz_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const {
    match,
    balls,
    chatMessages,
    inningsSummary,
    leaderboardVersion,
    status,
    loading,
    error,
    wicketAlert,
    eventPulse,
    syncLatencyMs,
  } = useMatchSocket(selectedMatchId, { wicketNotifications });

  // Default COMPLETED matches to the Full Scorecard view
  useEffect(() => {
    if (match?.status === 'COMPLETED') {
      setMobileTab('scorecard');
      setDesktopMainTab('scorecard');
    }
  }, [match?.id, match?.status]);

  const activeCycle = match?.cycle || 1;
  const activeInnings = match?.currentInnings || 1;

  const inn1Balls = useMemo(
    () => balls.filter((b) => (b.cycle || 1) === activeCycle && (b.innings || 1) === 1),
    [balls, activeCycle]
  );
  const inn2Balls = useMemo(
    () => balls.filter((b) => (b.cycle || 1) === activeCycle && b.innings === 2),
    [balls, activeCycle]
  );

  const roster1 = useMemo(
    () => getInningsRoster(selectedMatchId || 'demo', 1),
    [selectedMatchId]
  );
  const roster2 = useMemo(
    () => getInningsRoster(selectedMatchId || 'demo', 2),
    [selectedMatchId]
  );

  const oversLimit = getMatchOversLimit(selectedMatchId || 'demo');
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

  const currentCycleBalls = activeInnings === 2 ? inn2Balls : inn1Balls;
  const scoreboard = activeInnings === 2 ? inn2Score : inn1Score;
  const matchResult = useMemo(
    () => computeMatchResult(match, inn1Score, inn2Score),
    [match, inn1Score, inn2Score]
  );

  function handleAuthSuccess(newToken, newUser) {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('krikbuzz_token', newToken);
    localStorage.setItem('krikbuzz_user', JSON.stringify(newUser));
  }

  function handleLogout() {
    setToken('');
    setUser(null);
    localStorage.removeItem('krikbuzz_token');
    localStorage.removeItem('krikbuzz_user');
  }

  async function handleToggleNotifications() {
    const next = !wicketNotifications;
    if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission().catch(() => {});
    }
    setWicketNotifications(next);
  }

  async function handleSimulate() {
    if (!token || !selectedMatchId) return;
    setSimulating(true);
    try {
      await apiFetch(`/api/matches/${selectedMatchId}/simulate`, { method: 'POST', token });
    } catch {
      // ignore transient error
    } finally {
      setSimulating(false);
    }
  }

  function handleSelectMatch(matchId) {
    setSelectedMatchId(matchId);
    setMobileTab('live');
    setDesktopMainTab('live');
  }

  return (
    <>
      {!selectedMatchId ? (
        <LandingPage
          onSelectMatch={handleSelectMatch}
          user={user}
          onOpenAuth={() => setAuthOpen(true)}
          onLogout={handleLogout}
        />
      ) : (
        <div className="min-h-screen bg-slate-50 pb-10 animate-view-enter">
          <ScoreboardHeader
            match={match}
            scoreboard={scoreboard}
            inn1Score={inn1Score}
            matchResult={matchResult}
            recentBalls={currentCycleBalls}
            status={status}
            eventPulse={eventPulse}
            syncLatencyMs={syncLatencyMs}
            user={user}
            wicketNotifications={wicketNotifications}
            onToggleNotifications={handleToggleNotifications}
            onOpenAuth={() => setAuthOpen(true)}
            onLogout={handleLogout}
            onSimulate={handleSimulate}
            simulating={simulating}
            onBack={() => setSelectedMatchId(null)}
          />

          <main className="mx-auto max-w-7xl px-3 pt-4 sm:px-6">
            {wicketAlert && (
              <div
                role="alert"
                className="mb-4 rounded-2xl border border-rose-300 bg-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm animate-ball-enter"
              >
                🚨 {wicketAlert}
              </div>
            )}

            {error && (
              <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
                {error}
              </div>
            )}

            {loading ? (
              <div className="grid gap-4 lg:grid-cols-12">
                <div className="h-72 animate-pulse rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-8" />
                <div className="h-72 animate-pulse rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-4" />
              </div>
            ) : (
              <>
                {/* Phone / Portrait Layout (< 1024px) */}
                <div className="lg:hidden">
                  <nav
                    aria-label="Match sections"
                    role="tablist"
                    className="mb-4 grid grid-cols-5 gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-sm"
                  >
                    {MOBILE_TABS.map((tab) => {
                      const selected = mobileTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() => setMobileTab(tab.id)}
                          className={`rounded-xl px-1.5 py-2 text-[11px] font-semibold transition sm:text-xs ${
                            selected
                              ? 'bg-pitch-700 text-white shadow-sm'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </nav>

                  <div role="tabpanel">
                    {mobileTab === 'live' && (
                      <LiveFeedTab
                        balls={currentCycleBalls}
                        scoreboard={scoreboard}
                        inningsSummary={inningsSummary}
                      />
                    )}
                    {mobileTab === 'scorecard' && (
                      <ScorecardTab match={match} balls={balls} />
                    )}
                    {mobileTab === 'predict' && (
                      <PredictTab
                        matchId={selectedMatchId}
                        match={match}
                        user={user}
                        token={token}
                        leaderboardVersion={leaderboardVersion}
                        onOpenAuth={() => setAuthOpen(true)}
                      />
                    )}
                    {mobileTab === 'chat' && (
                      <ChatTab
                        matchId={selectedMatchId}
                        messages={chatMessages}
                        user={user}
                        token={token}
                        onOpenAuth={() => setAuthOpen(true)}
                      />
                    )}
                    {mobileTab === 'ask' && <AskTab matchId={selectedMatchId} />}
                  </div>
                </div>

                {/* Laptop / Desktop Landscape Broadcast Dashboard (>= 1024px) */}
                <div className="hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
                  <div className="lg:col-span-8">
                    <nav
                      aria-label="Live match views"
                      role="tablist"
                      className="mb-4 inline-grid grid-cols-2 gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-sm"
                    >
                      {DESKTOP_MAIN_TABS.map((tab) => {
                        const selected = desktopMainTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => setDesktopMainTab(tab.id)}
                            className={`rounded-xl px-5 py-2 text-xs font-semibold transition ${
                              selected
                                ? 'bg-slate-900 text-white shadow-sm'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </nav>

                    {desktopMainTab === 'live' ? (
                      <LiveFeedTab
                        balls={currentCycleBalls}
                        scoreboard={scoreboard}
                        inningsSummary={inningsSummary}
                      />
                    ) : (
                      <ScorecardTab match={match} balls={balls} />
                    )}
                  </div>

                  <aside className="sticky top-36 lg:col-span-4">
                    <nav
                      aria-label="Interactive fan tools"
                      role="tablist"
                      className="mb-4 grid grid-cols-3 gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-sm"
                    >
                      {DESKTOP_SIDE_TABS.map((tab) => {
                        const selected = desktopSideTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => setDesktopSideTab(tab.id)}
                            className={`rounded-xl px-2 py-2 text-xs font-semibold transition ${
                              selected
                                ? 'bg-pitch-700 text-white shadow-sm'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </nav>

                    {desktopSideTab === 'predict' && (
                      <PredictTab
                        matchId={selectedMatchId}
                        match={match}
                        user={user}
                        token={token}
                        leaderboardVersion={leaderboardVersion}
                        onOpenAuth={() => setAuthOpen(true)}
                      />
                    )}
                    {desktopSideTab === 'chat' && (
                      <ChatTab
                        matchId={selectedMatchId}
                        messages={chatMessages}
                        user={user}
                        token={token}
                        onOpenAuth={() => setAuthOpen(true)}
                      />
                    )}
                    {desktopSideTab === 'ask' && <AskTab matchId={selectedMatchId} />}
                  </aside>
                </div>
              </>
            )}
          </main>
        </div>
      )}

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </>
  );
}
