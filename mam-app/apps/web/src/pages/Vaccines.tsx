import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Info, Plus, Printer, Syringe } from 'lucide-react';
import { buildVaccinePlan, can, TCMR_VERIFIED, VACCINE_DISCLAIMER, type PlanItem } from '@mam/shared';
import { useFamily, useStoreVersion } from '../lib/family';
import { ddmm, ddmmyyyy } from '../lib/format';
import { Badge, Button, Card, EmptyState, Segmented, cx } from '../components/ui';
import { VaccineSheet, statusText } from '../components/vaccine/VaccineSheet';
import { RedFlags } from '../components/vaccine/RedFlags';
import { STATUS_TONE } from '../components/vaccine/status';

type Filter = 'all' | 'todo' | 'done';

export function Vaccines() {
  useStoreVersion();
  const { store, child, today, role } = useFamily();
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<PlanItem | null>(null);
  const [adding, setAdding] = useState(false);
  const records = child ? store.all('child_vaccinations').filter((v) => v.child_id === child.id) : [];
  const plan = useMemo(() => (child ? buildVaccinePlan(child.birth_date, records, today) : []), [child, records, today]);
  if (!child) return <EmptyState title="Chưa có bé nào">Thêm bé để xem lịch tiêm chủng.</EmptyState>;

  const done = plan.filter((p) => p.status === 'done').length;
  const next = plan.find((p) => p.status === 'overdue' || p.status === 'due' || p.status === 'upcoming');
  const shown = plan.filter((p) => (filter === 'all' ? true : filter === 'done' ? p.status === 'done' || p.status === 'skipped' : p.status !== 'done' && p.status !== 'skipped'));
  const groups = [...new Set(shown.map((p) => p.group))].map((g) => [g, shown.filter((p) => p.group === g)] as const);

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between gap-2 px-1 pt-2">
        <h1 className="text-[22px] font-bold tracking-tight">Tiêm chủng</h1>
        <Link to="/tiem-chung/in" className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold text-leaf-deep hover:bg-leaf-soft">
          <Printer size={18} aria-hidden /> In / PDF
        </Link>
      </div>

      <div className="mt-3 flex gap-2.5 rounded-card border border-line bg-paper p-3.5 text-[15px]">
        <Info size={20} className="mt-0.5 shrink-0 text-leaf" aria-hidden />
        <div>
          <p>{VACCINE_DISCLAIMER}</p>
          {!TCMR_VERIFIED && (
            <p className="mt-1.5 text-sm text-muted">
              <Badge tone="amber" className="mr-1.5">Bản nháp</Badge>
              Lịch Tiêm chủng mở rộng đang được đối chiếu với Thông tư 52/2025/TT-BYT. Một số mũi (Rota, IPV, VNNB) có thể khác theo địa phương.
            </p>
          )}
        </div>
      </div>

      <Card className="mt-3">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-leaf-soft text-leaf-deep">
            <Syringe size={24} aria-hidden />
          </span>
          <div className="flex-1">
            <p className="tabular font-semibold">
              Đã tiêm {done}/{plan.length} mũi
            </p>
            <p className="text-sm text-muted">{next ? `Mũi tiếp theo: ${next.title} · ${ddmm(next.dueDate)}` : 'Đã hoàn thành lịch tiêm'}</p>
          </div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
          <div className="h-full rounded-full bg-leaf" style={{ width: `${(done / Math.max(plan.length, 1)) * 100}%` }} />
        </div>
      </Card>

      <div className="mt-4 flex items-center gap-2">
        <Segmented className="flex-1" label="Lọc mũi tiêm" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tất cả' }, { value: 'todo', label: 'Cần tiêm' }, { value: 'done', label: 'Đã tiêm' }]} />
      </div>

      {groups.length === 0 && (
        <div className="mt-4">
          <EmptyState title={filter === 'done' ? 'Chưa ghi mũi nào' : 'Không còn mũi cần tiêm'}>{filter === 'done' ? 'Bấm vào một mũi để ghi ngày tiêm.' : 'Bé đã tiêm đủ các mũi trong lịch.'}</EmptyState>
        </div>
      )}
      {groups.map(([g, items]) => (
        <section key={g} className="mt-5" aria-labelledby={`g-${g}`}>
          <h2 id={`g-${g}`} className="mb-2 px-1 text-[15px] font-semibold text-muted">
            {g}
          </h2>
          <Card className="divide-y divide-line p-1">
            {items.map((i) => (
              <button key={i.key} onClick={() => setSelected(i)} className="flex min-h-16 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-leaf-soft/60">
                <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', dot(i))} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{i.title}</span>
                  <span className="block truncate text-sm text-muted">{i.subtitle}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <Badge tone={STATUS_TONE[i.status]}>{statusText(i)}</Badge>
                  <span className="tabular text-[13px] text-muted">{i.status === 'done' ? ddmmyyyy(i.dueDate) : ddmm(i.dueDate)}</span>
                </span>
                <ChevronRight size={18} className="text-muted" aria-hidden />
              </button>
            ))}
          </Card>
        </section>
      ))}

      {can(role, 'editVaccines') && (
        <Button variant="secondary" className="mt-5 w-full" onClick={() => setAdding(true)}>
          <Plus size={18} aria-hidden /> Thêm mũi tiêm dịch vụ
        </Button>
      )}
      <div className="mt-5">
        <RedFlags />
      </div>

      <VaccineSheet item={selected} onClose={() => setSelected(null)} />
      <VaccineSheet item={null} custom={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

const dot = (i: PlanItem) => ({ done: 'bg-leaf', skipped: 'bg-line', overdue: 'bg-danger', due: 'bg-amber', upcoming: 'bg-line' })[i.status];
