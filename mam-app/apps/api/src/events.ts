import type { FastifyInstance } from 'fastify';
import { requireMember } from './permissions';
import { requireUser } from './session';

type Listener = () => void;

/** Kênh báo thay đổi theo gia đình (một instance API) */
class FamilyBus {
  private listeners = new Map<string, Set<Listener>>();
  on(familyId: string, fn: Listener) {
    if (!this.listeners.has(familyId)) this.listeners.set(familyId, new Set());
    this.listeners.get(familyId)!.add(fn);
    return () => {
      const s = this.listeners.get(familyId);
      s?.delete(fn);
      if (s && !s.size) this.listeners.delete(familyId);
    };
  }
  emit(familyId: string) {
    this.listeners.get(familyId)?.forEach((fn) => fn());
  }
}
export const bus = new FamilyBus();

export async function eventRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { familyId: string } }>('/api/events', { preHandler: requireUser, config: { rateLimit: false } }, async (req, reply) => {
    await requireMember(req.user!.id, req.query.familyId);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 5000\n\nevent: ready\ndata: {}\n\n');
    let pending: NodeJS.Timeout | null = null;
    // Gom nhiều thay đổi liên tiếp thành một tín hiệu
    const off = bus.on(req.query.familyId, () => {
      if (pending) return;
      pending = setTimeout(() => {
        pending = null;
        res.write(`event: changed\ndata: ${Date.now()}\n\n`);
      }, 150);
    });
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.raw.on('close', () => {
      off();
      clearInterval(ping);
      if (pending) clearTimeout(pending);
    });
  });
}
