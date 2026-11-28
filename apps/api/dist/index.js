import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { config } from './config.js';
const app = Fastify({ logger: true });
// Plugins
await app.register(cors, { origin: config.corsOrigin });
await app.register(jwt, { secret: config.jwtSecret });
// Routes
// await app.register(import('./routes/auth.js'), { prefix: '/api/auth' })
// await app.register(import('./routes/chatbots.js'), { prefix: '/api/chatbots' })
// await app.register(import('./routes/chat.js'), { prefix: '/api/chat' })
app.get('/health', async () => ({ status: 'ok' }));
try {
    await app.listen({ port: config.port, host: '0.0.0.0' });
}
catch (err) {
    app.log.error(err);
    process.exit(1);
}
