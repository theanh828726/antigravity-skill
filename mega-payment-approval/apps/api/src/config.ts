import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';
const env = (k: string, dev: string) => process.env[k] ?? (isProd ? '' : dev);

const webUrl = (process.env.WEB_URL ?? process.env.WEB_ORIGIN ?? 'http://localhost:5173').replace(/\/$/, '');

export const config = {
  databaseUrl: env('DATABASE_URL', 'postgres://mega:mega_dev@localhost:5432/mega_payment'),
  jwtSecret: env('JWT_SECRET', 'dev-secret-change-me'),
  port: Number(process.env.PORT ?? 4000),
  uploadDir: process.env.UPLOAD_DIR ?? './uploads',
  webOrigin: (process.env.WEB_ORIGIN ?? webUrl).replace(/\/$/, ''),
  webUrl,
  isProd,
  /** Cookie đăng nhập chỉ gửi qua HTTPS khi triển khai thật */
  secureCookies: isProd && webUrl.startsWith('https://'),
  // SMTP: để trống SMTP_HOST thì email chỉ được ghi vào nhật ký (status 'logged')
  smtp: {
    host: process.env.SMTP_HOST ?? '',
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: process.env.SMTP_FROM ?? 'MEGA Payment <noreply@example.com>',
  },
  /** Trial mode: every outgoing email is delivered to this single address (subject shows the intended recipient) */
  mailRedirectTo: (process.env.MAIL_REDIRECT_TO ?? '').trim(),
  rateLimitPerMinute: Number(process.env.RATE_LIMIT_PER_MINUTE ?? 600),
  /** Sign-in requests per IP per minute. Kept generous because a whole office shares one public IP; wrong-password abuse is limited separately per IP+email. */
  loginRateLimit: Number(process.env.LOGIN_RATE_LIMIT ?? 120),
};

/** Từ chối khởi động production với cấu hình không an toàn. */
export function assertProductionConfig() {
  if (!isProd) return;
  const problems: string[] = [];
  if (!config.databaseUrl) problems.push('DATABASE_URL is required');
  if (config.databaseUrl.includes('mega_dev')) problems.push('DATABASE_URL still uses the demo database password');
  if (config.jwtSecret.length < 32) problems.push('JWT_SECRET must be at least 32 characters (generate one with: openssl rand -hex 32)');
  if (/dev-secret|change-me|changeme/i.test(config.jwtSecret)) problems.push('JWT_SECRET is a placeholder value');
  if (!/^https?:\/\//.test(config.webUrl)) problems.push('WEB_URL must be the public URL, e.g. https://pay.example.com');
  if (!config.webUrl.startsWith('https://') && process.env.ALLOW_INSECURE_HTTP !== 'true') {
    problems.push('WEB_URL must use https:// (set ALLOW_INSECURE_HTTP=true only for a private test network)');
  }
  if (problems.length) {
    console.error('\nUnsafe production configuration:\n - ' + problems.join('\n - ') + '\n');
    process.exit(1);
  }
}
