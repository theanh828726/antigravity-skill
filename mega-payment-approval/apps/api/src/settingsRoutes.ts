import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAdmin } from './auth.js';
import { config } from './config.js';
import { getSetting, saveSetting } from './settings.js';
import { runSla } from './sla.js';
import { HttpError } from './workflow.js';

const slaSchema = z.object({
  enabled: z.boolean(),
  approvalHours: z.number().int().min(1).max(720),
  repeatHours: z.number().int().min(1).max(720),
  escalateHours: z.number().int().min(1).max(2160),
  accountingHours: z.number().int().min(1).max(720),
  sendFrom: z.number().int().min(0).max(23),
  sendTo: z.number().int().min(1).max(24),
  sundays: z.boolean(),
}).refine((v) => v.sendTo > v.sendFrom, { message: 'Invalid parameters' });
const quickSchema = z.object({ enabled: z.boolean(), validHours: z.number().int().min(1).max(336) });

export async function settingsRoutes(app: FastifyInstance) {
  app.get('/api/admin/settings', { preHandler: requireAdmin }, async () => ({
    sla: await getSetting('sla'), quick: await getSetting('quick'),
    smtpConfigured: !!config.smtp.host, mailRedirectTo: config.mailRedirectTo || null, webUrl: config.webUrl,
  }));

  app.put('/api/admin/settings', { preHandler: requireAdmin }, async (req) => {
    const b = z.object({ sla: slaSchema, quick: quickSchema }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, 'Invalid parameters');
    await saveSetting('sla', b.data.sla, req.me!.id);
    await saveSetting('quick', b.data.quick, req.me!.id);
    return { ok: true };
  });

  // "Run now": ignores the sending window so an admin can check what would go out
  app.post('/api/admin/sla/run', { preHandler: requireAdmin }, async () => runSla({ force: true }));
}
