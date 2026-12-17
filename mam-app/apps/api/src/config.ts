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

export interface ProdConfigInput {
  databaseUrl: string;
  webUrl: string;
  vapidPublic: string;
  vapidPrivate: string;
  /** LOCAL_PREVIEW=1: xem thử trên máy cá nhân (http://localhost, không thông báo đẩy) */
  localPreview: boolean;
}

const isLocalhost = (url: string) => {
  try {
    return ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
};

/** Liệt kê điểm chưa an toàn của cấu hình production (rỗng = an toàn) */
export function productionConfigProblems(c: ProdConfigInput): string[] {
  const problems: string[] = [];
  if (!c.databaseUrl) problems.push('Thiếu DATABASE_URL');
  if (c.databaseUrl.includes('mam_dev')) problems.push('DATABASE_URL đang dùng mật khẩu mẫu mam_dev');
  const preview = c.localPreview && isLocalhost(c.webUrl);
  if (c.localPreview && !preview) problems.push('LOCAL_PREVIEW chỉ dùng với WEB_URL http://localhost');
  if (preview) return problems;
  if (!c.webUrl.startsWith('https://')) problems.push('WEB_URL phải là https:// (PWA bắt buộc HTTPS)');
  if (!c.vapidPublic || !c.vapidPrivate) problems.push('Thiếu VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (chạy: npm run vapid -w apps/api)');
  return problems;
}

/** Từ chối chạy production với cấu hình không an toàn */
export function assertProductionConfig() {
  if (!isProd) return;
  const problems = productionConfigProblems({
    databaseUrl: config.databaseUrl,
    webUrl: config.webUrl,
    vapidPublic: config.vapid.publicKey,
    vapidPrivate: config.vapid.privateKey,
    localPreview: process.env.LOCAL_PREVIEW === '1',
  });
  if (problems.length) {
    console.error('\nCấu hình production chưa an toàn:\n - ' + problems.join('\n - ') + '\n');
    process.exit(1);
  }
  if (process.env.LOCAL_PREVIEW === '1') console.log('Chế độ xem thử trên máy (LOCAL_PREVIEW): thông báo đẩy tắt.');
}
