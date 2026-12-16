import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from './authRoutes';
import { config } from './config';
import { one, query, tx } from './db';
import { E, httpError } from './errors';
import { bus } from './events';
import { requireCan, requireMember } from './permissions';
import { newToken, sha256 } from './security';
import { requireUser } from './session';

/** Bảng màu thành viên: dễ phân biệt, đủ tương phản trên nền kem */
export const MEMBER_COLORS = ['#4E8B57', '#C8714E', '#4A6FA5', '#8E5BA6', '#B08A2E', '#2F8A8A', '#B5546A'];

const CreateFamily = z.object({ id: z.uuid().optional(), name: z.string().trim().min(1, 'Nhập tên gia đình').max(60) });
const PatchMember = z.object({
  nickname: z.string().trim().max(30).nullable().optional(),
  role: z.enum(['parent', 'caregiver']).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});
const CreateInvite = z.object({ role: z.enum(['parent', 'caregiver']) });

export async function listMembers(familyId: string) {
  return query(
    `SELECT m.user_id, u.name, u.email, m.role, m.nickname, m.color FROM family_members m JOIN users u ON u.id=m.user_id
      WHERE m.family_id=$1 ORDER BY m.joined_at`,
    [familyId],
  );
}

async function nextColor(familyId: string, db?: any) {
  const used = new Set((await query<{ color: string }>('SELECT color FROM family_members WHERE family_id=$1', [familyId], db)).map((r) => r.color));
  return MEMBER_COLORS.find((c) => !used.has(c)) ?? MEMBER_COLORS[used.size % MEMBER_COLORS.length];
}

