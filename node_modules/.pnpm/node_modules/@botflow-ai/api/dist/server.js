import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { sql } from 'drizzle-orm';
import { db } from './db';
const app = Fastify({ logger: true });
async function start() {
    await app.register(cors, { origin: true });
    // Bật extension pgvector nếu chưa có
    await db.execute(sql `CREATE EXTENSION IF NOT EXISTS vector;`);
    app.get('/health', async () => {
        await db.execute(sql `SELECT 1`);
        return { status: 'ok', database: 'connected' };
    });
    const port = Number(process.env.PORT) || 3000;
    await app.listen({ port, host: '0.0.0.0' });
}
start().catch((err) => {
    app.log.error(err);
    process.exit(1);
});
