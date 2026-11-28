import 'dotenv/config';
import { pool } from './index.js';
import { seedDefaultModel } from '../modules/models/models.service.js';

try {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ai_models (
      id varchar(100) PRIMARY KEY,
      display_name varchar(120) NOT NULL,
      is_active boolean NOT NULL DEFAULT true
    )
  `);
  await seedDefaultModel();
  console.info('Default AI model seeded.');
} finally {
  await pool.end();
}
