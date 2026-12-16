import type { Role } from './schemas';

export type Action = 'manageTasks' | 'markTaskDone' | 'editVaccines' | 'manageFamily' | 'manageChildren' | 'editAnyLog' | 'exportData';

const PARENT_ONLY: Action[] = ['manageTasks', 'editVaccines', 'manageFamily', 'manageChildren', 'editAnyLog', 'exportData'];

/** Ma trận quyền (spec mục 5) */
export function can(role: Role | null | undefined, action: Action): boolean {
  if (!role) return false;
  if (role === 'parent') return true;
  return !PARENT_ONLY.includes(action);
}

/** Bố/Mẹ sửa mọi bản ghi; người chăm chỉ sửa bản ghi do mình tạo */
export function canEditLog(role: Role | null | undefined, userId: number, log: { created_by?: number | null }) {
  if (can(role, 'editAnyLog')) return true;
  return !!role && (log.created_by == null || log.created_by === userId);
}
