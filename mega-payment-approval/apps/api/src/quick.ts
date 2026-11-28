import { createHash, randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import { config } from './config.js';
import { getSetting } from './settings.js';

type Db = Pick<PoolClient, 'query'>;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');

/** Create a one-time "quick approve" link for an approver on a pending step. Returns '' when the feature is off. */
export async function createQuickLink(db: Db, o: { requestId: number; stepId: number; userId: number }): Promise<string> {
  const s = await getSetting('quick');
  if (!s.enabled) return '';
  const token = randomBytes(32).toString('base64url');
  await db.query(
    `INSERT INTO quick_tokens (token_hash, request_id, step_id, user_id, expires_at) VALUES ($1,$2,$3,$4, now() + ($5 || ' hours')::interval)`,
    [hash(token), o.requestId, o.stepId, o.userId, String(s.validHours)],
  );
  return `${config.webUrl}/q/${token}`;
}

export type QuickState =
  | { ok: true; tokenId: number; requestId: number; stepId: number; userId: number; expiresAt: string }
  | { ok: false; reason: 'invalid' | 'expired' | 'used' | 'closed' };

/** Resolve a token: valid only if unused, unexpired and its step is still the request's pending step. */
export async function resolveQuickToken(db: Db, token: string): Promise<QuickState> {
  if (!/^[A-Za-z0-9_-]{30,64}$/.test(token)) return { ok: false, reason: 'invalid' };
  const r = (await db.query(
    `SELECT qt.*, rs.status AS step_status, pr.status AS request_status, pr.round AS request_round, rs.round AS step_round
       FROM quick_tokens qt JOIN request_steps rs ON rs.id=qt.step_id JOIN payment_requests pr ON pr.id=qt.request_id
      WHERE qt.token_hash=$1`, [hash(token)])).rows[0];
  if (!r) return { ok: false, reason: 'invalid' };
  if (r.used_at) return { ok: false, reason: 'used' };
  if (new Date(r.expires_at) < new Date()) return { ok: false, reason: 'expired' };
  if (r.step_status !== 'pending' || r.request_status !== 'pending' || r.request_round !== r.step_round) return { ok: false, reason: 'closed' };
  return { ok: true, tokenId: r.id, requestId: r.request_id, stepId: r.step_id, userId: r.user_id, expiresAt: r.expires_at };
}
