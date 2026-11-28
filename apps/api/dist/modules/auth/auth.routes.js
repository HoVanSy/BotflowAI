import { z } from 'zod';
import { getCurrentUser, loginUser, registerUser } from './auth.service.js';
const registerSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8),
    fullName: z.string().min(1).max(255),
    workspaceName: z.string().min(1).max(255).optional(),
});
const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
});
export default async function authRoutes(fastify) {
    fastify.post('/register', async (request, reply) => {
        const parsed = registerSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
        }
        const result = await registerUser(parsed.data);
        const accessToken = await reply.jwtSign({
            sub: result.user.id,
            email: result.user.email,
        });
        return reply.code(201).send({
            accessToken,
            ...result,
        });
    });
    fastify.post('/login', async (request, reply) => {
        const parsed = loginSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
        }
        const user = await loginUser(parsed.data);
        const accessToken = await reply.jwtSign({
            sub: user.id,
            email: user.email,
        });
        return reply.send({
            accessToken,
            user,
        });
    });
    fastify.get('/me', { preHandler: [fastify.authenticate] }, async (request, reply) => {
        const user = await getCurrentUser(request.user.sub);
        if (!user) {
            return reply.code(404).send({ error: 'NotFound', message: 'User not found' });
        }
        return reply.send({ user });
    });
}
