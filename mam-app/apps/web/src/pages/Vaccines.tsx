import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronRight, Info, Plus, Printer } from 'lucide-react';
import { buildVaccineBook, can, VACCINE_DISCLAIMER, VACCINE_STATUS_LABEL, type VaccineItem } from '@mam/shared';
import { useFamily, useStoreVersion } from '../lib/family';
import { ddmm, ddmmyyyy } from '../lib/format';
import { Badge, Button, Card, EmptyState, Segmented, cx } from '../components/ui';
import { VaccineSheet } from '../components/vaccine/VaccineSheet';
import { RedFlags } from '../components/vaccine/RedFlags';
import { STATUS_TONE } from '../components/vaccine/status';

type Filter = 'all' | 'planned' | 'done';

export function Vaccines() {
  useStoreVersion();
  const { store, child, today, role } = useFamily();
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<VaccineItem | null>(null);
  const [adding, setAdding] = useState(false);
  const records = child ? store.all('child_vaccinations').filter((v) => v.child_id === child.id) : [];
  const book = useMemo(() => (child ? buildVaccineBook(child.birth_date, records, today) : []), [child, records, today]);
  if (!child) return <EmptyState title="Chưa có bé nào">Thêm bé để bắt đầu sổ tiêm.</EmptyState>;

  const editable = can(role, 'editVaccines');
  const done = book.filter((p) => p.status === 'done');
  const next = book.find((p) => p.status === 'overdue' || p.status === 'due' || p.status === 'upcoming');
  const shown = book.filter((p) => (filter === 'all' ? true : filter === 'done' ? p.status === 'done' : p.record.status === 'planned'));
  // mới nhất ở trên khi xem đã tiêm; lịch hẹn gần nhất ở trên khi xem lịch hẹn
  const ordered = filter === 'done' ? [...shown].reverse() : shown;
  const groups = [...new Set(ordered.map((p) => p.group))].map((g) => [g, ordered.filter((p) => p.group === g)] as const);

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between gap-2 px-1 pt-2">
        <h1 className="text-[22px] font-bold tracking-tight">Sổ tiêm chủng</h1>
        {book.length > 0 && (
          <Link to="/tiem-chung/in" className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold text-leaf-deep hover:bg-leaf-soft">
            <Printer size={18} aria-hidden /> In / PDF
          </Link>
        )}
      </div>

      {book.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<BookOpen size={36} aria-hidden />}
            title={`Sổ tiêm của ${child.name} đang trống`}
            action={
              editable ? (
                <Button onClick={() => setAdding(true)}>
                  <Plus size={18} aria-hidden /> Nhập từ sổ tiêm
                </Button>
              ) : undefined
            }
          >
            {editable ? 'Mở sổ tiêm chủng của bé, nhập từng mũi đã tiêm và ngày hẹn mũi tiếp theo. Mầm sẽ nhắc trước ngày hẹn.' : 'Bố/Mẹ sẽ nhập sổ tiêm của bé.'}
          </EmptyState>
        </div>
      ) : (
        <>
          <Card className="mt-3">
            <p className="tabular font-semibold">
              Đã tiêm {done.length} mũi{done.length ? ` · gần nhất ${ddmm(done[done.length - 1].date)}` : ''}
            </p>
            <p className={cx('mt-0.5 text-[15px]', next?.status === 'overdue' ? 'font-medium text-danger' : 'text-muted')}>
              {next ? `${next.status === 'overdue' ? 'Đã quá hẹn' : 'Hẹn tiếp theo'}: ${next.title} · ${ddmmyyyy(next.date)}` : 'Chưa có lịch hẹn nào'}
            </p>
          </Card>

          <Segmented className="mt-4" label="Lọc sổ tiêm" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tất cả' }, { value: 'planned', label: 'Lịch hẹn' }, { value: 'done', label: 'Đã tiêm' }]} />

          {groups.length === 0 && (
            <div className="mt-4">
              <EmptyState title={filter === 'done' ? 'Chưa ghi mũi đã tiêm' : 'Chưa có lịch hẹn'}>
                {filter === 'done' ? 'Bấm “Nhập từ sổ tiêm” để ghi mũi đã tiêm.' : 'Khi ghi mũi đã tiêm, chọn “Sổ có hẹn mũi tiếp theo” để Mầm nhắc.'}
              </EmptyState>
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
                    <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', DOT[i.status])} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{i.title}</span>
                      <span className="block truncate text-sm text-muted">{[i.record.vaccine_brand, i.record.place].filter(Boolean).join(' · ') || (i.record.status === 'planned' ? 'Lịch hẹn' : '')}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <Badge tone={STATUS_TONE[i.status]}>{VACCINE_STATUS_LABEL[i.status]}</Badge>
                      <span className="tabular text-[13px] text-muted">{ddmmyyyy(i.date)}</span>
                    </span>
                    <ChevronRight size={18} className="text-muted" aria-hidden />
                  </button>
                ))}
              </Card>
            </section>
          ))}

          {editable && (
            <Button className="mt-5 w-full" onClick={() => setAdding(true)}>
              <Plus size={18} aria-hidden /> Nhập từ sổ tiêm
            </Button>
          )}
        </>
      )}

      <p className="mt-5 flex gap-2 px-1 text-sm text-muted">
        <Info size={16} className="mt-0.5 shrink-0" aria-hidden /> {VACCINE_DISCLAIMER}
      </p>
      <div className="mt-4">
        <RedFlags />
      </div>

      <VaccineSheet item={selected} onClose={() => setSelected(null)} />
      <VaccineSheet item={null} adding={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

const DOT: Record<VaccineItem['status'], string> = { done: 'bg-leaf', skipped: 'bg-line', overdue: 'bg-danger', due: 'bg-amber', upcoming: 'bg-clay' };
