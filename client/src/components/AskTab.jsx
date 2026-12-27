import React, { useState } from 'react';
import { apiFetch } from '../utils/api';

const SAMPLE_QUESTIONS = [
  'Who is the top scorer so far?',
  'Who is the best bowler?',
  'What is the fall of wickets?',
  'How many extras have been bowled?',
];

export default function AskTab({ matchId }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState(null);

  const SpeechRecognition =
    typeof window !== 'undefined' &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  async function submitQuestion(qText) {
    const q = (qText ?? question).trim();
    if (!q) return;

    setLoading(true);
    setError(null);

    try {
      const res = await apiFetch(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: { question: q },
      });
      setHistory((prev) => [{ question: q, answer: res.answer }, ...prev]);
      setQuestion('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleVoiceAsk() {
    if (!SpeechRecognition) {
      setError('Voice recognition is not supported in this browser.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    setError(null);

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setListening(false);
      if (transcript) {
        setQuestion(transcript);
        submitQuestion(transcript);
      }
    };

    recognition.onerror = () => {
      setListening(false);
      setError('Could not capture voice input. Please try typing your question.');
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognition.start();
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm animate-view-enter">
      <div>
        <h2 className="text-base font-bold text-slate-900">Ask the Match (Grounded AI)</h2>
        <p className="text-sm text-slate-500">
          Answers are strictly grounded in live PostgreSQL match stats—no hallucinated numbers.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SAMPLE_QUESTIONS.map((sq) => (
          <button
            key={sq}
            type="button"
            onClick={() => submitQuestion(sq)}
            disabled={loading}
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            {sq}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion();
        }}
        autoComplete="off"
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about top scorer, best bowler, wickets..."
          aria-label="Ask a question about the match"
          className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
        />
        <button
          type="button"
          onClick={handleVoiceAsk}
          disabled={listening || loading}
          title="Voice Ask"
          aria-label="Ask with voice"
          className={`rounded-xl border px-3 py-2 text-sm font-medium ${
            listening
              ? 'border-rose-400 bg-rose-50 text-rose-700'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {listening ? '🎙️' : '🎙️'}
        </button>
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-pitch-700 px-4 py-2 text-sm font-semibold text-white hover:bg-pitch-800 disabled:opacity-60"
        >
          {loading ? '...' : 'Ask'}
        </button>
      </form>

      {error && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      {history.length > 0 && (
        <div className="space-y-3">
          {history.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 animate-ball-enter"
            >
              <p className="text-sm font-semibold text-slate-500">Q: {item.question}</p>
              <p className="mt-1 text-base text-slate-900">{item.answer}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
