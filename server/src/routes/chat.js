const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { moderateChatMessage } = require('../services/ai');

const WINDOW_MS = 10_000;
const MAX_MESSAGES_PER_WINDOW = 5;

function createChatRouter(prisma, wsHub) {
  const router = express.Router({ mergeParams: true });
  // Map<userId, number[]> of epoch ms timestamps
  const userTimestamps = new Map();

  function isRateLimited(userId, now = Date.now()) {
    const timestamps = userTimestamps.get(userId) || [];
    const recent = timestamps.filter((ts) => now - ts < WINDOW_MS);
    userTimestamps.set(userId, recent);
    return recent.length >= MAX_MESSAGES_PER_WINDOW;
  }

  function recordMessageTimestamp(userId, now = Date.now()) {
    const timestamps = userTimestamps.get(userId) || [];
    const recent = timestamps.filter((ts) => now - ts < WINDOW_MS);
    recent.push(now);
    userTimestamps.set(userId, recent);
  }

  router.get('/:id/chat', async (req, res, next) => {
    try {
      const matchId = req.params.id;
      const match = await prisma.match.findUnique({
        where: { id: matchId },
        select: { id: true },
      });
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      const rows = await prisma.chatMessage.findMany({
        where: { matchId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { user: { select: { name: true } } },
      });

      const messages = rows.reverse().map((m) => ({
        id: m.id,
        userId: m.userId,
        userName: m.user?.name || 'Fan',
        text: m.text,
        createdAt: m.createdAt.toISOString(),
      }));

      return res.status(200).json({ messages });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/chat', requireAuth, async (req, res, next) => {
    try {
      const matchId = req.params.id;
      const { text } = req.body || {};

      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'text is required' });
      }

      const trimmed = text.trim();
      if (trimmed.length > 500) {
        return res.status(400).json({ error: 'Message too long (max 500 characters)' });
      }

      const match = await prisma.match.findUnique({
        where: { id: matchId },
        select: { id: true },
      });
      if (!match) {
        return res.status(404).json({ error: 'Match not found' });
      }

      if (isRateLimited(req.user.id)) {
        return res.status(429).json({
          error: 'Rate limit exceeded: max 5 messages per 10 seconds',
        });
      }

      const moderation = await moderateChatMessage(trimmed);
      if (!moderation.allowed) {
        return res.status(422).json({
          error: moderation.reason || 'Message blocked by AI moderation',
        });
      }

      recordMessageTimestamp(req.user.id);

      const saved = await prisma.chatMessage.create({
        data: {
          matchId,
          userId: req.user.id,
          text: trimmed,
        },
        include: {
          user: { select: { name: true } },
        },
      });

      const wsPayload = {
        type: 'chat',
        id: saved.id,
        userName: saved.user?.name || req.user.name || 'Fan',
        text: saved.text,
        createdAt: saved.createdAt.toISOString(),
      };

      wsHub.broadcast(matchId, wsPayload);

      return res.status(201).json({
        message: {
          id: saved.id,
          matchId: saved.matchId,
          userId: saved.userId,
          userName: wsPayload.userName,
          text: saved.text,
          createdAt: wsPayload.createdAt,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = createChatRouter;
