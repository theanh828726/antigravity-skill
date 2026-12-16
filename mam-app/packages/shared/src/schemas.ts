import { z } from 'zod';

// Thông báo lỗi mặc định bằng tiếng Việt
z.config(z.locales.vi());

const uuid = z.uuid();
const isoTime = z.iso.datetime({ offset: true });
const date = z.iso.date();
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ phải dạng HH:MM');
const nullableText = (max: number) => z.string().trim().max(max).nullable().default(null);
/** Trường do server gán: có thể có khi kéo về, bị bỏ qua khi đẩy lên */
const serverFields = {
  created_by: z.number().int().optional(),
  updated_at: z.string().optional(),
  deleted_at: z.string().nullable().default(null),
};

export const LOG_TYPES = ['bottle', 'breast', 'sleep', 'diaper', 'pump', 'growth'] as const;
export type LogType = (typeof LOG_TYPES)[number];
export const LOG_LABEL: Record<LogType, string> = {
  bottle: 'Bú bình', breast: 'Bú mẹ', sleep: 'Giấc ngủ', diaper: 'Thay tã', pump: 'Hút sữa', growth: 'Tăng trưởng',
};

export const TASK_TYPES = ['bottle', 'breast', 'sleep', 'diaper', 'pump', 'bath', 'tummy', 'medicine', 'other'] as const;
export type TaskType = (typeof TASK_TYPES)[number];
export const TASK_LABEL: Record<TaskType, string> = {
  bottle: 'Bú bình', breast: 'Bú mẹ', sleep: 'Cho bé ngủ', diaper: 'Thay tã', pump: 'Hút sữa',
  bath: 'Tắm', tummy: 'Nằm sấp', medicine: 'Uống thuốc', other: 'Việc khác',
};
/** Loại việc khi "Đã làm" thì mở bảng ghi nhật ký tương ứng */
export const TASK_LOGS: Partial<Record<TaskType, LogType>> = { bottle: 'bottle', breast: 'breast', sleep: 'sleep', diaper: 'diaper', pump: 'pump' };

const logBase = {
  id: uuid,
  child_id: uuid,
  started_at: isoTime,
  ended_at: isoTime.nullable().default(null),
  note: nullableText(500),
  ...serverFields,
};
const ml = z.number().int().min(0, 'Số ml không được âm').max(1000, 'Số ml quá lớn');
const secs = z.number().int().min(0).max(4 * 3600);

export const CareLogSchema = z
  .discriminatedUnion('type', [
    z.object({ ...logBase, type: z.literal('bottle'), data: z.object({ ml: z.number().int().min(1, 'Số ml phải lớn hơn 0').max(1000, 'Số ml quá lớn'), milk: z.enum(['formula', 'breastmilk']) }) }),
    z.object({ ...logBase, type: z.literal('breast'), data: z.object({ left_sec: secs, right_sec: secs, last_side: z.enum(['left', 'right']).nullable().default(null) }) }),
    z.object({ ...logBase, type: z.literal('sleep'), data: z.object({}) }),
    z.object({ ...logBase, type: z.literal('diaper'), data: z.object({ wet: z.boolean(), dirty: z.boolean() }).refine((d) => d.wet || d.dirty, 'Chọn ướt hoặc bẩn') }),
    z.object({ ...logBase, type: z.literal('pump'), data: z.object({ ml_left: ml, ml_right: ml }) }),
    z.object({
      ...logBase,
      type: z.literal('growth'),
      data: z
        .object({
          weight_g: z.number().int().min(300).max(60000).optional(),
          height_mm: z.number().int().min(200).max(1800).optional(),
          head_mm: z.number().int().min(200).max(700).optional(),
        })
        .refine((d) => d.weight_g || d.height_mm || d.head_mm, 'Nhập ít nhất một số đo'),
    }),
  ])
  .refine((l) => !l.ended_at || new Date(l.ended_at) >= new Date(l.started_at), { message: 'Giờ kết thúc phải sau giờ bắt đầu', path: ['ended_at'] });
export type CareLog = z.infer<typeof CareLogSchema>;

/** Nhóm máu ABO + Rh, ghi theo giấy chứng sinh / kết quả xét nghiệm */
export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodType = (typeof BLOOD_TYPES)[number];
export const BLOOD_TYPE_LABEL: Record<BloodType, string> = Object.fromEntries(
  BLOOD_TYPES.map((b) => [b, `${b.slice(0, -1)} Rh${b.slice(-1)}`]),
) as Record<BloodType, string>;

