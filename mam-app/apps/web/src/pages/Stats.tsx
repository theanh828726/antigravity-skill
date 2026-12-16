import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { growthHistory, weekSeries, type DayPoint } from '@mam/shared';
import { useFamily, useStoreVersion } from '../lib/family';
import { ddmm, ddmmyyyy, duration, kg, cm, weekday } from '../lib/format';
import { Card, EmptyState, Segmented } from '../components/ui';
import { PageHeader } from './History';
import { localDate } from '@mam/shared';

interface Metric {
  key: 'bottleMl' | 'sleepH' | 'diapers';
  title: string;
  color: string;
  fmt: (v: number) => string;
}
const METRICS: Metric[] = [
  { key: 'bottleMl', title: 'Bú bình (ml/ngày)', color: 'var(--t-bottle)', fmt: (v) => `${v} ml` },
  { key: 'sleepH', title: 'Ngủ (giờ/ngày)', color: 'var(--t-sleep)', fmt: (v) => duration(v * 60) },
  { key: 'diapers', title: 'Thay tã (lần/ngày)', color: 'var(--t-diaper)', fmt: (v) => `${v} lần` },
];
type Row = DayPoint & { sleepH: number; label: string };

export function Stats() {
  useStoreVersion();
  const { store, child, today } = useFamily();
  const [view, setView] = useState<'chart' | 'table'>('chart');
  if (!child) return <EmptyState title="Chưa có bé nào" />;
  const logs = store.all('care_logs').filter((l) => l.child_id === child.id);
  const rows: Row[] = weekSeries(logs, today).map((p) => ({ ...p, sleepH: Math.round((p.sleepMin / 60) * 10) / 10, label: p.date === today ? 'Nay' : weekday(p.date) }));
  const growth = growthHistory(logs);
  const avg = (k: Metric['key']) => {
    const vals = rows.filter((r) => r.date !== today).map((r) => r[k]);
    return vals.reduce((s, v) => s + v, 0) / (vals.length || 1);
  };
  const empty = rows.every((r) => !r.bottleMl && !r.sleepMin && !r.diapers);

  return (
    <div>
      <PageHeader title="Thống kê 7 ngày" />
      <Segmented className="mt-3" label="Cách xem" value={view} onChange={setView} options={[{ value: 'chart', label: 'Biểu đồ' }, { value: 'table', label: 'Bảng số liệu' }]} />
      {empty ? (
        <div className="mt-5">
          <EmptyState title="Chưa đủ dữ liệu">Ghi nhật ký vài ngày để xem xu hướng bú, ngủ và thay tã của bé.</EmptyState>
        </div>
      ) : view === 'chart' ? (
        METRICS.map((m) => (
          <Card key={m.key} className="mt-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">{m.title}</h2>
              <p className="text-sm text-muted">
                TB 6 ngày trước: <span className="tabular font-semibold text-ink">{m.fmt(Math.round(avg(m.key) * 10) / 10)}</span>
              </p>
            </div>
            <div className="mt-3 h-40" role="img" aria-label={`${m.title}: ${rows.map((r) => `${ddmm(r.date)} ${m.fmt(r[m.key])}`).join(', ')}`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="28%">
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--line)' }} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
                  <YAxis allowDecimals={m.key === 'sleepH'} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} width={40} tickFormatter={(v: number) => v.toLocaleString('vi-VN')} />
                  <Tooltip
                    cursor={{ fill: 'var(--leaf-soft)', opacity: 0.6 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const r = payload[0].payload as Row;
                      return (
                        <div className="rounded-xl border border-line bg-paper px-3 py-2 text-sm shadow-md">
                          <p className="text-muted">{ddmmyyyy(r.date)}</p>
                          <p className="tabular font-semibold">{m.fmt(r[m.key])}</p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey={m.key} fill={m.color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        ))
      ) : (
        <Card className="mt-4 overflow-x-auto p-0">
          <table className="w-full text-[15px]">
            <caption className="sr-only">Số liệu 7 ngày gần nhất</caption>
            <thead>
              <tr className="border-b border-line text-left text-sm text-muted">
                <th scope="col" className="px-3 py-2.5 font-medium">Ngày</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Bú bình</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Ngủ</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Tã</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {[...rows].reverse().map((r) => (
                <tr key={r.date} className="border-b border-line last:border-0">
                  <th scope="row" className="px-3 py-2.5 text-left font-medium">
                    {r.label} {ddmm(r.date)}
                  </th>
                  <td className="px-3 py-2.5 text-right">{r.bottleMl} ml</td>
                  <td className="px-3 py-2.5 text-right">{duration(r.sleepMin)}</td>
                  <td className="px-3 py-2.5 text-right">{r.diapers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="mt-3 px-1 text-sm text-muted">Hôm nay ({ddmm(localDate())}) chưa hết ngày nên số liệu còn tăng. Giấc ngủ qua đêm được chia theo từng ngày.</p>

      <h2 className="mb-2 mt-6 px-1 text-[17px] font-semibold">Tăng trưởng</h2>
      {growth.length ? (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-[15px]">
            <caption className="sr-only">Các lần đo tăng trưởng</caption>
            <thead>
              <tr className="border-b border-line text-left text-sm text-muted">
                <th scope="col" className="px-3 py-2.5 font-medium">Ngày đo</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Cân nặng</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Chiều dài</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Vòng đầu</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {growth.map((g) => (
                <tr key={g.id} className="border-b border-line last:border-0">
                  <th scope="row" className="px-3 py-2.5 text-left font-medium">{ddmmyyyy(localDate(new Date(g.at)))}</th>
                  <td className="px-3 py-2.5 text-right">{g.weight_g ? kg(g.weight_g) : '—'}</td>
                  <td className="px-3 py-2.5 text-right">{g.height_mm ? cm(g.height_mm) : '—'}</td>
                  <td className="px-3 py-2.5 text-right">{g.head_mm ? cm(g.head_mm) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <EmptyState title="Chưa có lần đo nào">Ghi cân nặng, chiều dài trong “Ghi nhanh → Tăng trưởng” sau mỗi lần khám.</EmptyState>
      )}
      <p className="mt-3 px-1 text-sm text-muted">Số liệu chỉ để gia đình theo dõi, không thay cho đánh giá của bác sĩ.</p>
    </div>
  );
}
