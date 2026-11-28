import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import cors from '@fastify/cors';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { assertProductionConfig, config } from './config.js';
import { pool } from './db.js';
import { authRoutes } from './auth.js';
import { adminRoutes } from './admin.js';
import { requestRoutes } from './requests.js';
import { approvalRoutes } from './approvals.js';
import { adminWorkflowRoutes } from './adminWorkflow.js';
import { budgetRoutes } from './budgetRoutes.js';
import { analyticsRoutes } from './analytics.js';
import { voucherRoutes } from './voucher.js';
import { quickRoutes } from './quickRoutes.js';
import { settingsRoutes } from './settingsRoutes.js';
import { startSlaWorker } from './sla.js';
import { ensureEmailTemplates, startEmailWorker } from './mailer.js';
import { langOf, translate } from './i18n.js';

export async function buildApp() {
  const app = Fastify({
    logger: { level: config.isProd ? 'info' : 'warn', redact: ['req.headers.cookie', 'req.headers.authorization'] },
    trustProxy: true,
  });

  // Security headers (CSP allows only our own assets + Google Fonts used by the UI)
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        frameSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
      },
    },
    hsts: config.secureCookies ? { maxAge: 15552000, includeSubDomains: true } : false,
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });
  // Rate limit per signed-in user (session), per IP only when anonymous: offices share one public IP (NAT)
  await app.register(rateLimit, {
    global: true, max: config.rateLimitPerMinute, timeWindow: '1 minute',
    keyGenerator: (req) => {
      const m = /(?:^|;\s*)token=([^;]+)/.exec(req.headers.cookie ?? '');
      return m ? `u:${createHash('sha1').update(m[1]).digest('hex')}` : `ip:${req.ip}`;
    },
  });
  await app.register(cors, { origin: config.webOrigin, credentials: true });

  // CSRF defence in depth: cookies are SameSite=Lax; additionally reject state-changing requests from foreign origins
  const allowedOrigins = new Set([config.webOrigin, new URL(config.webUrl).origin]);
  app.addHook('onRequest', async (req, reply) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
    const origin = req.headers.origin;
    if (!origin) return;
    let host = '';
    try { host = new URL(origin).host; } catch { /* malformed */ }
    if (!allowedOrigins.has(origin) && host !== req.headers.host) {
      return reply.code(403).send({ error: 'Permission denied' });
    }
  });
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

  // Liveness (no DB) and readiness (DB) probes for orchestrators / monitoring
  app.get('/api/live', { config: { rateLimit: false } }, async () => ({ ok: true }));
  app.get('/api/health', { config: { rateLimit: false } }, async () => {
    await pool.query('SELECT 1');
    return { ok: true, uptime: Math.round(process.uptime()) };
  });

  await app.register(authRoutes);
  await app.register(adminRoutes);
  await app.register(requestRoutes);
  await app.register(approvalRoutes);
  await app.register(adminWorkflowRoutes);
  await app.register(budgetRoutes);
  await app.register(analyticsRoutes);
  await app.register(voucherRoutes);
  await app.register(quickRoutes);
  await app.register(settingsRoutes);


  // Production: phục vụ luôn frontend đã build
  const webDist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web', 'dist');
  if (fs.existsSync(webDist)) {
    await app.register(fastifyStatic, {
      root: webDist,
      setHeaders: (res, file) => {
        // hashed build assets are immutable; the HTML shell must always be revalidated
        const v = file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache';
        const r: any = res;
        if (typeof r.setHeader === 'function') r.setHeader('Cache-Control', v); else r.header('Cache-Control', v);
      },
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Not found' });
      return reply.sendFile('index.html');
    });
  }


  return app;
}

assertProductionConfig();
await ensureEmailTemplates();
startEmailWorker();
startSlaWorker();
const app = await buildApp();
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`MEGA Payment API listening on http://localhost:${config.port}`);

// Graceful shutdown: stop accepting requests, finish in-flight ones, close the DB pool
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, async () => {
    app.log.info(`${sig} received, shutting down`);
    try { await app.close(); await pool.end(); } finally { process.exit(0); }
  });
}
