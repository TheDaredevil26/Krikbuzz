const PROFANITY_PATTERNS = [
  /\b(fuck|shit|bitch|asshole|bastard|dick|cunt|slut|whore|idiot|moron|stupid|dumbass|kill\s*yourself|kys)\b/i,
  /\b(f+u+c+k+|s+h+i+t+|b+i+t+c+h+)\b/i,
];

const COMMENTARY_COOLDOWN_MS = 8000;
let lastCommentaryLlmCallAt = 0;

function getLlmConfig() {
  if (process.env.GEMINI_API_KEY) {
    return {
      provider: 'gemini',
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    };
  }
  if (process.env.GROQ_API_KEY) {
    return { provider: 'groq', apiKey: process.env.GROQ_API_KEY };
  }
  return null;
}

async function callLlm(prompt, { maxTokens = 160, temperature = 0.2 } = {}) {
  const cfg = getLlmConfig();
  if (!cfg) return null;

  try {
    if (cfg.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        cfg.model
      )}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            maxOutputTokens: maxTokens,
            temperature,
          },
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return text ? text.trim() : null;
    }

    if (cfg.provider === 'groq') {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [{ role: 'user', content: prompt }],
          max_tokens: maxTokens,
          temperature,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      return text ? text.trim() : null;
    }
  } catch {
    return null;
  }

  return null;
}

function deterministicBallCommentary(ball) {
  const overLabel = `${ball.over}.${ball.ballInOver}`;
  if (ball.isWicket) {
    return `${overLabel} WICKET! ${ball.bowler} strikes, ${ball.batter} has to walk back!`;
  }
  if (ball.extraType === 'WD') {
    return `${overLabel} Wide down the leg side by ${ball.bowler}, ${ball.extras} extra run.`;
  }
  if (ball.extraType === 'NB') {
    return `${overLabel} No-ball! ${ball.bowler} oversteps, ${ball.runs + ball.extras} runs added.`;
  }
  if (ball.runs === 6) {
    return `${overLabel} MAXIMUM! ${ball.batter} launches ${ball.bowler} high over the ropes for SIX!`;
  }
  if (ball.runs === 4) {
    return `${overLabel} FOUR! Crisp timing from ${ball.batter}, racing away to the boundary.`;
  }
  if (ball.runs === 0) {
    return `${overLabel} Dot ball, tight line from ${ball.bowler} to ${ball.batter}.`;
  }
  return `${overLabel} ${ball.batter} works it away for ${ball.runs} run${ball.runs > 1 ? 's' : ''}.`;
}

/**
 * Generate a 1-line commentary string for a ball (LLM if configured and outside 8s cooldown, deterministic fallback otherwise).
 */
async function generateBallCommentary(ball) {
  const cfg = getLlmConfig();
  const now = Date.now();
  if (cfg && now - lastCommentaryLlmCallAt >= COMMENTARY_COOLDOWN_MS) {
    lastCommentaryLlmCallAt = now;
    const prompt = `Write one punchy, 1-sentence cricket commentary line (max 20 words) for this delivery JSON. Do not invent player names or scores.\n${JSON.stringify(
      {
        over: `${ball.over}.${ball.ballInOver}`,
        batter: ball.batter,
        bowler: ball.bowler,
        runs: ball.runs,
        extras: ball.extras,
        extraType: ball.extraType,
        isWicket: ball.isWicket,
      }
    )}`;
    const llmText = await callLlm(prompt, { maxTokens: 60, temperature: 0.4 });
    if (llmText) return llmText.replace(/\s+/g, ' ').trim();
  }
  return deterministicBallCommentary(ball);
}

/**
 * Fast profanity/abuse filter + optional LLM moderation check.
 * @returns {Promise<{ allowed: boolean, reason?: string }>}
 */
async function moderateChatMessage(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { allowed: false, reason: 'Message cannot be empty' };
  }

  for (const pattern of PROFANITY_PATTERNS) {
    if (pattern.test(text)) {
      return { allowed: false, reason: 'Message blocked due to abusive or toxic language' };
    }
  }

  const cfg = getLlmConfig();
  if (cfg) {
    const prompt = `Classify whether the following live cricket fan chat message contains hate speech, severe profanity, harassment, or abuse. Reply ONLY with JSON: {"allowed": true} or {"allowed": false, "reason": "short reason"}.\nMessage: ${JSON.stringify(
      text
    )}`;
    const raw = await callLlm(prompt, { maxTokens: 50, temperature: 0 });
    if (raw) {
      try {
        const cleaned = raw.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleaned);
        if (typeof parsed.allowed === 'boolean') {
          return parsed;
        }
      } catch {
        // Fall through to allowed if LLM output isn't valid JSON
      }
    }
  }

  return { allowed: true };
}

