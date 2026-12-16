import { describe, expect, it } from 'vitest';
import { expandTemplates, taskIdFor, uuidV5 } from '../src/tasks';
import type { TaskTemplate } from '../src/schemas';

const tpl = (over: Partial<TaskTemplate> = {}): TaskTemplate => ({
  id: '11111111-1111-4111-8111-111111111111', family_id: 'f', child_id: 'c', type: 'bottle', title: 'Bú bình',
  time_of_day: '07:00', assignee_id: 7, repeat: 'daily', active: true, start_date: '2026-12-15', deleted_at: null, ...over,
});

describe('uuidV5 / taskIdFor', () => {
  it('đúng chuẩn RFC 4122 (vector DNS "www.example.com")', () => {
    expect(uuidV5('www.example.com', '6ba7b810-9dad-11d1-80b4-00c04fd430c8')).toBe('2ed6657d-e927-568b-95e1-2665a8aea6a2');
  });
  it('ổn định với cùng template + ngày, khác khi khác ngày', () => {
    const a = taskIdFor(tpl().id, '2026-12-16');
    expect(taskIdFor(tpl().id, '2026-12-16')).toBe(a);
    expect(taskIdFor(tpl().id, '2026-12-17')).not.toBe(a);
  });
});

describe('expandTemplates', () => {
  it('sinh việc hằng ngày từ ngày bắt đầu, có ca', () => {
    const r = expandTemplates([tpl()], '2026-12-14', 3);
    expect(r.map((t) => t.date)).toEqual(['2026-12-15', '2026-12-16']);
    expect(r[0]).toMatchObject({ time: '07:00', shift: 'morning', assignee_id: 7, template_id: tpl().id, title: 'Bú bình' });
  });
  it('bỏ mẫu tắt, đã xoá hoặc không lặp lại', () => {
    expect(expandTemplates([tpl({ active: false }), tpl({ repeat: 'none' }), tpl({ deleted_at: '2026-12-16T00:00:00Z' })], '2026-12-16', 7)).toEqual([]);
  });
});
