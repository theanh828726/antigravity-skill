import type { VaccineStatus } from '@mam/shared';

export const STATUS_TONE: Record<VaccineStatus, 'muted' | 'leaf' | 'amber' | 'danger' | 'clay'> = {
  done: 'leaf',
  skipped: 'muted',
  overdue: 'danger',
  due: 'amber',
  upcoming: 'muted',
};
