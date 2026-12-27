import { useEffect, useRef, useState, useCallback } from 'react';
import { apiFetch } from '../utils/api';

const CACHE_KEY_PREFIX = 'krikbuzz_scorecard_';

function loadCachedState(matchId) {
  if (!matchId) return null;
  try {
    const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}${matchId}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveCachedState(matchId, data) {
  if (!matchId) return;
  try {
    localStorage.setItem(`${CACHE_KEY_PREFIX}${matchId}`, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function useMatchSocket(matchId, { wicketNotifications = false } = {}) {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [inningsSummary, setInningsSummary] = useState(null);
  const [leaderboardVersion, setLeaderboardVersion] = useState(0);
  const [status, setStatus] = useState('Syncing');
  const [loading, setLoading] = useState(Boolean(matchId));
  const [error, setError] = useState(null);
  const [wicketAlert, setWicketAlert] = useState(null);
  const [eventPulse, setEventPulse] = useState(null); // { label: 'FOUR!'|'SIX!'|'WICKET!', tone: 'emerald'|'indigo'|'crimson' }
  const [syncLatencyMs, setSyncLatencyMs] = useState(null);
  const [wsEpoch, setWsEpoch] = useState(0);

  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef(new Set());
  const wicketNotifRef = useRef(wicketNotifications);
  wicketNotifRef.current = wicketNotifications;

  // Reset state when switching matches
  useEffect(() => {
    if (!matchId) {
      setMatch(null);
      setBalls([]);
      setChatMessages([]);
      setInningsSummary(null);
      setLoading(false);
      setError(null);
      lastSeqRef.current = 0;
      seenSeqsRef.current = new Set();
      return;
    }

    const cached = loadCachedState(matchId);
    setMatch(cached?.match || null);
    setBalls(cached?.balls || []);
    setChatMessages([]);
    setInningsSummary(null);
    setEventPulse(null);
    setSyncLatencyMs(null);
    setStatus('Syncing');
    setLoading(!cached);
    setError(null);
    lastSeqRef.current = cached?.balls?.length
      ? cached.balls[cached.balls.length - 1].seq
      : 0;
    seenSeqsRef.current = new Set((cached?.balls || []).map((b) => b.seq));
  }, [matchId]);

  const triggerWicketAlert = useCallback((ball) => {
    if (!ball?.isWicket) return;
    const text = `WICKET! ${ball.batter} out (${ball.bowler})`;
    setWicketAlert(text);
    setTimeout(() => setWicketAlert(null), 5000);

    if (
      wicketNotifRef.current &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification('Krikbuzz Live — WICKET!', { body: text });
      } catch {
        // ignore notification errors
      }
    }
  }, []);

  const mergeBall = useCallback(
    (incomingBall) => {
      if (!incomingBall || typeof incomingBall.seq !== 'number') return;
      if (seenSeqsRef.current.has(incomingBall.seq)) return;

      seenSeqsRef.current.add(incomingBall.seq);
      if (incomingBall.seq > lastSeqRef.current) {
        lastSeqRef.current = incomingBall.seq;
      }

      setBalls((prev) => [...prev, incomingBall].sort((a, b) => a.seq - b.seq));

      if (incomingBall.isWicket) {
        triggerWicketAlert(incomingBall);
      }
    },
    [triggerWicketAlert]
  );

  useEffect(() => {
    if (matchId && (match || balls.length > 0)) {
      saveCachedState(matchId, {
        match,
        balls: balls.slice(-120),
        updatedAt: new Date().toISOString(),
      });
    }
  }, [matchId, match, balls]);

  // Initial REST hydration
  useEffect(() => {
    if (!matchId) return undefined;
    let cancelled = false;
    async function hydrate() {
      try {
        const [matchesRes, ballsRes, chatRes] = await Promise.all([
          apiFetch('/api/matches'),
          apiFetch(`/api/matches/${matchId}/balls?since=${lastSeqRef.current}`),
          apiFetch(`/api/matches/${matchId}/chat`),
        ]);
        if (cancelled) return;

        const foundMatch = (matchesRes.matches || []).find((m) => m.id === matchId);
        if (foundMatch) setMatch(foundMatch);

        if (
          typeof foundMatch?.lastSeq === 'number' &&
          foundMatch.lastSeq < lastSeqRef.current
        ) {
          try {
            localStorage.removeItem(`${CACHE_KEY_PREFIX}${matchId}`);
          } catch {
            // ignore storage errors
          }
          lastSeqRef.current = 0;
          seenSeqsRef.current = new Set();
          setBalls([]);
          const freshBallsRes = await apiFetch(`/api/matches/${matchId}/balls?since=0`);
          if (cancelled) return;
          for (const b of freshBallsRes.balls || []) {
            mergeBall(b);
          }
          setWsEpoch((e) => e + 1);
        } else {
          for (const b of ballsRes.balls || []) {
            mergeBall(b);
          }
        }
        setChatMessages(chatRes.messages || []);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Offline — showing cached scorecard');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, [matchId, mergeBall]);

  // Native WebSocket connection with automatic reconnect & since=<lastSeq>
  useEffect(() => {
    if (!matchId) return undefined;
    let ws = null;
    let reconnectTimer = null;
    let unmounted = false;
    let attempt = 0;

    function connect() {
      if (unmounted) return;
      setStatus(attempt === 0 ? 'Syncing' : 'Reconnecting...');

      const wsBase = import.meta.env.VITE_WS_URL;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = wsBase
        ? `${wsBase}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`
        : `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(
            matchId
          )}&since=${lastSeqRef.current}`;

      ws = new WebSocket(url);

      ws.onopen = () => {
        if (unmounted) return;
        attempt = 0;
        setStatus('Live');
        setError(null);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ball') {
            const ballObj = msg.ball || msg;
            const isNew = !seenSeqsRef.current.has(ballObj.seq);
            mergeBall(ballObj);

            if (typeof msg.emittedAt === 'number') {
              const latency = Math.max(0, Date.now() - msg.emittedAt);
              setSyncLatencyMs(latency);
            }

            if (isNew) {
              let pulse = null;
              if (ballObj.isWicket) {
                pulse = { label: 'WICKET!', tone: 'crimson' };
              } else if (ballObj.runs === 6) {
                pulse = { label: 'SIX!', tone: 'indigo' };
              } else if (ballObj.runs === 4) {
                pulse = { label: 'FOUR!', tone: 'emerald' };
              }
              if (pulse) {
                setEventPulse(pulse);
                setTimeout(() => setEventPulse(null), 1500);
              }
            }

            setMatch((prev) =>
              prev
                ? {
                    ...prev,
                    cycle: ballObj.cycle ?? prev.cycle,
                    currentInnings: ballObj.innings ?? prev.currentInnings,
                    currentOver: ballObj.over ?? prev.currentOver,
                    lastSeq: Math.max(prev.lastSeq || 0, ballObj.seq || 0),
                  }
                : prev
            );
          } else if (msg.type === 'commentary') {
            setBalls((prev) =>
              prev.map((b) =>
                b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b
              )
            );
          } else if (msg.type === 'chat') {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev, msg];
            });
          } else if (msg.type === 'score_update') {
            setMatch((prev) =>
              prev
                ? {
                    ...prev,
                    cycle: msg.cycle ?? prev.cycle,
                    currentInnings: msg.innings ?? prev.currentInnings,
                    currentOver: msg.currentOver ?? prev.currentOver,
                  }
                : prev
            );
          } else if (msg.type === 'leaderboard_update') {
            setLeaderboardVersion((v) => v + 1);
          } else if (msg.type === 'innings_summary') {
            setInningsSummary({
              cycle: msg.cycle,
              innings: msg.innings,
              highlights: msg.highlights || [],
            });
          }
        } catch {
          // ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setStatus('Reconnecting...');
        attempt += 1;
        const delay = Math.min(1000 * Math.pow(1.5, Math.min(attempt, 6)), 8000);
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      };
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [matchId, mergeBall, wsEpoch]);

  return {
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
  };
}
