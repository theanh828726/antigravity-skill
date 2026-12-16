import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { localDate } from '@mam/shared';
import { parse } from './authRoutes';
import { one, query } from './db';
import { httpError } from './errors';
import { listMembers } from './familyRoutes';
import { requireCan } from './permissions';
import { requireUser } from './session';

const DeleteBody = z.object({ confirmName: z.string() });

export async function exportRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireUser);

  /** Xuất toàn bộ dữ liệu gia đình (JSON) */
  app.get<{ Params: { id: string } }>('/api/families/:id/export', async (req, reply) => {
    await requireCan(req.user!.id, req.params.id, 'exportData');
    const id = req.params.id;
    const data = {
      exported_at: new Date().toISOString(),
      app: 'Mầm',
      family: await one('SELECT id, name, created_at FROM families WHERE id=$1', [id]),
      members: await listMembers(id),
      children: await query('SELECT * FROM children WHERE family_id=$1 ORDER BY birth_date', [id]),
      care_logs: await query('SELECT * FROM care_logs WHERE family_id=$1 AND deleted_at IS NULL ORDER BY started_at', [id]),
      task_templates: await query('SELECT * FROM task_templates WHERE family_id=$1 AND deleted_at IS NULL', [id]),
      care_tasks: await query('SELECT * FROM care_tasks WHERE family_id=$1 AND deleted_at IS NULL ORDER BY date, time', [id]),
      child_vaccinations: await query('SELECT * FROM child_vaccinations WHERE family_id=$1 AND deleted_at IS NULL', [id]),
    };
    reply.header('Content-Disposition', `attachment; filename="mam-du-lieu-${localDate()}.json"`);
    return data;
  });

  /** Xoá gia đình và toàn bộ dữ liệu (không khôi phục được) */
  app.delete<{ Params: { id: string } }>('/api/families/:id', async (req) => {
    await requireCan(req.user!.id, req.params.id, 'manageFamily');
    const b = parse(DeleteBody, req.body);
    const f = await one<{ name: string }>('SELECT name FROM families WHERE id=$1', [req.params.id]);
    if (!f || f.name.trim() !== b.confirmName.trim()) throw httpError(400, 'confirm_mismatch', 'Tên gia đình nhập lại chưa đúng');
    await query('DELETE FROM families WHERE id=$1', [req.params.id]);
    return { ok: true };
  });
}
