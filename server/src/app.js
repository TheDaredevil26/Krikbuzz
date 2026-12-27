const express = require('express');
const cors = require('cors');
const defaultPrisma = require('./lib/prisma');
const healthRouter = require('./routes/health');
const createAuthRouter = require('./routes/auth');
const createMatchesRouter = require('./routes/matches');
const createPredictionsRouter = require('./routes/predictions');
const createChatRouter = require('./routes/chat');
const createAskRouter = require('./routes/ask');

function createApp({ prisma = defaultPrisma, wsHub, simulator } = {}) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.use('/api/health', healthRouter);
  app.use('/api/auth', createAuthRouter(prisma));
  app.use('/api/matches', createMatchesRouter(prisma, simulator));
  app.use('/api/matches', createPredictionsRouter(prisma));
  app.use('/api/matches', createChatRouter(prisma, wsHub));
  app.use('/api/matches', createAskRouter(prisma));

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(err.status || 500).json({
      error: err.message || 'Internal server error',
    });
  });

  return app;
}

module.exports = {
  createApp,
};
