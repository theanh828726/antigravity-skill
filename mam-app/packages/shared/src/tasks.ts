import type { CareTask, TaskTemplate } from './schemas';
import { shiftOf } from './shifts';
import { sha1 } from './sha1';
import { addDays } from './time';

/** Namespace cố định cho id việc sinh từ mẫu */
export const TASK_NAMESPACE = 'c0f1d3a2-5b7e-4c9d-8e1f-2a3b4c5d6e7f';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** UUID v5 (RFC 4122) */
export function uuidV5(name: string, namespace: string): string {
  const ns = namespace.replace(/-/g, '').match(/../g)!.map((h) => parseInt(h, 16));
  const nameBytes = new TextEncoder().encode(name);
  const buf = new Uint8Array(16 + nameBytes.length);
  buf.set(ns);
  buf.set(nameBytes, 16);
  const h = sha1(buf).slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const s = hex(h);
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

export const taskIdFor = (templateId: string, date: string) => uuidV5(`${templateId}/${date}`, TASK_NAMESPACE);

export type CareTaskDraft = Pick<CareTask, 'id' | 'family_id' | 'child_id' | 'date' | 'time' | 'shift' | 'type' | 'title' | 'assignee_id' | 'template_id'>;

/** Sinh việc cho `days` ngày từ `fromDate` theo các mẫu lặp lại hằng ngày */
export function expandTemplates(templates: TaskTemplate[], fromDate: string, days: number): CareTaskDraft[] {
  const out: CareTaskDraft[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(fromDate, i);
    for (const t of templates) {
      if (t.deleted_at || !t.active || t.repeat !== 'daily' || date < t.start_date) continue;
      out.push({
        id: taskIdFor(t.id, date),
        family_id: t.family_id,
        child_id: t.child_id,
        date,
        time: t.time_of_day,
        shift: shiftOf(t.time_of_day),
        type: t.type,
        title: t.title,
        assignee_id: t.assignee_id,
        template_id: t.id,
      });
    }
  }
  return out;
}
