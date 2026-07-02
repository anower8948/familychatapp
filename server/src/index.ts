import express from 'express';
import http from 'http';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import config from './config';
import { connectDatabase } from './db';
import { initSocket } from './socket';
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import conversationRoutes from './routes/conversations';
import uploadRoutes from './routes/uploads';
import adminRoutes from './routes/admin';

async function main() {
  await connectDatabase();

  const app = express();
  const server = http.createServer(app);
  initSocket(server);

  app.disable('x-powered-by');
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  // API
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/conversations', conversationRoutes);
  app.use('/api/uploads', uploadRoutes);
  app.use('/api/admin', adminRoutes);
  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  // Uploaded media. Content-Disposition guards against HTML/SVG uploads
  // executing scripts in the app's origin.
  app.use(
    '/uploads',
    express.static(config.uploadDir, {
      maxAge: '30d',
      setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
    })
  );

  // In production this one process also serves the built React app
  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist, { maxAge: '1h', index: false }));
    app.get(/^(?!\/(api|uploads|socket\.io)\b).*/, (_req, res) => {
      res.sendFile(path.join(config.clientDist, 'index.html'));
    });
  }

  // Central error handler (multer errors, bad JSON, anything thrown)
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err.message || 'Server error';
    const status = /not allowed|File too large/i.test(message) ? 400 : 500;
    if (status === 500) console.error('Unhandled error:', err);
    res.status(status).json({ error: status === 500 ? 'Server error' : message });
  });

  server.listen(config.port, () => {
    console.log(`Family Chat server listening on http://0.0.0.0:${config.port}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
