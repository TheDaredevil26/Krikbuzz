import React, { useState } from 'react';
import { apiFetch } from '../utils/api';

export default function ChatTab({ messages, user, token, onOpenAuth }) {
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
      await apiFetch('/api/matches/demo/chat', {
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
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-4 py-3">
        <h2 className="text-sm font-bold text-slate-900">Live Fan Chat</h2>
        <p className="text-xs text-slate-500">
          AI-moderated • Rate limit: 5 messages / 10 seconds
        </p>
      </div>

      <div className="max-h-80 min-h-[12rem] space-y-2.5 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <p className="text-center text-sm text-slate-500">
            No messages yet. Say hello to fellow fans!
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="rounded-lg bg-slate-50 px-3 py-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">{m.userName}</span>
                <span className="text-slate-400">
                  {m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ''}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-slate-700">{m.text}</p>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSend} className="border-t border-slate-100 p-3">
        {error && (
          <p className="mb-2 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700">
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
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={sending}
            className="rounded-lg bg-pitch-700 px-4 py-2 text-sm font-semibold text-white hover:bg-pitch-800 disabled:opacity-60"
          >
            {user ? (sending ? '...' : 'Send') : 'Sign in'}
          </button>
        </div>
      </form>
    </section>
  );
}
