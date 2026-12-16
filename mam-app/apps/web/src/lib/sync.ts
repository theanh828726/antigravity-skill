import { ApiError, api } from './api';
import type { FamilyStore, PullResult } from './store';

export interface SyncStatus {
  online: boolean;
  syncing: boolean;
  pending: number;
  lastSync: number | null;
  error: string | null;
}

/** Đồng bộ hai chiều: đẩy hàng đợi → kéo thay đổi; tự chạy lại khi có mạng, khi app hiện lại, khi có tín hiệu SSE */
export class SyncEngine {
  status: SyncStatus = { online: navigator.onLine, syncing: false, pending: 0, lastSync: null, error: null };
  private listeners = new Set<() => void>();
  private running = false;
  private again = false;
  private backoff = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private interval: ReturnType<typeof setInterval> | null = null;
  private es: EventSource | null = null;
  private debounce: ReturnType<typeof setTimeout> | null = null;
  private forceFull = false;
  onRejected: (messages: string[]) => void = () => {};

  constructor(private store: FamilyStore) {
    this.status.pending = store.pendingCount();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  private set(p: Partial<SyncStatus>) {
    this.status = { ...this.status, ...p, pending: this.store.pendingCount() };
    this.listeners.forEach((fn) => fn());
  }

  private onOnline = () => {
    this.set({ online: true });
    this.backoff = 0;
    void this.run();
  };
  private onOffline = () => this.set({ online: false });
  private onVisible = () => document.visibilityState === 'visible' && void this.run();
  private onLocal = () => {
    this.set({});
    if (this.debounce) clearTimeout(this.debounce);
    this.debounce = setTimeout(() => void this.run(), 300);
  };

  start() {
    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('mam:local-change', this.onLocal);
    this.interval = setInterval(() => void this.run(), 60_000);
    this.openEvents();
    void this.run();
  }

  stop() {
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('offline', this.onOffline);
    document.removeEventListener('visibilitychange', this.onVisible);
    window.removeEventListener('mam:local-change', this.onLocal);
    if (this.interval) clearInterval(this.interval);
    if (this.timer) clearTimeout(this.timer);
    if (this.debounce) clearTimeout(this.debounce);
    this.es?.close();
  }

  private openEvents() {
    this.es?.close();
    this.es = new EventSource(`/api/events?familyId=${this.store.familyId}`);
    this.es.addEventListener('changed', () => void this.run());
  }

  /** Chạy một vòng đồng bộ; nếu đang chạy thì xếp thêm một vòng sau */
  async run(): Promise<void> {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    this.set({ syncing: true });
    try {
      for (let guard = 0; guard < 10 && this.store.pendingCount(); guard++) {
        const batch = this.store.takeOutbox();
        const res = await api.post<{ applied: string[]; rejected: { id: string; message_vi: string }[] }>('/api/sync/push', {
          familyId: this.store.familyId,
          changes: batch.map((b) => ({ entity: b.entity, record: b.record })),
        });
        await this.store.ack(batch);
        if (res.rejected.length) {
          this.forceFull = true;
          this.onRejected([...new Set(res.rejected.map((r) => r.message_vi))]);
        }
      }
      const since = this.forceFull || !this.store.since ? '' : `&since=${encodeURIComponent(this.store.since)}`;
      const pulled = await api.get<PullResult>(`/api/sync/pull?familyId=${this.store.familyId}${since}`);
      this.forceFull = false;
      await this.store.applyRemote(pulled);
      this.backoff = 0;
      this.set({ online: true, lastSync: Date.now(), error: null });
    } catch (e) {
      const offline = e instanceof ApiError && e.offline;
      this.set({ online: offline ? false : this.status.online, error: offline ? null : e instanceof Error ? e.message : 'Lỗi đồng bộ' });
      if (e instanceof ApiError && e.status === 403) this.forceFull = true;
      // Thử lại với độ trễ tăng dần (tối đa 60 giây)
      this.backoff = Math.min(60_000, this.backoff ? this.backoff * 2 : 2000);
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.run(), this.backoff);
    } finally {
      this.running = false;
      this.set({ syncing: false });
      if (this.again) {
        this.again = false;
        void this.run();
      }
    }
  }
}
