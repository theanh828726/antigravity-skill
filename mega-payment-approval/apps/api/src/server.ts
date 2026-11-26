import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import cors from '@fastify/cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import { config } from './config.js';
import { pool } from './db.js';
import { authRoutes } from './auth.js';
import { adminRoutes } from './admin.js';
import { requestRoutes } from './requests.js';

export async function buildApp() {
  const app = Fastify({ logger: { level: config.isProd ? 'info' : 'warn' }, trustProxy: true });

  await app.register(cors, { origin: config.webOrigin, credentials: true });
  await app.register(cookie);
  await app.register(jwt, { secret: config.jwtSecret, cookie: { cookieName: 'token', signed: false } });
  await app.register(multipart, { limits: { fileSize: 15 * 1024 * 1024, files: 1 } });

  app.get('/api/health', async () => {
    await pool.query('SELECT 1');
    return { ok: true };
  });

  await app.register(authRoutes);
  await app.register(adminRoutes);
  await app.register(requestRoutes);

  // Production: phục vụ luôn frontend đã build
  const webDist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web', 'dist');
  if (fs.existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Không tìm thấy' });
      return reply.sendFile('index.html');
    });
  }

  app.setErrorHandler((err: any, _req, reply) => {
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.code(500).send({ error: 'Lỗi hệ thống, vui lòng thử lại' });
  });

  return app;
}

const app = await buildApp();
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`MEGA Payment API chạy tại http://localhost:${config.port}`);
