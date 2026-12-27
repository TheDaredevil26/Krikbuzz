import React, { useState } from 'react';
import { apiFetch } from '../utils/api';

export default function ChatTab({ matchId, messages, user, token, onOpenAuth }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  async function handleSend(e) {
    e.preventDefault();
    if (!token) {
      onOpenAuth();
      return;
    }
    if (!text.trim()) return;

    setSending(true);
    setError(null);

    try {
      await apiFetch(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        token,
        body: { text: text.trim() },
      });
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-sm animate-view-enter">
      <div className="border-b border-slate-100 px-4 py-3">
        <h2 className="text-base font-bold text-slate-900">Live Fan Chat</h2>
        <p className="text-sm text-slate-500">
          AI-moderated • Rate limit: 5 messages / 10 seconds
        </p>
      </div>

      <div className="max-h-96 min-h-[14rem] space-y-2.5 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <p className="text-center text-base text-slate-500">
            No messages yet. Say hello to fellow fans!
          </p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded-xl bg-slate-50 px-3.5 py-2.5 animate-ball-enter"
            >
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-slate-800">{m.userName}</span>
                <span className="text-slate-400 tabular-nums">
                  {m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ''}
                </span>
              </div>
              <p className="mt-1 text-base text-slate-700">{m.text}</p>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSend} autoComplete="off" className="border-t border-slate-100 p-3">
        {error && (
          <p className="mb-2 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? 'Cheer for your team...' : 'Sign in to join fan chat'}
            aria-label="Fan chat message"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={sending}
            className="rounded-xl bg-pitch-700 px-4 py-2 text-sm font-semibold text-white hover:bg-pitch-800 disabled:opacity-60"
          >
            {user ? (sending ? '...' : 'Send') : 'Sign in'}
          </button>
        </div>
      </form>
    </section>
  );
}
