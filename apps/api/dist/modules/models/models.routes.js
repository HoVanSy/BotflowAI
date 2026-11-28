import { listActiveModels } from './models.service.js';
export default async function modelsRoutes(fastify) {
    fastify.addHook('preHandler', fastify.authenticate);
    fastify.get('/', async (_request, reply) => {
        const models = await listActiveModels();
        return reply.send({ models });
    });
}
