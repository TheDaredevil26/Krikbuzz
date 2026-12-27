import React, { useMemo, useState } from 'react';
import { useMatchSocket } from './hooks/useMatchSocket';
import { computeScoreboard } from './utils/scoreboard';
import { apiFetch } from './utils/api';
import ScoreboardHeader from './components/ScoreboardHeader';
import LiveFeedTab from './components/LiveFeedTab';
import PredictTab from './components/PredictTab';
import ChatTab from './components/ChatTab';
import AskTab from './components/AskTab';
import AuthModal from './components/AuthModal';

const TABS = [
  { id: 'live', label: 'Live Feed' },
  { id: 'predict', label: 'Predict & Leaderboard' },
  { id: 'chat', label: 'Chat' },
  { id: 'ask', label: 'Ask the Match' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('live');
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
  } = useMatchSocket('demo', { wicketNotifications });

  // Filter balls for active cycle + innings for the live scoreboard
  const currentCycleBalls = useMemo(() => {
    const cycle = match?.cycle || 1;
    const innings = match?.currentInnings || 1;
    return balls.filter((b) => (b.cycle || 1) === cycle && (b.innings || 1) === innings);
  }, [balls, match]);

  const scoreboard = useMemo(() => computeScoreboard(currentCycleBalls), [currentCycleBalls]);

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
    if (!token) return;
    setSimulating(true);
    try {
      await apiFetch('/api/matches/demo/simulate', { method: 'POST', token });
    } catch {
      // handled silently or via status
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      <ScoreboardHeader
        match={match}
        scoreboard={scoreboard}
        status={status}
        user={user}
        wicketNotifications={wicketNotifications}
        onToggleNotifications={handleToggleNotifications}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        onSimulate={handleSimulate}
        simulating={simulating}
      />

      <main className="mx-auto max-w-3xl px-3 pt-3 sm:px-4">
        {wicketAlert && (
          <div
            role="alert"
            className="mb-3 rounded-xl border border-rose-300 bg-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow"
          >
            🚨 {wicketAlert}
          </div>
        )}

        {error && (
          <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
            {error}
          </div>
        )}

        {/* Mobile-first tab bar */}
        <nav
          aria-label="Match sections"
          role="tablist"
          className="mb-4 grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-white p-1"
        >
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-2 py-2 text-xs font-semibold transition sm:text-sm ${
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

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading live match centre...
          </div>
        ) : (
          <div role="tabpanel">
            {activeTab === 'live' && (
              <LiveFeedTab
                balls={currentCycleBalls}
                scoreboard={scoreboard}
                inningsSummary={inningsSummary}
              />
            )}
            {activeTab === 'predict' && (
              <PredictTab
                match={match}
                user={user}
                token={token}
                leaderboardVersion={leaderboardVersion}
                onOpenAuth={() => setAuthOpen(true)}
              />
            )}
            {activeTab === 'chat' && (
              <ChatTab
                messages={chatMessages}
                user={user}
                token={token}
                onOpenAuth={() => setAuthOpen(true)}
              />
            )}
            {activeTab === 'ask' && <AskTab />}
          </div>
        )}
      </main>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </div>
  );
}
