import { one, query } from './db.js';

export interface SlaSettings { enabled: boolean; approvalHours: number; repeatHours: number; escalateHours: number; accountingHours: number; sendFrom: number; sendTo: number; sundays: boolean }
export interface QuickSettings { enabled: boolean; validHours: number }

const DEFAULTS = {
  sla: { enabled: true, approvalHours: 24, repeatHours: 24, escalateHours: 72, accountingHours: 48, sendFrom: 8, sendTo: 18, sundays: false } as SlaSettings,
  quick: { enabled: true, validHours: 48 } as QuickSettings,
};

export async function getSetting<K extends keyof typeof DEFAULTS>(key: K): Promise<(typeof DEFAULTS)[K]> {
  const row = await one<{ value: any }>('SELECT value FROM app_settings WHERE key=$1', [key]);
  return { ...DEFAULTS[key], ...(row?.value ?? {}) };
}

export async function saveSetting(key: keyof typeof DEFAULTS, value: unknown, userId: number) {
  await query(
    `INSERT INTO app_settings (key, value, updated_by) VALUES ($1,$2,$3)
     ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_by=EXCLUDED.updated_by, updated_at=now()`,
    [key, JSON.stringify(value), userId],
  );
}
