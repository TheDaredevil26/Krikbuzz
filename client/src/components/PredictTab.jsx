import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../utils/api';

const BUCKETS = [
  { value: '0-5', label: '0–5 runs' },
  { value: '6-10', label: '6–10 runs' },
  { value: '11+', label: '11+ runs' },
];

const OVERS_PER_INNINGS = 3;

export default function PredictTab({
  matchId,
  match,
  user,
  token,
  leaderboardVersion,
  onOpenAuth,
}) {
  const oversLimit = match?.oversPerInnings || OVERS_PER_INNINGS;
  const currentInnings = match?.currentInnings || 1;
  const currentOver = match?.currentOver ?? 0;

  const isCompleted = match?.status === 'COMPLETED';
  const isFinalOverOfMatch = currentInnings === 2 && currentOver + 1 >= oversLimit;
  const targetInnings = currentOver + 1 >= oversLimit ? 2 : currentInnings;
  const targetOver = currentOver + 1 >= oversLimit ? 0 : currentOver + 1;

  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loadingLb, setLoadingLb] = useState(true);

  const loadLeaderboard = useCallback(async () => {
    try {
      const data = await apiFetch(`/api/matches/${matchId}/leaderboard`);
      setLeaderboard(data.leaderboard || []);
    } catch {
      // ignore transient offline errors
    } finally {
      setLoadingLb(false);
    }
  }, [matchId]);

  useEffect(() => {
    setLoadingLb(true);
    setFeedback(null);
    setError(null);
    loadLeaderboard();
  }, [loadLeaderboard, leaderboardVersion]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!token) {
      onOpenAuth();
      return;
    }

    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      await apiFetch(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        token,
        body: {
          innings: targetInnings,
          over: targetOver,
          bucket: selectedBucket,
        },
      });
      setFeedback(
        `Locked in "${selectedBucket}" for Innings ${targetInnings}, Over ${targetOver + 1}!`
      );
      loadLeaderboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4 animate-view-enter">
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Predict Next Over (Innings {targetInnings}, Over {targetOver + 1})
          </h2>
          <p className="text-sm text-slate-500">
            Exact match: 10 pts • Adjacent bucket: 3 pts • Locks when over starts
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          {isCompleted ? (
            <p className="rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-medium text-slate-700">
              Match Completed — predictions are closed.
            </p>
          ) : isFinalOverOfMatch ? (
            <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800">
              Final over in progress — predictions reopen at the start of the next match.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Runs bucket">
                {BUCKETS.map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    role="radio"
                    aria-checked={selectedBucket === b.value}
                    onClick={() => setSelectedBucket(b.value)}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                      selectedBucket === b.value
                        ? 'border-pitch-700 bg-pitch-50 text-pitch-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              {error && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}
              {feedback && (
                <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  {feedback}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-pitch-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-pitch-800 disabled:opacity-60"
              >
                {user
                  ? submitting
                    ? 'Submitting...'
                    : `Submit Prediction (${selectedBucket})`
                  : 'Sign in to Predict'}
              </button>
            </>
          )}
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-900">Prediction Leaderboard</h2>
          <button
            type="button"
            onClick={loadLeaderboard}
            className="text-xs font-semibold text-pitch-700 hover:underline"
          >
            Refresh
          </button>
        </div>

        {loadingLb ? (
          <p className="p-4 text-sm text-slate-500">Loading leaderboard...</p>
        ) : leaderboard.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">
            No scored predictions yet. Predict an over to climb the board!
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {leaderboard.map((entry, idx) => (
              <li
                key={entry.userId}
                className="flex items-center justify-between px-4 py-2.5 text-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="font-medium text-slate-900">{entry.name}</span>
                </div>
                <span className="font-bold text-pitch-700 tabular-nums">{entry.points} pts</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
