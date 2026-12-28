import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import express from 'express';
import mongoose from 'mongoose';
import { createApiApp, runOverdueVerificationReminderSweep } from './server/app.ts';

async function bootstrap() {
  const port = Number(process.env.PORT) || 3000;
  const mongoUri = process.env.MONGODB_URI?.trim();

  const app = createApiApp();

  // Periodic overdue verification reminder sweep
  const intervalSec = Math.max(30, Number(process.env.REMINDER_INTERVAL_SECONDS) || 300);
  const timer = setInterval(() => {
    runOverdueVerificationReminderSweep().catch((err) =>
      console.error('Reminder sweep error:', (err as Error).message),
    );
  }, intervalSec * 1000);
  timer.unref();

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const useStaticDist =
    process.env.NODE_ENV !== 'development' &&
    (process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE)) &&
    fs.existsSync(distIndex);

  if (useStaticDist) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Bind immediately so Cloud Run health checks succeed without waiting on external DB connections
  app.listen(port, '0.0.0.0', () => {
    console.log(`UnivRequêtes server running on http://localhost:${port}`);
    console.log(`API docs available at http://localhost:${port}/api/docs`);
  });

  if (mongoUri) {
    mongoose
      .connect(mongoUri, { serverSelectionTimeoutMS: 5000 })
      .then(() => console.log('Connected to MongoDB.'))
      .catch((err) =>
        console.error(
          'MongoDB connection failed (API will return 503 until available):',
          (err as Error).message,
        ),
      );
  } else {
    console.log('MONGODB_URI not set — running without database (use VITE_DATA_MODE=mock in preview).');
  }
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
