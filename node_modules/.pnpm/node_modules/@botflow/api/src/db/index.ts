import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

const { Pool } = pg;

const connectionString =
  process.env.DATABASE_URL ?? 'postgresql://botflow:botflow_dev_password@localhost:5432/botflow_ai';

export const pool = new Pool({ connectionString });
export const db = drizzle(pool, { schema });