function deterministicAskAnswer(question, factSnapshot) {
  const q = String(question || '').toLowerCase();
  const sb = factSnapshot?.scoreboard;

  if (!factSnapshot || factSnapshot.totalDeliveries === 0 || !sb) {
    return "I don't have enough match data yet to answer that—no deliveries have been recorded yet.";
  }

  if (
    q.includes('who won') ||
    q.includes('winner') ||
    q.includes('result') ||
    q.includes('by how much') ||
    q.includes('margin')
  ) {
    if (factSnapshot.result) {
      const i1 = factSnapshot.innings1;
      const i2 = factSnapshot.innings2;
      const scoreSummary =
        i1 && i2
          ? ` (${factSnapshot.match?.teamA} ${i1.runs}/${i1.wickets} in ${i1.overs} ov, ${factSnapshot.match?.teamB} ${i2.runs}/${i2.wickets} in ${i2.overs} ov)`
          : '';
      return `${factSnapshot.result}${scoreSummary}.`;
    }
    return `The match is currently live (Innings ${factSnapshot.currentInnings}: ${sb.runs}/${sb.wickets} in ${sb.overs} overs)${
      factSnapshot.target ? `, chasing a target of ${factSnapshot.target}` : ''
    }.`;
  }

  if (q.includes('top scorer') || q.includes('most runs') || q.includes('leading run') || q.includes('highest score')) {
    const top = factSnapshot.topScorer;
    if (!top) return 'No batting stats are recorded yet.';
    return `The top scorer is ${top.name}${top.team ? ` (${top.team})` : ''} with ${top.runs} runs off ${top.balls} balls (SR ${top.strikeRate}).`;
  }

  if (q.includes('best bowler') || q.includes('most wickets') || q.includes('top bowler') || q.includes('bowling')) {
    const best = factSnapshot.bestBowler;
    if (!best) return 'No bowling stats are recorded yet.';
    return `The best bowler is ${best.name} with ${best.wickets} wicket(s) for ${best.runsConceded} runs in ${best.overs} overs (Econ ${best.economy}).`;
  }

  if (q.includes('wicket') || q.includes('fall of') || q.includes('out')) {
    const fow1 = factSnapshot.innings1?.fallOfWickets || [];
    const fow2 = factSnapshot.innings2?.fallOfWickets || [];
    if (fow1.length === 0 && fow2.length === 0) {
      return `No wickets have fallen yet (${sb.runs}/${sb.wickets} in ${sb.overs} overs).`;
    }
    const parts = [];
    if (fow1.length > 0) {
      parts.push(
        `Innings 1: ${fow1.map((w) => `${w.score} (${w.batter}, ${w.over} ov)`).join('; ')}`
      );
    }
    if (fow2.length > 0) {
      parts.push(
        `Innings 2: ${fow2.map((w) => `${w.score} (${w.batter}, ${w.over} ov)`).join('; ')}`
      );
    }
    return `Fall of wickets — ${parts.join(' | ')}.`;
  }

  if (q.includes('extra') || q.includes('wide') || q.includes('no ball') || q.includes('no-ball')) {
    const ex = sb.extras || { total: 0, WD: 0, NB: 0, LB: 0, B: 0 };
    return `Extras in Innings ${factSnapshot.currentInnings}: ${ex.total} total (WD: ${ex.WD}, NB: ${ex.NB}, LB: ${ex.LB}, B: ${ex.B}).`;
  }

  if (q.includes('score') || q.includes('run rate') || q.includes('over') || q.includes('status') || q.includes('target')) {
    if (factSnapshot.result && factSnapshot.innings1 && factSnapshot.innings2) {
      return `${factSnapshot.match?.title}: ${factSnapshot.match?.teamA} ${factSnapshot.innings1.runs}/${factSnapshot.innings1.wickets} (${factSnapshot.innings1.overs} ov) vs ${factSnapshot.match?.teamB} ${factSnapshot.innings2.runs}/${factSnapshot.innings2.wickets} (${factSnapshot.innings2.overs} ov). Result: ${factSnapshot.result}.`;
    }
    return `${factSnapshot.match?.title || 'Match'} (Innings ${factSnapshot.currentInnings}): ${sb.runs}/${sb.wickets} in ${sb.overs} overs, run rate ${sb.runRate}${
      factSnapshot.target ? `, target ${factSnapshot.target}` : ''
    }.`;
  }

  // Out-of-scope / non-match questions
  return `I can only answer questions about the recorded match data (${factSnapshot.result || `current score ${sb.runs}/${sb.wickets} in ${sb.overs} overs`}, top scorer, best bowler, fall of wickets, and extras). That question cannot be answered from the stored match facts.`;
}

