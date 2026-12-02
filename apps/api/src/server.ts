import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Redis from 'ioredis';
import authPlugin from './plugins/auth.js';
import authRoutes from './modules/auth/auth.routes.js';
import workspacesRoutes from './modules/workspaces/workspaces.routes.js';
import chatbotsRoutes from './modules/chatbots/chatbots.routes.js';
import apiKeysRoutes from './modules/api-keys/api-keys.routes.js';
import clientApiRoutes from './modules/client-api/client-api.routes.js';
import modelsRoutes from './modules/models/models.routes.js';
import knowledgeRoutes from './modules/knowledge/knowledge.routes.js';
import chatRoutes from './modules/chat/chat.routes.js';
import { startRagWorker } from './modules/knowledge/rag.service.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';
import billingRoutes from './modules/billing/billing.routes.js';

const trustedProxies = process.env.TRUST_PROXY
  ?.split(',')
  .map((proxy) => proxy.trim())
  .filter(Boolean);

export const app = Fastify({
  trustProxy: trustedProxies?.length ? trustedProxies : false,
  logger: {
    transport: {
      target: 'pino-pretty',
      options: { colorize: true },
    },
  },
});

const rateLimitRedis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});
app.addHook('onClose', async () => {
  await rateLimitRedis.quit();
});

// ── Plugins ──────────────────────────────────────────────────────────────────
const allowedOrigins = (
  process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:5174'
)
  .split(',')
  .map((o) => o.trim());

await app.register(cors, {
  delegator: (request, callback) => {
    const path = request.url.split('?')[0];
    const isPublicWidgetEndpoint =
      path === '/api/v1/chat/stream' ||
      path === '/api/v1/chat/widget-config' ||
      path.startsWith('/api/v1/chat/widget-config/') ||
      path === '/api/v1/chat/handoff' ||
      path === '/api/v1/chat/visitor-message' ||
      path === '/api/v1/chat/back-to-ai' ||
      path.startsWith('/api/v1/chat/public-messages/');
    const origin = request.headers.origin;
    const allowed =
      typeof origin === 'string' &&
      (allowedOrigins.includes(origin) ||
        process.env.NODE_ENV !== 'production' ||
        isPublicWidgetEndpoint);

    callback(null, { origin: allowed, credentials: true });
  },
});

await app.register(rateLimit, {
  global: false,
  redis: rateLimitRedis,
  nameSpace: 'widget-rate-limit:',
  skipOnError: false,
});

await app.register(authPlugin);

// ── Routes ───────────────────────────────────────────────────────────────────
await app.register(authRoutes, { prefix: '/api/v1/auth' });
await app.register(workspacesRoutes, { prefix: '/api/v1/workspaces' });
await app.register(modelsRoutes, { prefix: '/api/v1/models' });
await app.register(chatbotsRoutes, { prefix: '/api/v1/chatbots' });
await app.register(apiKeysRoutes, { prefix: '/api/v1/chatbots' });
await app.register(clientApiRoutes, { prefix: '/api/v1/client' });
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