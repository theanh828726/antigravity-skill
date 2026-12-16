import { ageGroup } from './age';
import type { ChildVaccination } from './schemas';
import { daysBetween } from './time';

/**
 * Sổ tiêm chủng điện tử: chỉ gồm các mũi bố mẹ nhập từ sổ tiêm của bé
 * (đã tiêm, lịch hẹn, bỏ qua). Mầm không tự sinh lịch tiêm.
 */
export type VaccineStatus = 'done' | 'skipped' | 'overdue' | 'due' | 'upcoming';
export const VACCINE_STATUS_LABEL: Record<VaccineStatus, string> = {
  done: 'Đã tiêm', skipped: 'Bỏ qua', overdue: 'Quá hẹn', due: 'Sắp đến hẹn', upcoming: 'Đã hẹn',
};

export interface VaccineItem {
  key: string;
  title: string;
  /** Mốc tuổi của bé tại ngày tiêm / ngày hẹn, ví dụ "Sơ sinh", "2 tháng" */
  group: string;
  /** Ngày tiêm (đã tiêm) hoặc ngày hẹn */
  date: string;
  status: VaccineStatus;
  record: ChildVaccination;
}

/** Số ngày trước ngày hẹn được tính là "Sắp đến hẹn" */
export const DUE_SOON_DAYS = 7;

function statusOf(r: ChildVaccination, date: string, today: string): VaccineStatus {
  if (r.status === 'done') return 'done';
  if (r.status === 'skipped') return 'skipped';
  const d = daysBetween(today, date);
  if (d < 0) return 'overdue';
  if (d <= DUE_SOON_DAYS) return 'due';
  return 'upcoming';
}

export function buildVaccineBook(birth: string, records: ChildVaccination[], today: string): VaccineItem[] {
  return records
    .filter((r) => !r.deleted_at)
    .map((r) => {
      const date = (r.status === 'done' && r.given_at) || r.due_date || r.given_at || today;
      return { key: r.id, title: r.name, group: ageGroup(birth, date), date, status: statusOf(r, date, today), record: r };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'vi'));
}

/** Mũi cần chú ý: quá hẹn hoặc sắp đến hẹn */
export const vaccineAttention = (items: VaccineItem[]) => items.filter((i) => i.status === 'overdue' || i.status === 'due');

/** Gợi ý tên vắc xin thường gặp trong sổ tiêm (chỉ để gõ nhanh, có thể nhập tên khác) */
export const VACCINE_NAME_SUGGESTIONS = [
  'Viêm gan B sơ sinh',
  'Lao (BCG)',
  '5 trong 1',
  '6 trong 1',
  'Bại liệt uống (OPV)',
  'Bại liệt tiêm (IPV)',
  'Rota',
  'Phế cầu',
  'Cúm',
  'Sởi',
  'Sởi – Rubella (MR)',
  'Sởi – Quai bị – Rubella (MMR)',
  'Thuỷ đậu',
  'Viêm não Nhật Bản',
  'Viêm gan A',
  'Não mô cầu',
  'Bạch hầu – Ho gà – Uốn ván (DPT)',
  'Thương hàn',
];
