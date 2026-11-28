import 'dotenv/config';
import { pool } from './index.js';
import { seedDefaultModel } from '../modules/models/models.service.js';
try {
    await seedDefaultModel();
    console.info('Default AI model seeded.');
}
finally {
    await pool.end();
}