export const ChildSchema = z.object({
  id: uuid,
  family_id: uuid,
  name: z.string().trim().min(1, 'Nhập tên bé').max(60),
  birth_date: date,
  sex: z.enum(['male', 'female']).nullable().default(null),
  birth_weight_g: z.number().int().min(300).max(7000).nullable().default(null),
  birth_length_mm: z.number().int().min(200, 'Chiều dài lúc sinh nên trong khoảng 20–65 cm').max(650, 'Chiều dài lúc sinh nên trong khoảng 20–65 cm').nullable().default(null),
  blood_type: z.enum(BLOOD_TYPES).nullable().default(null),
  allergies: z
    .string()
    .trim()
    .max(300, 'Ghi dị ứng tối đa 300 ký tự')
    .transform((v) => v || null)
    .nullable()
    .default(null),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#4E8B57'),
  ...serverFields,
});
export type Child = z.infer<typeof ChildSchema>;

export const TaskTemplateSchema = z.object({
  id: uuid,
  family_id: uuid,
  child_id: uuid,
  type: z.enum(TASK_TYPES),
  title: z.string().trim().min(1).max(80),
  time_of_day: hhmm,
  assignee_id: z.number().int().nullable().default(null),
  repeat: z.enum(['daily', 'none']),
  active: z.boolean().default(true),
  start_date: date,
  ...serverFields,
});
export type TaskTemplate = z.infer<typeof TaskTemplateSchema>;

export const CareTaskSchema = z.object({
  id: uuid,
  family_id: uuid,
  child_id: uuid,
  date,
  time: hhmm,
  shift: z.enum(['morning', 'afternoon', 'evening', 'night']),
  type: z.enum(TASK_TYPES),
  title: z.string().trim().min(1).max(80),
  assignee_id: z.number().int().nullable().default(null),
  template_id: uuid.nullable().default(null),
  done_at: isoTime.nullable().default(null),
  done_by: z.number().int().nullable().default(null),
  log_id: uuid.nullable().default(null),
  note: nullableText(300),
  ...serverFields,
});
export type CareTask = z.infer<typeof CareTaskSchema>;

export const ReactionSchema = z.object({
  temp_c: z.number().min(34).max(43).nullable().default(null),
  swelling: z.boolean().default(false),
  fussy: z.boolean().default(false),
  other: nullableText(300),
  noted_at: isoTime,
});
export type Reaction = z.infer<typeof ReactionSchema>;

export const ChildVaccinationSchema = z
  .object({
    id: uuid,
    child_id: uuid,
    name: z.string({ error: 'Nhập tên mũi tiêm' }).trim().min(1, 'Nhập tên mũi tiêm').max(120),
    due_date: date.nullable().default(null),
    status: z.enum(['planned', 'done', 'skipped']),
    given_at: date.nullable().default(null),
    vaccine_brand: nullableText(120),
    lot_no: nullableText(60),
    place: nullableText(160),
    reaction: ReactionSchema.nullable().default(null),
    note: nullableText(500),
    ...serverFields,
  })
  .refine((v) => v.status !== 'done' || v.given_at, { message: 'Nhập ngày tiêm', path: ['given_at'] })
  .refine((v) => v.status !== 'planned' || v.due_date, { message: 'Nhập ngày hẹn tiêm', path: ['due_date'] })
  .refine((v) => v.due_date || v.given_at, { message: 'Nhập ngày hẹn hoặc ngày tiêm', path: ['due_date'] });
export type ChildVaccination = z.infer<typeof ChildVaccinationSchema>;

export const ENTITIES = {
  children: ChildSchema,
  care_logs: CareLogSchema,
  task_templates: TaskTemplateSchema,
  care_tasks: CareTaskSchema,
  child_vaccinations: ChildVaccinationSchema,
} as const;
export type EntityName = keyof typeof ENTITIES;
export const ENTITY_NAMES = Object.keys(ENTITIES) as EntityName[];

export const SyncPushSchema = z.object({
  familyId: uuid,
  changes: z.array(z.object({ entity: z.enum(ENTITY_NAMES as [EntityName, ...EntityName[]]), record: z.record(z.string(), z.unknown()) })).max(500),
});
export type SyncPush = z.infer<typeof SyncPushSchema>;

export type Role = 'parent' | 'caregiver';
export interface Member {
  user_id: number;
  name: string;
  email: string;
  role: Role;
  nickname: string | null;
  color: string;
}
