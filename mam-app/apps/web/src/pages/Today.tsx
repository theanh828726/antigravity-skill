import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ChevronRight, Clock, History, Sprout, Syringe, TriangleAlert } from 'lucide-react';
import { buildVaccineBook, vaccineAttention, can, daySummary, LOG_LABEL, LOG_TYPES, predictNextFeed, type CareLog, type LogType } from '@mam/shared';
import { useFamily, useStoreVersion } from '../lib/family';
import { ddmm, duration, hhmm, kg, cm } from '../lib/format';
import { DayRibbon } from '../components/DayRibbon';
import { TypeIcon } from '../components/icons';
import { QuickLogSheet } from '../components/quicklog/QuickLogSheet';
import { LogRow } from '../components/quicklog/LogRow';
import { Badge, Card, EmptyState, SectionTitle } from '../components/ui';
import { TaskRow, useTaskDone } from '../components/care/TaskRow';

export function Today() {
  useStoreVersion();
  const { store, child, today, role, userId } = useFamily();
  const [sheet, setSheet] = useState<LogType | null>(null);
  const [editing, setEditing] = useState<CareLog | null>(null);
  const [now, setNow] = useState(Date.now());
  const done = useTaskDone();
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const logs = child ? store.all('care_logs').filter((l) => l.child_id === child.id) : [];
  const sorted = useMemo(() => [...logs].sort((a, b) => b.started_at.localeCompare(a.started_at)), [logs]);
  if (!child)
    return (
      <div className="pt-6">
        <EmptyState
          icon={<Sprout size={36} aria-hidden />}
          title="Chưa có bé nào trong gia đình"
          action={
            can(role, 'manageChildren') ? (
              <Link to="/gia-dinh?them-be=1" className="inline-flex min-h-11 items-center rounded-full bg-leaf px-5 font-semibold text-white night:text-[#1c1a17]">
                Thêm bé
              </Link>
            ) : undefined
          }
        >
          {can(role, 'manageChildren') ? 'Thêm thông tin bé để bắt đầu ghi nhật ký.' : 'Bố/Mẹ cần thêm thông tin bé trước.'}
        </EmptyState>
      </div>
    );

  const sum = daySummary(logs, today);
  const feeds = logs.filter((l) => l.type === 'bottle' || l.type === 'breast');
  const next = predictNextFeed(feeds, new Date(now));
  const lastFeed = sorted.find((l) => l.type === 'bottle' || l.type === 'breast');
  const tasks = store
    .all('care_tasks')
    .filter((t) => t.child_id === child.id && t.date === today && !t.done_at)
    .sort((a, b) => a.time.localeCompare(b.time));
  const mine = tasks.filter((t) => t.assignee_id === userId || t.assignee_id == null).slice(0, 3);
  const attention = vaccineAttention(buildVaccineBook(child.birth_date, store.all('child_vaccinations').filter((v) => v.child_id === child.id), today));
  const overdue = attention.filter((a) => a.status === 'overdue').length;

  return (
    <div className="flex flex-col pt-2">
      {child.allergies && (
        <p role="note" className="mt-2 flex items-start gap-2.5 rounded-2xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[15px]">
          <TriangleAlert size={19} className="mt-0.5 shrink-0 text-danger" aria-hidden />
          <span>
            <b className="text-danger">{child.name} dị ứng:</b> {child.allergies}
          </span>
        </p>
      )}
      <Card className="mt-2">
        <div className="mb-3 flex items-baseline justify-between">
          <h1 className="text-[17px] font-semibold">Nhịp hôm nay</h1>
          <span className="text-sm text-muted">{ddmm(today)}</span>
        </div>
        <DayRibbon logs={logs} date={today} now={now} />
        <div className="mt-4 flex items-start gap-3 rounded-2xl bg-clay-soft/70 px-3 py-2.5">
          <Clock size={20} className="mt-0.5 shrink-0 text-clay" aria-hidden />
          <p className="text-[15px]">
            {next ? (
              <>
                Cữ bú tiếp theo khoảng{' '}
                <span className="tabular font-semibold">
                  {hhmm(next.from.toISOString())}–{hhmm(next.to.toISOString())}
                </span>
                <span className="block text-sm text-muted">Ước lượng từ nhịp bú 48 giờ qua{lastFeed ? `, cữ gần nhất lúc ${hhmm(lastFeed.started_at)}` : ''}.</span>
              </>
            ) : (
              <>
                {lastFeed ? (
                  <>
                    Cữ bú gần nhất lúc <span className="tabular font-semibold">{hhmm(lastFeed.started_at)}</span>.
                  </>
                ) : (
                  'Chưa có cữ bú nào.'
                )}
                <span className="block text-sm text-muted">Ghi thêm vài cữ để Mầm ước lượng giờ bú tiếp theo.</span>
              </>
            )}
          </p>
        </div>
      </Card>

      {attention.length > 0 && (
        <Link to="/tiem-chung" className={`mt-3 flex items-center gap-3 rounded-card border p-4 ${overdue ? 'border-danger/30 bg-danger-soft' : 'border-amber/30 bg-amber-soft'}`}>
          <Syringe size={22} className={overdue ? 'text-danger' : 'text-amber'} aria-hidden />
          <span className="flex-1">
            <span className="block font-semibold">{overdue ? `${overdue} lịch tiêm đã quá hẹn` : `${attention.length} lịch tiêm sắp đến hẹn`}</span>
            <span className="block text-sm text-muted">
              {attention[0].title} · {ddmm(attention[0].date)}
            </span>
          </span>
          <ChevronRight size={20} aria-hidden />
        </Link>
      )}

      <SectionTitle>Ghi nhanh</SectionTitle>
      <div className="grid grid-cols-3 gap-2.5">
        {LOG_TYPES.map((t) => (
          <button key={t} onClick={() => setSheet(t)} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-card border border-line bg-paper p-2 text-[15px] font-medium transition active:scale-[0.97]">
            <TypeIcon type={t} size={20} />
            {LOG_LABEL[t]}
          </button>
        ))}
      </div>

      {tasks.length > 0 && (
        <>
          <SectionTitle action={<Link to="/cung-cham" className="text-[15px] font-semibold text-leaf-deep">Xem lịch</Link>}>Việc sắp tới</SectionTitle>
          <Card className="p-1.5">
            {(mine.length ? mine : tasks.slice(0, 3)).map((t) => (
              <TaskRow key={t.id} task={t} onDone={done.start} compact />
            ))}
          </Card>
        </>
      )}

      <SectionTitle>Tổng hôm nay</SectionTitle>
      <div className="grid grid-cols-2 gap-2.5">
        <Stat type="bottle" label="Bú bình" value={sum.bottleMl ? `${sum.bottleMl} ml` : '—'} sub={sum.bottleCount ? `${sum.bottleCount} cữ` : 'Chưa có'} />
        <Stat type="breast" label="Bú mẹ" value={sum.breastCount ? `${sum.breastCount} cữ` : '—'} sub={sum.breastMin ? duration(sum.breastMin) : 'Chưa có'} />
        <Stat type="sleep" label="Ngủ" value={sum.sleepMin ? duration(sum.sleepMin) : '—'} sub={sum.sleepCount ? `${sum.sleepCount} giấc` : 'Chưa có'} />
        <Stat type="diaper" label="Thay tã" value={sum.diaperCount ? `${sum.diaperCount} lần` : '—'} sub={sum.diaperCount ? `${sum.wet} ướt · ${sum.dirty} bẩn` : 'Chưa có'} />
      </div>
      {(sum.pumpMl > 0 || sum.lastGrowth) && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {sum.pumpMl > 0 && <Badge tone="muted">Hút sữa {sum.pumpMl} ml</Badge>}
          {sum.lastGrowth?.weight_g && <Badge tone="leaf">Cân nặng {kg(sum.lastGrowth.weight_g)}</Badge>}
          {sum.lastGrowth?.height_mm && <Badge tone="leaf">Chiều dài {cm(sum.lastGrowth.height_mm)}</Badge>}
        </div>
      )}

      <SectionTitle
        action={
          <span className="flex gap-1">
            <Link to="/thong-ke" className="inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-[15px] font-semibold text-leaf-deep hover:bg-leaf-soft">
              <BarChart3 size={17} aria-hidden /> Thống kê
            </Link>
            <Link to="/lich-su" className="inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-[15px] font-semibold text-leaf-deep hover:bg-leaf-soft">
              <History size={17} aria-hidden /> Lịch sử
            </Link>
          </span>
        }
      >
        Gần đây
      </SectionTitle>
      {sorted.length ? (
        <Card className="p-1.5">
          {sorted.slice(0, 6).map((l) => (
            <LogRow key={l.id} log={l} onEdit={setEditing} />
          ))}
        </Card>
      ) : (
        <EmptyState title="Chưa có ghi chép nào">Bấm một ô trong “Ghi nhanh” để ghi cữ bú, giấc ngủ hay lần thay tã đầu tiên.</EmptyState>
      )}

      <QuickLogSheet type={sheet} onClose={() => setSheet(null)} />
      <QuickLogSheet type={editing?.type ?? null} existing={editing} onClose={() => setEditing(null)} />
      {done.sheet}
    </div>
  );
}

function Stat({ type, label, value, sub }: { type: string; label: string; value: string; sub: string }) {
  return (
    <div className="flex items-center gap-3 rounded-card border border-line bg-paper p-3">
      <TypeIcon type={type} size={17} />
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <p className="tabular text-[17px] font-semibold leading-tight">{value}</p>
        <p className="truncate text-[13px] text-muted">{sub}</p>
      </div>
    </div>
  );
}
