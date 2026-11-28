export const config = {
    port: Number(process.env.PORT) || 3000,
    jwtSecret: process.env.JWT_SECRET || 'change-me-in-production',
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
    databaseUrl: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/botflow',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
};
