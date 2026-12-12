import http from 'http';
import path from 'path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { env } from './server/config/env.js';
import { connectDatabase } from './server/config/db.js';
import { createApp } from './server/app.js';
import { attachSocketServer } from './server/sockets/index.js';
import { logEvent } from './server/utils/logger.js';

async function bootstrap() {
  await connectDatabase();

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = attachSocketServer(httpServer);
  app.locals.io = io;

  if (env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(env.PORT, '0.0.0.0', () => {
    logEvent('info', `WAYORA server listening on http://0.0.0.0:${env.PORT}`, {
      mode: env.NODE_ENV,
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
      mongodbAtlasConfigured: Boolean(env.MONGODB_URI),
    });
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start WAYORA server:', err);
  process.exit(1);
});