/**
 * Grounded Q&A strictly using `factSnapshot`. Never invents numbers or stats.
 */
async function askTheMatch(question, factSnapshot) {
  if (typeof question !== 'string' || !question.trim()) {
    return 'Please provide a question about the match.';
  }

  const cfg = getLlmConfig();
  if (cfg) {
    const prompt = `You are a strictly grounded cricket match analyst. Answer the user's question using ONLY the JSON fact snapshot below.
Rules:
1. NEVER invent, estimate, or extrapolate any number, player, or event not explicitly in the JSON.
2. If the question cannot be answered from the JSON snapshot (for example, weather, future predictions, external trivia, or missing stats), politely refuse and state what data is available.
3. Keep the answer concise (1-3 sentences).

Fact Snapshot:
${JSON.stringify(factSnapshot)}

Question: ${question.trim()}`;

    const llmAnswer = await callLlm(prompt, { maxTokens: 180, temperature: 0.1 });
    if (llmAnswer) return llmAnswer;
  }

  return deterministicAskAnswer(question, factSnapshot);
}

/**
 * Generate a 3-highlight AI innings summary (G2).
 */
async function generateInningsSummary(factSnapshot, inningsNumber) {
  const sb =
    inningsNumber === 1 ? factSnapshot.innings1 : factSnapshot.innings2 || factSnapshot.scoreboard;
  if (!sb) {
    return [
      `Innings ${inningsNumber} concluded.`,
      'No deliveries were recorded.',
      'Ready for the next phase of play.',
    ];
  }

  const cfg = getLlmConfig();
  if (cfg) {
    const prompt = `Summarize innings ${inningsNumber} in exactly 3 concise bullet highlights (as a JSON array of 3 strings) using ONLY this data:\n${JSON.stringify(
      {
        score: `${sb.runs}/${sb.wickets} (${sb.overs} ov, RR ${sb.runRate})`,
        topBatter: sb.batterTable?.[0] || null,
        topBowler: sb.bowlerTable?.[0] || null,
        extras: sb.extras,
      }
    )}`;
    const raw = await callLlm(prompt, { maxTokens: 160, temperature: 0.3 });
    if (raw) {
      try {
        const cleaned = raw.replace(/```json|```/g, '').trim();
        const arr = JSON.parse(cleaned);
        if (Array.isArray(arr) && arr.length > 0) {
          return arr.slice(0, 3).map(String);
        }
      } catch {
        // Fallback below
      }
    }
  }

  const topBatter = [...(sb.batterTable || [])].sort((a, b) => b.runs - a.runs)[0];
  const topBowler = [...(sb.bowlerTable || [])].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
  )[0];

  return [
    `Innings ${inningsNumber} finished at ${sb.runs}/${sb.wickets} in ${sb.overs} overs (RR ${sb.runRate}).`,
    topBatter
      ? `Top batter: ${topBatter.name} scored ${topBatter.runs} (${topBatter.balls}b, ${topBatter.fours}x4, ${topBatter.sixes}x6).`
      : `Total extras conceded: ${sb.extras?.total || 0}.`,
    topBowler
      ? `Pick of the bowlers: ${topBowler.name} took ${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs.`
      : `Wickets fallen: ${sb.wickets}.`,
  ];
}

module.exports = {
  generateBallCommentary,
  moderateChatMessage,
  askTheMatch,
  generateInningsSummary,
};
