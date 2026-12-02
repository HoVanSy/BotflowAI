import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import authPlugin from './plugins/auth.js';
import authRoutes from './modules/auth/auth.routes.js';
import workspacesRoutes from './modules/workspaces/workspaces.routes.js';
import chatbotsRoutes from './modules/chatbots/chatbots.routes.js';
import modelsRoutes from './modules/models/models.routes.js';
import knowledgeRoutes from './modules/knowledge/knowledge.routes.js';
import chatRoutes from './modules/chat/chat.routes.js';
import { startRagWorker } from './modules/knowledge/rag.service.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';
import billingRoutes from './modules/billing/billing.routes.js';

export const app = Fastify({
  logger: {
    transport: {
      target: 'pino-pretty',
      options: { colorize: true },
    },
  },
});

// ── Plugins ──────────────────────────────────────────────────────────────────
const allowedOrigins = (
  process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:5174'
)
  .split(',')
  .map((o) => o.trim());

await app.register(cors, {
  origin: (origin, cb) => {
    if (
      !origin ||
      allowedOrigins.includes(origin) ||
      process.env.NODE_ENV !== 'production'
    ) {
      cb(null, true);
      return;
    }
    cb(new Error('Not allowed by CORS'), false);
  },
  credentials: true,
});

await app.register(authPlugin);

// ── Routes ───────────────────────────────────────────────────────────────────
await app.register(authRoutes, { prefix: '/api/v1/auth' });
await app.register(workspacesRoutes, { prefix: '/api/v1/workspaces' });
await app.register(modelsRoutes, { prefix: '/api/v1/models' });
await app.register(chatbotsRoutes, { prefix: '/api/v1/chatbots' });
await app.register(knowledgeRoutes, { prefix: '/api/v1/knowledge' });
await app.register(chatRoutes, { prefix: '/api/v1/chat' });
await app.register(analyticsRoutes, { prefix: '/api/v1/analytics' });
await app.register(billingRoutes, { prefix: '/api/v1/billing' });

app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));



// ── Global error handler ─────────────────────────────────────────────────────
app.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
  const statusCode = error.statusCode ?? 500;
  if (statusCode < 500) {
    return reply.code(statusCode).send({
      error: error.name || 'Error',
      message: error.message,
    });
  }
  app.log.error(error);
  return reply.code(500).send({ error: 'InternalServerError', message: 'Something went wrong' });
});

startRagWorker();