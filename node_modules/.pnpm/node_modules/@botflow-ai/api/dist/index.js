import 'dotenv/config';
import { app } from './server.js';
const port = Number(process.env.PORT) || 3001;
const host = process.env.HOST ?? '127.0.0.1';
try {
    await app.listen({ port: Number(process.env.PORT) || 3000, host: '0.0.0.0' });
}
catch (err) {
    app.log.error(err);
    process.exit(1);
}
