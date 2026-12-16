import { openDB, type IDBPDatabase } from 'idb';
import type { Child, CareLog, CareTask, ChildVaccination, EntityName, Member, TaskTemplate } from '@mam/shared';

export interface EntityMap {
  children: Child;
  care_logs: CareLog;
  task_templates: TaskTemplate;
  care_tasks: CareTask;
  child_vaccinations: ChildVaccination;
}
export const ENTITY_LIST: EntityName[] = ['children', 'care_logs', 'task_templates', 'care_tasks', 'child_vaccinations'];

interface OutboxItem {
  key: string; // `${entity}:${id}`
  entity: EntityName;
  record: any;
  v: number;
}
export interface PullResult {
  now: string;
  full: boolean;
  family: { id: string; name: string } | null;
  members: Member[];
  children: any[];
  care_logs: any[];
  task_templates: any[];
  care_tasks: any[];
  child_vaccinations: any[];
}

/**
 * Kho dữ liệu offline của một gia đình: đọc/ghi trong bộ nhớ, lưu bền vào IndexedDB,
 * thay đổi cục bộ vào hàng đợi outbox để đồng bộ lên server.
 */
export class FamilyStore {
  private data = Object.fromEntries(ENTITY_LIST.map((e) => [e, new Map<string, any>()])) as Record<EntityName, Map<string, any>>;
  private outbox = new Map<string, OutboxItem>();
  private listeners = new Set<() => void>();
  private seq = 0;
  version = 0;
  members: Member[] = [];
  familyName = '';
  since: string | null = null;

  private constructor(public familyId: string, private db: IDBPDatabase) {}

  static async open(familyId: string) {
    const db = await openDB(`mam-${familyId}`, 1, {
      upgrade(d) {
        for (const e of ENTITY_LIST) d.createObjectStore(e, { keyPath: 'id' });
        d.createObjectStore('outbox', { keyPath: 'key' });
        d.createObjectStore('meta');
      },
    });
    const s = new FamilyStore(familyId, db);
    for (const e of ENTITY_LIST) for (const r of await db.getAll(e)) s.data[e].set(r.id, r);
    for (const o of (await db.getAll('outbox')) as OutboxItem[]) s.outbox.set(o.key, o);
    s.members = (await db.get('meta', 'members')) ?? [];
    s.familyName = (await db.get('meta', 'familyName')) ?? '';
    s.since = (await db.get('meta', 'since')) ?? null;
    return s;
  }

  close() {
    this.db.close();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  private emit() {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }

  all<E extends EntityName>(entity: E): EntityMap[E][] {
    return [...this.data[entity].values()].filter((r) => !r.deleted_at);
  }
  get<E extends EntityName>(entity: E, id: string): EntityMap[E] | undefined {
    return this.data[entity].get(id);
  }

  /** Ghi cục bộ + đưa vào hàng đợi đồng bộ */
  async put<E extends EntityName>(entity: E, record: EntityMap[E]) {
    const prev = this.data[entity].get(record.id);
    const merged = { ...prev, ...record };
    this.data[entity].set(record.id, merged);
    const item: OutboxItem = { key: `${entity}:${record.id}`, entity, record: merged, v: ++this.seq + Date.now() };
    this.outbox.set(item.key, item);
    this.emit();
    const tx = this.db.transaction([entity, 'outbox'], 'readwrite');
    await Promise.all([tx.objectStore(entity).put(merged), tx.objectStore('outbox').put(item), tx.done]);
    window.dispatchEvent(new CustomEvent('mam:local-change'));
  }

  async remove<E extends EntityName>(entity: E, id: string) {
    const r = this.data[entity].get(id);
    if (r) await this.put(entity, { ...r, deleted_at: new Date().toISOString() });
  }

  pendingCount() {
    return this.outbox.size;
  }
  takeOutbox(max = 200) {
    return [...this.outbox.values()].sort((a, b) => a.v - b.v).slice(0, max);
  }
  /** Bỏ khỏi hàng đợi những mục đã gửi, nếu chưa bị sửa tiếp trong lúc gửi */
  async ack(sent: OutboxItem[]) {
    const done = sent.filter((s) => this.outbox.get(s.key)?.v === s.v);
    done.forEach((s) => this.outbox.delete(s.key));
    const tx = this.db.transaction('outbox', 'readwrite');
    await Promise.all([...done.map((s) => tx.store.delete(s.key)), tx.done]);
    this.emit();
  }

  /** Áp dữ liệu kéo về; bản ghi còn trong hàng đợi (chưa gửi) được giữ bản cục bộ */
  async applyRemote(res: PullResult) {
    const tx = this.db.transaction([...ENTITY_LIST, 'meta'], 'readwrite');
    const writes: Promise<unknown>[] = [];
    for (const e of ENTITY_LIST) {
      const rows = (res as any)[e] as any[];
      if (res.full) {
        const keep = new Map<string, any>();
        for (const o of this.outbox.values()) if (o.entity === e) keep.set(o.record.id, o.record);
        this.data[e] = new Map(rows.map((r) => [r.id, r]));
        keep.forEach((r, id) => this.data[e].set(id, r));
        writes.push(tx.objectStore(e).clear());
        for (const r of this.data[e].values()) writes.push(tx.objectStore(e).put(r));
      } else {
        for (const r of rows) {
          if (this.outbox.has(`${e}:${r.id}`)) continue;
          this.data[e].set(r.id, r);
          writes.push(tx.objectStore(e).put(r));
        }
      }
    }
    this.members = res.members;
    this.familyName = res.family?.name ?? this.familyName;
    this.since = res.now;
    writes.push(tx.objectStore('meta').put(res.members, 'members'), tx.objectStore('meta').put(this.familyName, 'familyName'), tx.objectStore('meta').put(res.now, 'since'));
    await Promise.all([...writes, tx.done]);
    this.emit();
  }
}
