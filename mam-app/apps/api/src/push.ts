import type { FastifyInstance } from 'fastify';
import * as webpush from 'web-push';
import { z } from 'zod';
import { parse } from './authRoutes';
import { config } from './config';
import { one, query } from './db';
import { requireUser } from './session';

export const pushEnabled = () => !!(config.vapid.publicKey && config.vapid.privateKey);
if (pushEnabled()) webpush.setVapidDetails(config.vapid.subject, config.vapid.publicKey, config.vapid.privateKey);

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

/** Gửi tới mọi thiết bị của người dùng; xoá đăng ký đã hết hạn */
export async function sendToUser(userId: number, payload: PushPayload) {
  if (!pushEnabled()) return 0;
  const subs = await query<{ id: number; endpoint: string; p256dh: string; auth: string }>('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id=$1', [userId]);
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: 'high' });
      sent++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await query('DELETE FROM push_subscriptions WHERE id=$1', [s.id]);
      else console.warn('Gửi thông báo lỗi', e?.statusCode ?? e?.message);
    }
  }
  return sent;
}

const Subscribe = z.object({ endpoint: z.url().max(1000), keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }) });
const Unsubscribe = z.object({ endpoint: z.string().max(1000) });
const Settings = z.object({ push_tasks: z.boolean(), push_vaccines: z.boolean() });

export async function pushRoutes(app: FastifyInstance) {
  app.get('/api/push/key', async () => ({ enabled: pushEnabled(), publicKey: config.vapid.publicKey || null }));

  app.post('/api/push/subscribe', { preHandler: requireUser }, async (req) => {
    const b = parse(Subscribe, req.body);
    await query(
      `INSERT INTO push_subscriptions(user_id, endpoint, p256dh, auth) VALUES ($1,$2,$3,$4)
       ON CONFLICT (endpoint) DO UPDATE SET user_id=EXCLUDED.user_id, p256dh=EXCLUDED.p256dh, auth=EXCLUDED.auth`,
      [req.user!.id, b.endpoint, b.keys.p256dh, b.keys.auth],
    );
    return { ok: true };
  });

  app.post('/api/push/unsubscribe', { preHandler: requireUser }, async (req) => {
    const b = parse(Unsubscribe, req.body);
    await query('DELETE FROM push_subscriptions WHERE endpoint=$1 AND user_id=$2', [b.endpoint, req.user!.id]);
    return { ok: true };
  });

  app.post('/api/push/test', { preHandler: requireUser, config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req) => {
    const sent = await sendToUser(req.user!.id, { title: 'Mầm', body: 'Thông báo đã hoạt động trên thiết bị này 🌱', url: '/cai-dat', tag: 'test' });
    return { sent };
  });

  app.get('/api/settings', { preHandler: requireUser }, async (req) => {
    return (await one('SELECT push_tasks, push_vaccines FROM user_settings WHERE user_id=$1', [req.user!.id])) ?? { push_tasks: true, push_vaccines: true };
  });

  app.put('/api/settings', { preHandler: requireUser }, async (req) => {
    const b = parse(Settings, req.body);
    await query(
      `INSERT INTO user_settings(user_id, push_tasks, push_vaccines) VALUES ($1,$2,$3)
       ON CONFLICT (user_id) DO UPDATE SET push_tasks=EXCLUDED.push_tasks, push_vaccines=EXCLUDED.push_vaccines`,
      [req.user!.id, b.push_tasks, b.push_vaccines],
    );
    return b;
  });
}