export async function familyRoutes(app: FastifyInstance) {
  app.addHook('preHandler', async (req, reply) => {
    if (req.routeOptions.url === '/api/invites/:token' && req.method === 'GET') return; // xem lời mời không cần đăng nhập
    await requireUser(req, reply);
  });

  app.post('/api/families', async (req) => {
    const b = parse(CreateFamily, req.body);
    const id = b.id ?? randomUUID();
    await tx(async (c) => {
      await c.query('INSERT INTO families(id, name, created_by) VALUES ($1,$2,$3)', [id, b.name, req.user!.id]);
      await c.query('INSERT INTO family_members(family_id, user_id, role, color) VALUES ($1,$2,$3,$4)', [id, req.user!.id, 'parent', MEMBER_COLORS[0]]);
    });
    return { id, name: b.name, role: 'parent' };
  });

  app.patch<{ Params: { id: string } }>('/api/families/:id', async (req) => {
    await requireCan(req.user!.id, req.params.id, 'manageFamily');
    const b = parse(CreateFamily, req.body);
    await query('UPDATE families SET name=$2 WHERE id=$1', [req.params.id, b.name]);
    bus.emit(req.params.id);
    return { ok: true };
  });

  app.get<{ Params: { id: string } }>('/api/families/:id/members', async (req) => {
    await requireMember(req.user!.id, req.params.id);
    return listMembers(req.params.id);
  });

  app.patch<{ Params: { id: string; userId: string } }>('/api/families/:id/members/:userId', async (req) => {
    const target = Number(req.params.userId);
    const b = parse(PatchMember, req.body);
    const self = target === req.user!.id;
    // Ai cũng tự đổi tên gọi/màu của mình; đổi vai trò hoặc sửa người khác cần quyền quản lý gia đình
    if (!self || b.role) await requireCan(req.user!.id, req.params.id, 'manageFamily');
    else await requireMember(req.user!.id, req.params.id);
    await tx(async (c) => {
      const m = await one('SELECT role FROM family_members WHERE family_id=$1 AND user_id=$2 FOR UPDATE', [req.params.id, target], c);
      if (!m) throw E.notFound('Không tìm thấy thành viên');
      if (b.role === 'caregiver' && m.role === 'parent') {
        const parents = await one<{ n: number }>(`SELECT count(*)::int AS n FROM family_members WHERE family_id=$1 AND role='parent'`, [req.params.id], c);
        if (parents!.n <= 1) throw httpError(400, 'last_parent', 'Gia đình cần ít nhất một Bố/Mẹ');
      }
      await c.query(
        `UPDATE family_members SET nickname = CASE WHEN $3 THEN $4 ELSE nickname END, role = COALESCE($5, role), color = COALESCE($6, color), updated_at=now()
          WHERE family_id=$1 AND user_id=$2`,
        [req.params.id, target, b.nickname !== undefined, b.nickname ?? null, b.role ?? null, b.color ?? null],
      );
    });
    bus.emit(req.params.id);
    return listMembers(req.params.id);
  });

  app.delete<{ Params: { id: string; userId: string } }>('/api/families/:id/members/:userId', async (req) => {
    const target = Number(req.params.userId);
    // Tự rời gia đình được; xoá người khác cần quyền
    if (target !== req.user!.id) await requireCan(req.user!.id, req.params.id, 'manageFamily');
    else await requireMember(req.user!.id, req.params.id);
    await tx(async (c) => {
      const m = await one('SELECT role FROM family_members WHERE family_id=$1 AND user_id=$2 FOR UPDATE', [req.params.id, target], c);
      if (!m) throw E.notFound('Không tìm thấy thành viên');
      if (m.role === 'parent') {
        const parents = await one<{ n: number }>(`SELECT count(*)::int AS n FROM family_members WHERE family_id=$1 AND role='parent'`, [req.params.id], c);
        if (parents!.n <= 1) throw httpError(400, 'last_parent', 'Không thể xoá Bố/Mẹ cuối cùng của gia đình');
      }
      await c.query('DELETE FROM family_members WHERE family_id=$1 AND user_id=$2', [req.params.id, target]);
      // Việc đang giao cho người này chuyển về "chưa giao"
      await c.query(`UPDATE care_tasks SET assignee_id=NULL, updated_at=now() WHERE family_id=$1 AND assignee_id=$2 AND done_at IS NULL`, [req.params.id, target]);
      await c.query(`UPDATE task_templates SET assignee_id=NULL, updated_at=now() WHERE family_id=$1 AND assignee_id=$2`, [req.params.id, target]);
    });
    bus.emit(req.params.id);
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>('/api/families/:id/invites', async (req) => {
    await requireCan(req.user!.id, req.params.id, 'manageFamily');
    const b = parse(CreateInvite, req.body);
    const token = newToken();
    const r = await one<{ expires_at: string }>(
      `INSERT INTO invites(token_hash, family_id, role, created_by, expires_at) VALUES ($1,$2,$3,$4, now() + ($5 || ' days')::interval) RETURNING expires_at`,
      [sha256(token), req.params.id, b.role, req.user!.id, String(config.inviteDays)],
    );
    return { token, url: `${config.webUrl}/moi/${token}`, role: b.role, expires_at: r!.expires_at };
  });

  app.get<{ Params: { token: string } }>('/api/invites/:token', async (req) => {
    const inv = await one(
      `SELECT i.role, i.expires_at, i.used_at, f.name AS family_name, u.name AS invited_by FROM invites i
         JOIN families f ON f.id=i.family_id LEFT JOIN users u ON u.id=i.created_by WHERE i.token_hash=$1`,
      [sha256(req.params.token)],
    );
    if (!inv) throw E.notFound('Lời mời không tồn tại');
    return { familyName: inv.family_name, invitedBy: inv.invited_by, role: inv.role, valid: !inv.used_at && new Date(inv.expires_at) > new Date() };
  });

  app.post<{ Params: { token: string } }>('/api/invites/:token/accept', async (req) => {
    const familyId = await tx(async (c) => {
      const inv = await one('SELECT * FROM invites WHERE token_hash=$1 FOR UPDATE', [sha256(req.params.token)], c);
      if (!inv) throw E.notFound('Lời mời không tồn tại');
      if (inv.used_at || new Date(inv.expires_at) <= new Date()) throw httpError(410, 'invite_expired', 'Lời mời đã hết hạn hoặc đã được dùng, hãy xin lời mời mới');
      const exists = await one('SELECT 1 FROM family_members WHERE family_id=$1 AND user_id=$2', [inv.family_id, req.user!.id], c);
      if (!exists) {
        await c.query('INSERT INTO family_members(family_id, user_id, role, color) VALUES ($1,$2,$3,$4)', [inv.family_id, req.user!.id, inv.role, await nextColor(inv.family_id, c)]);
      }
      await c.query('UPDATE invites SET used_at=now(), used_by=$2 WHERE token_hash=$1', [inv.token_hash, req.user!.id]);
      return inv.family_id as string;
    });
    bus.emit(familyId);
    return { familyId };
  });
}
