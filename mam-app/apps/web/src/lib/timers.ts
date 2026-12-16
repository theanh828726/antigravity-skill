import type { CareLog } from '@mam/shared';
import type { FamilyStore } from './store';

/** Trạng thái bên đang bú (chỉ lưu trên máy đang bấm giờ) */
interface Running {
  side: 'left' | 'right';
  since: number;
}
const key = (id: string) => `mam:timer:${id}`;
export function getRunning(id: string): Running | null {
  try {
    return JSON.parse(localStorage.getItem(key(id)) ?? 'null');
  } catch {
    return null;
  }
}
export function setRunning(id: string, r: Running | null) {
  if (r) localStorage.setItem(key(id), JSON.stringify(r));
  else localStorage.removeItem(key(id));
}

type Breast = Extract<CareLog, { type: 'breast' }>;

/** Tổng số giây đã bú (gồm cả đoạn đang chạy) */
export function breastSeconds(l: CareLog, now = Date.now()) {
  if (l.type !== 'breast') return 0;
  const r = getRunning(l.id);
  return l.data.left_sec + l.data.right_sec + (r ? Math.floor((now - r.since) / 1000) : 0);
}

function settle(l: Breast, now: number): Breast['data'] {
  const r = getRunning(l.id);
  if (!r) return l.data;
  const add = Math.floor((now - r.since) / 1000);
  return { ...l.data, [r.side === 'left' ? 'left_sec' : 'right_sec']: l.data[r.side === 'left' ? 'left_sec' : 'right_sec'] + add, last_side: r.side };
}

export async function startBreast(store: FamilyStore, l: Breast, side: 'left' | 'right') {
  setRunning(l.id, { side, since: Date.now() });
  await store.put('care_logs', { ...l, data: { ...l.data, last_side: side } });
}
export async function switchSide(store: FamilyStore, l: CareLog) {
  if (l.type !== 'breast') return;
  const now = Date.now();
  const r = getRunning(l.id);
  const data = settle(l, now);
  const next = r?.side === 'left' ? 'right' : 'left';
  setRunning(l.id, { side: next, since: now });
  await store.put('care_logs', { ...l, data: { ...data, last_side: next } });
}
export async function stopBreast(store: FamilyStore, l: CareLog) {
  if (l.type !== 'breast') return;
  const now = Date.now();
  const data = settle(l, now);
  setRunning(l.id, null);
  await store.put('care_logs', { ...l, data, ended_at: new Date(now).toISOString() });
}
