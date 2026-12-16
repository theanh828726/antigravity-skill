import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';
const webUrl = (process.env.WEB_URL ?? 'http://localhost:5174').replace(/\/$/, '');

export const config = {
  isProd,
  databaseUrl: process.env.DATABASE_URL ?? (isProd ? '' : 'postgres://mam:mam_dev@localhost:5432/mam'),
  port: Number(process.env.PORT ?? 4100),
  webUrl,
  secureCookies: isProd && webUrl.startsWith('https://'),
  sessionDays: 90,
  inviteDays: 7,
  rateLimitPerMinute: Number(process.env.RATE_LIMIT_PER_MINUTE ?? 600),
  vapid: {
    publicKey: process.env.VAPID_PUBLIC_KEY ?? '',
    privateKey: process.env.VAPID_PRIVATE_KEY ?? '',
    subject: process.env.VAPID_SUBJECT ?? 'mailto:admin@example.com',
  },
  /** Bật bộ lập lịch gửi thông báo (tắt trong test) */
  scheduler: process.env.SCHEDULER !== 'off',
  webDist: process.env.WEB_DIST ?? '',
};

/** Từ chối chạy production với cấu hình không an toàn */
export function assertProductionConfig() {
  if (!isProd) return;
  const problems: string[] = [];
  if (!config.databaseUrl) problems.push('Thiếu DATABASE_URL');
  if (config.databaseUrl.includes('mam_dev')) problems.push('DATABASE_URL đang dùng mật khẩu mẫu mam_dev');
  if (!config.webUrl.startsWith('https://')) problems.push('WEB_URL phải là https:// (PWA bắt buộc HTTPS)');
  if (!config.vapid.publicKey || !config.vapid.privateKey) problems.push('Thiếu VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (chạy: npm run vapid -w apps/api)');
  if (problems.length) {
    console.error('\nCấu hình production chưa an toàn:\n - ' + problems.join('\n - ') + '\n');
    process.exit(1);
  }
}
