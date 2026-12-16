import { can, type Action, type Role } from '@mam/shared';
import { one, type Db, pool } from './db';
import { E } from './errors';

export async function memberRole(userId: number, familyId: string, db: Db = pool): Promise<Role | null> {
  if (!/^[0-9a-f-]{36}$/i.test(familyId)) return null;
  const r = await one<{ role: Role }>('SELECT role FROM family_members WHERE family_id=$1 AND user_id=$2', [familyId, userId], db);
  return r?.role ?? null;
}

/** Bắt buộc là thành viên; trả về vai trò */
export async function requireMember(userId: number, familyId: string, db: Db = pool): Promise<Role> {
  const role = await memberRole(userId, familyId, db);
  if (!role) throw E.forbidden('Bạn không thuộc gia đình này');
  return role;
}

export async function requireCan(userId: number, familyId: string, action: Action, db: Db = pool): Promise<Role> {
  const role = await requireMember(userId, familyId, db);
  if (!can(role, action)) throw E.forbidden();
  return role;
}
