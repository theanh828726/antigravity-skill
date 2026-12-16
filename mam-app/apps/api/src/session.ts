import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config';
import { one, query } from './db';
import { E } from './errors';
import { newToken, sha256 } from './security';

export const COOKIE = 'mam_sid';
export interface SessionUser {
  id: number;
  email: string;
  name: string;
}
declare module 'fastify' {
  interface FastifyRequest {
    user?: SessionUser;
  }
}

const cookieOpts = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: config.secureCookies,
  path: '/',
  maxAge: config.sessionDays * 86400,
});

export async function startSession(reply: FastifyReply, userId: number) {
  const token = newToken();
  await query(`INSERT INTO sessions(id_hash, user_id, expires_at) VALUES ($1, $2, now() + ($3 || ' days')::interval)`, [sha256(token), userId, String(config.sessionDays)]);
  reply.setCookie(COOKIE, token, cookieOpts());
}

export async function endSession(req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies[COOKIE];
  if (token) await query('DELETE FROM sessions WHERE id_hash=$1', [sha256(token)]);
  reply.clearCookie(COOKIE, { path: '/' });
}

/** preHandler: yêu cầu đăng nhập; gia hạn phiên khi còn dưới 80 ngày */
export async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies[COOKIE];
  if (!token) throw E.unauthorized();
  const row = await one<SessionUser & { expires_at: string }>(
    `SELECT u.id, u.email, u.name, s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.id_hash=$1 AND s.expires_at > now()`,
    [sha256(token)],
  );
  if (!row) {
    reply.clearCookie(COOKIE, { path: '/' });
    throw E.unauthorized();
  }
  if (new Date(row.expires_at).getTime() - Date.now() < (config.sessionDays - 10) * 86400_000) {
    await query(`UPDATE sessions SET expires_at = now() + ($2 || ' days')::interval WHERE id_hash=$1`, [sha256(token), String(config.sessionDays)]);
    reply.setCookie(COOKIE, token, cookieOpts());
  }
  req.user = { id: row.id, email: row.email, name: row.name };
}
