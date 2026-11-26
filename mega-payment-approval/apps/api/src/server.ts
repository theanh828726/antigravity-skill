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
import { approvalRoutes } from './approvals.js';
import { adminWorkflowRoutes } from './adminWorkflow.js';
import { budgetRoutes } from './budgetRoutes.js';
import { analyticsRoutes } from './analytics.js';
import { voucherRoutes } from './voucher.js';
import { ensureEmailTemplates, startEmailWorker } from './mailer.js';
import { langOf, translate } from './i18n.js';

export async function buildApp() {
  const app = Fastify({ logger: { level: config.isProd ? 'info' : 'warn' }, trustProxy: true });

  await app.register(cors, { origin: config.webOrigin, credentials: true });
  await app.register(cookie);
  await app.register(jwt, { secret: config.jwtSecret, cookie: { cookieName: 'token', signed: false } });
  await app.register(multipart, { limits: { fileSize: 15 * 1024 * 1024, files: 1 } });

  // Cho phép body JSON rỗng (POST không kèm dữ liệu)
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    try {
      done(null, body ? JSON.parse(body as string) : {});
    } catch (e: any) {
      e.statusCode = 400;
      done(e, undefined);
    }
  });

  // Dịch thông báo lỗi theo header X-Lang (mặc định tiếng Anh)
  app.addHook('preSerialization', async (req, _reply, payload: any) => {
    if (payload && typeof payload === 'object' && typeof payload.error === 'string') {
      return { ...payload, error: translate(payload.error, langOf(req.headers['x-lang'])) };
    }
    return payload;
  });

  app.setErrorHandler((err: any, _req, reply) => {
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.code(500).send({ error: 'System error, please try again' });
  });

  app.get('/api/health', async () => {
    await pool.query('SELECT 1');
    return { ok: true };
  });

  await app.register(authRoutes);
  await app.register(adminRoutes);
  await app.register(requestRoutes);
  await app.register(approvalRoutes);
  await app.register(adminWorkflowRoutes);
  await app.register(budgetRoutes);
  await app.register(analyticsRoutes);
  await app.register(voucherRoutes);


  // Production: phục vụ luôn frontend đã build
  const webDist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web', 'dist');
  if (fs.existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Not found' });
      return reply.sendFile('index.html');
    });
  }


  return app;
}

await ensureEmailTemplates();
startEmailWorker();
const app = await buildApp();
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`MEGA Payment API listening on http://localhost:${config.port}`);
