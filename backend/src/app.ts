import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { getAllowedOrigins, getEnv } from './config/env.js';
import { AppError, errorHandler } from './middleware/errorHandler.js';
import adminRoutes from './routes/admin.js';
import applicationRoutes from './routes/applications.js';
import authRoutes from './routes/auth.js';
import chatRoutes from './routes/chat.js';
import documentRoutes from './routes/documents.js';
import eligibilityRoutes from './routes/eligibility.js';
import notificationRoutes from './routes/notifications.js';
import profileRoutes from './routes/profile.js';
import recommendationRoutes from './routes/recommendations.js';
import scholarshipRoutes from './routes/scholarships.js';
import additionalInformationRoutes from './routes/additionalInformation.js';
import intelligenceRoutes from './routes/intelligence.js';

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow mobile apps (no Origin header) or configured dev origins
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'Origin not allowed by CORS'));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/health', async (_req, res) => {
    let mlReachable = false;
    try {
      const mlUrl = getEnv().ML_SERVICE_URL;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1500);
      const r = await fetch(`${mlUrl}/health`, { signal: controller.signal });
      clearTimeout(timeout);
      mlReachable = r.ok;
    } catch {
      mlReachable = false;
    }

    res.json({
      success: true,
      service: 'scholarai-backend',
      ml_service_reachable: mlReachable,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/scholarships', scholarshipRoutes);
  app.use('/api/eligibility', eligibilityRoutes);
  app.use('/api/recommendations', recommendationRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/applications', applicationRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/additional-information', additionalInformationRoutes);
  app.use('/api/admin/intelligence', intelligenceRoutes);

  app.use((_req, res) => {
    res.status(404).json({ success: false, error: 'Route not found' });
  });

  app.use(errorHandler);
  return app;
}
