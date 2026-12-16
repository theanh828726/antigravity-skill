import { Bath, Droplets, FlaskConical, Hand, Heart, ListChecks, Milk, Moon, Pill, Ruler, type LucideIcon } from 'lucide-react';
import type { LogType, TaskType } from '@mam/shared';

export const LOG_ICON: Record<LogType, LucideIcon> = { bottle: Milk, breast: Heart, sleep: Moon, diaper: Droplets, pump: FlaskConical, growth: Ruler };
export const TASK_ICON: Record<TaskType, LucideIcon> = { ...LOG_ICON, bath: Bath, tummy: Hand, medicine: Pill, other: ListChecks } as Record<TaskType, LucideIcon>;

/** Màu theo loại (biến CSS, tự đổi ở chế độ đêm) */
export const TYPE_COLOR: Record<string, string> = {
  bottle: 'var(--t-bottle)', breast: 'var(--t-breast)', sleep: 'var(--t-sleep)', diaper: 'var(--t-diaper)', pump: 'var(--t-pump)', growth: 'var(--t-growth)',
  bath: 'var(--t-sleep)', tummy: 'var(--t-diaper)', medicine: 'var(--t-breast)', other: 'var(--muted)',
};

export function TypeIcon({ type, size = 20, boxed = true }: { type: string; size?: number; boxed?: boolean }) {
  const Icon = (TASK_ICON as Record<string, LucideIcon>)[type] ?? ListChecks;
  const color = TYPE_COLOR[type] ?? 'var(--muted)';
  if (!boxed) return <Icon size={size} color={color} aria-hidden />;
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-2xl" style={{ width: size * 2.1, height: size * 2.1, background: `color-mix(in srgb, ${color} 16%, transparent)` }}>
      <Icon size={size} color={color} strokeWidth={2.2} />
    </span>
  );
}
