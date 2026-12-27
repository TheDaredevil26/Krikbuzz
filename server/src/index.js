require('dotenv').config();
const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const prisma = require('./lib/prisma');
const { createApp } = require('./app');
const { createWsHub } = require('./realtime/wsHub');
const { createSimulator } = require('./realtime/simulator');
const { ensureDemoMatch } = require('../prisma/seed');

const PORT = Number(process.env.PORT) || 4000;
const HOST = '0.0.0.0';

async function startServer() {
  const wsHub = createWsHub(prisma);
  const simulator = createSimulator(prisma, wsHub);
  const app = createApp({ prisma, wsHub, simulator });

  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        return next();
      }
      return res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  wsHub.attach(server);

  try {
    await ensureDemoMatch(prisma);
  } catch (err) {
    console.warn('[boot] Could not auto-seed demo match (check DATABASE_URL):', err.message);
  }

  server.listen(PORT, HOST, () => {
    console.log(`Krikbuzz Live server listening on http://${HOST}:${PORT}`);
    if (process.env.ENABLE_SIMULATOR !== 'false') {
      simulator.startDemoLoop(2500);
    } else {
      console.log('[boot] Demo simulator disabled (ENABLE_SIMULATOR=false)');
    }
  });

  async function shutdown(signal) {
    console.log(`[shutdown] Received ${signal}, closing server gracefully...`);
    simulator.stopDemoLoop();
    await wsHub.close();
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  }

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  return { server, wsHub, simulator, prisma };
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = {
  startServer,
};
