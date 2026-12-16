import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { config } from './config';
import { pool } from './db';
import { HttpError } from './errors';
import { authRoutes } from './authRoutes';
import { familyRoutes } from './familyRoutes';
import { syncRoutes } from './syncRoutes';
import { eventRoutes } from './events';
import { pushRoutes } from './push';
import { exportRoutes } from './exportRoutes';

export async function buildApp() {
  const app = Fastify({
    logger: config.isProd ? { level: 'info', redact: ['req.headers.cookie'] } : false,
    trustProxy: true,
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        workerSrc: ["'self'"],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
      },
    },
    hsts: config.secureCookies ? { maxAge: 15552000 } : false,
    crossOriginEmbedderPolicy: false,
  });
  await app.register(rateLimit, { global: true, max: config.rateLimitPerMinute, timeWindow: '1 minute' });
  await app.register(cookie);

  // Chặn yêu cầu ghi đến từ trang web khác (bổ sung cho cookie SameSite=Lax)
  const allowed = new URL(config.webUrl).origin;
  app.addHook('onRequest', async (req, reply) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
    const origin = req.headers.origin;
    if (!origin) return;
    let host = '';
    try {
      host = new URL(origin).host;
    } catch {
      /* origin lỗi */
    }
    if (origin !== allowed && host !== req.headers.host) {
      return reply.code(403).send({ code: 'forbidden', message_vi: 'Yêu cầu không hợp lệ' });
    }
  });

  app.setErrorHandler((err: any, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ code: err.code, message_vi: err.message });
    if (err.statusCode === 429) return reply.code(429).send({ code: 'rate_limited', message_vi: 'Bạn thao tác quá nhanh, hãy thử lại sau ít phút' });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ code: 'bad_request', message_vi: 'Yêu cầu không hợp lệ' });
    req.log.error(err);
    if (!config.isProd) console.error(err);
    return reply.code(500).send({ code: 'server_error', message_vi: 'Có lỗi hệ thống, vui lòng thử lại' });
  });

  app.get('/api/health', { config: { rateLimit: false } }, async () => {
    await pool.query('SELECT 1');
    return { ok: true };
  });

  await app.register(authRoutes);
  await app.register(familyRoutes);
  await app.register(syncRoutes);
  await app.register(eventRoutes);
  await app.register(pushRoutes);
  await app.register(exportRoutes);

  // Bản build web (production): API phục vụ luôn PWA
  if (config.webDist && fs.existsSync(config.webDist)) {
    await app.register(fastifyStatic, {
      root: path.resolve(config.webDist),
      wildcard: false,
      cacheControl: false,
      // file có hash trong /assets cache lâu; index.html, sw.js, manifest luôn kiểm tra bản mới
      setHeaders: (res, filePath) => {
        res.header('Cache-Control', filePath.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.code(404).send({ code: 'not_found', message_vi: 'Không tìm thấy' });
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    });
  }
  return app;
}
