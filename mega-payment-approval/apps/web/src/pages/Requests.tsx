import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, FileText, Search } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { STATUS, fmtDate, fmtMoney, useFetch, type Status } from '../lib/format';
import { Button, Card, Empty, Input, PageHeader, Spinner, StatusBadge, cx } from '../components/ui';

const TABS: { key: string; label: string; status?: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ duyệt', status: 'pending' },
  { key: 'fix', label: 'Cần chỉnh sửa', status: 'returned,rejected' },
  { key: 'done', label: 'Đã duyệt / chi', status: 'approved,paid' },
  { key: 'draft', label: 'Nháp', status: 'draft' },
];

export default function Requests() {
  const { companyId, isViewer } = useAuth();
  const [tab, setTab] = useState('all');
  const [scope, setScope] = useState<'mine' | 'company'>('mine');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const t = TABS.find((x) => x.key === tab)!;

  const qs = new URLSearchParams({ companyId: String(companyId ?? ''), scope, limit: '100' });
  if (t.status) qs.set('status', t.status);
  if (search) qs.set('q', search);
  const { data, loading } = useFetch<{ items: any[]; total: number }>(companyId ? `/api/requests?${qs}` : null);

  return (
    <div className="fade-up">
      <PageHeader
        title={scope === 'mine' ? 'Phiếu của tôi' : 'Tất cả phiếu của công ty'}
        desc="Theo dõi trạng thái các đề nghị thanh toán"
        actions={<Link to="/requests/new"><Button icon={<FilePlus2 className="size-4" />}>Tạo đề nghị</Button></Link>}
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <div className="flex gap-1 overflow-x-auto" role="tablist">
            {TABS.map((x) => (
              <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)}
                className={cx('whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition',
                  tab === x.key ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200' : 'text-slate-600 hover:bg-slate-100')}>
                {x.label}
              </button>
            ))}
          </div>
          <form className="ml-auto flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }}>
            {isViewer && (
              <select value={scope} onChange={(e) => setScope(e.target.value as any)} aria-label="Phạm vi" className="h-10 rounded-xl bg-white px-3 text-sm ring-1 ring-slate-200">
                <option value="mine">Phiếu của tôi</option>
                <option value="company">Toàn công ty</option>
              </select>
            )}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm mã, tiêu đề, đối tác…" className="w-56 pl-9" aria-label="Tìm kiếm" />
            </div>
          </form>
        </div>

        {loading ? <Spinner /> : !data?.items.length ? (
          <Empty icon={<FileText className="size-6" />} title="Không có phiếu phù hợp" desc="Thử đổi bộ lọc hoặc tạo đề nghị mới." />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Mã phiếu</th>
                    <th className="px-3 py-3 font-semibold">Nội dung</th>
                    {scope === 'company' && <th className="px-3 py-3 font-semibold">Người đề nghị</th>}
                    <th className="px-3 py-3 text-right font-semibold">Số tiền</th>
                    <th className="px-3 py-3 font-semibold">Trạng thái</th>
                    <th className="px-5 py-3 font-semibold">Cập nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((r) => (
                    <tr key={r.id} className="transition hover:bg-brand-50/40">
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{r.code ?? <span className="text-slate-400">Nháp</span>}</td>
                      <td className="max-w-xs px-3 py-3.5">
                        <Link to={`/requests/${r.id}`} className="block truncate font-semibold text-ink hover:text-brand-700">{r.title}</Link>
                        <span className="block truncate text-xs text-slate-500">{r.payee_name}</span>
                      </td>
                      {scope === 'company' && <td className="px-3 py-3.5 text-slate-600">{r.requester_name}<span className="block text-xs text-slate-400">{r.department_name}</span></td>}
                      <td className="px-3 py-3.5 text-right font-semibold tabular">{fmtMoney(r.total_amount)}</td>
                      <td className="px-3 py-3.5"><StatusBadge status={r.status as Status} round={r.round} /></td>
                      <td className="px-5 py-3.5 text-slate-500">{fmtDate(r.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-slate-100 md:hidden">
              {data.items.map((r) => (
                <li key={r.id}>
                  <Link to={`/requests/${r.id}`} className="block px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold">{r.title}</p>
                      <StatusBadge status={r.status as Status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{r.code ?? 'Nháp'} · {fmtDate(r.updated_at)}</p>
                    <p className="mt-1 text-sm font-semibold tabular">{fmtMoney(r.total_amount)}</p>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">{data.total} phiếu · {Object.keys(STATUS).length} trạng thái</p>
          </>
        )}
      </Card>
    </div>
  );
}
