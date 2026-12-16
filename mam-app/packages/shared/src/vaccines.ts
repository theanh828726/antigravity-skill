import { ageGroup } from './age';
import type { ChildVaccination } from './schemas';
import { TCMR_SCHEDULE } from './vaccineSchedule';
import { addDays, daysBetween } from './time';

export interface VaccineDose {
  /** Mã ổn định, lưu trong child_vaccinations.schedule_code */
  code: string;
  /** Nhóm mốc tuổi hiển thị, ví dụ "Sơ sinh", "2 tháng" */
  group: string;
  /** Bệnh phòng ngừa */
  disease: string;
  /** Tên vắc xin theo chương trình */
  vaccine: string;
  doseNo: number;
  /** Tuổi khuyến nghị tính theo ngày kể từ ngày sinh */
  recommendedAgeDays: number;
  /** Mũi phụ thuộc mũi trước: tính từ ngày tiêm thực tế của mũi `code` + minDays (nếu muộn hơn tuổi khuyến nghị) */
  after?: { code: string; minDays: number };
  /** Số ngày sau ngày dự kiến vẫn tính là "Đến hạn" trước khi thành "Quá hạn" (mặc định 0) */
  graceDays?: number;
  /** Ghi chú hiển thị (tiêm bù, giới hạn tuổi…) */
  note?: string;
  /** Nguồn tham chiếu */
  source: string;
}

export type VaccineStatus = 'done' | 'skipped' | 'overdue' | 'due' | 'upcoming';
export const VACCINE_STATUS_LABEL: Record<VaccineStatus, string> = {
  done: 'Đã tiêm', skipped: 'Bỏ qua', overdue: 'Quá hạn', due: 'Đến hạn', upcoming: 'Chưa đến',
};

export interface PlanItem {
  /** schedule code, hoặc id bản ghi với mũi tự thêm */
  key: string;
  scheduleCode: string | null;
  title: string;
  subtitle: string | null;
  group: string;
  dueDate: string;
  status: VaccineStatus;
  dose: VaccineDose | null;
  record: ChildVaccination | null;
}

/** Số ngày trước hạn được tính là "Đến hạn" */
export const DUE_SOON_DAYS = 7;

function statusOf(rec: ChildVaccination | null, dueDate: string, today: string, graceDays = 0): VaccineStatus {
  if (rec?.status === 'done') return 'done';
  if (rec?.status === 'skipped') return 'skipped';
  const d = daysBetween(today, dueDate);
  if (d < -graceDays) return 'overdue';
  if (d <= DUE_SOON_DAYS) return 'due';
  return 'upcoming';
}

/**
 * Kế hoạch tiêm của một bé: lịch chương trình + mũi tự thêm, sắp theo ngày.
 * Ưu tiên: ngày hẹn bố mẹ chỉnh (due_date) > tính từ ngày tiêm thực tế của mũi trước > tuổi khuyến nghị.
 */
export function buildVaccinePlan(birth: string, records: ChildVaccination[], today: string, schedule: VaccineDose[] = TCMR_SCHEDULE): PlanItem[] {
  const live = records.filter((r) => !r.deleted_at);
  const byCode = new Map(live.filter((r) => r.schedule_code).map((r) => [r.schedule_code!, r]));
  const due = new Map<string, string>();
  const items: PlanItem[] = [];

  for (const dose of schedule) {
    const rec = byCode.get(dose.code) ?? null;
    let dueDate = addDays(birth, dose.recommendedAgeDays);
    if (dose.after) {
      const prev = byCode.get(dose.after.code);
      const prevDate = prev?.status === 'done' && prev.given_at ? prev.given_at : due.get(dose.after.code);
      if (prevDate) {
        const fromPrev = addDays(prevDate, dose.after.minDays);
        if (fromPrev > dueDate || prev?.status === 'done') dueDate = fromPrev > dueDate ? fromPrev : dueDate;
      }
    }
    if (rec?.due_date) dueDate = rec.due_date;
    due.set(dose.code, rec?.status === 'done' && rec.given_at ? rec.given_at : dueDate);
    items.push({
      key: dose.code,
      scheduleCode: dose.code,
      title: `${dose.vaccine}${dose.doseNo ? ` — mũi ${dose.doseNo}` : ''}`,
      subtitle: dose.disease,
      group: dose.group,
      dueDate: rec?.status === 'done' && rec.given_at ? rec.given_at : dueDate,
      status: statusOf(rec, dueDate, today, rec?.due_date ? 0 : dose.graceDays),
      dose,
      record: rec,
    });
  }

  for (const rec of live.filter((r) => !r.schedule_code)) {
    const dueDate = (rec.status === 'done' && rec.given_at) || rec.due_date || rec.given_at!;
    items.push({
      key: rec.id,
      scheduleCode: null,
      title: rec.name ?? 'Mũi tiêm',
      subtitle: 'Mũi tự thêm (dịch vụ)',
      group: ageGroup(birth, dueDate),
      dueDate,
      status: statusOf(rec, dueDate, today),
      dose: null,
      record: rec,
    });
  }

  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Các mũi cần chú ý (quá hạn hoặc đến hạn trong 7 ngày) */
export const attentionItems = (plan: PlanItem[]) => plan.filter((i) => i.status === 'overdue' || i.status === 'due');
