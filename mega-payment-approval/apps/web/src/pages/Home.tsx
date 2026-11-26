import { Link } from 'react-router-dom';
import { ArrowRight, Clock3, FilePlus2, FileText, RotateCcw, Wallet } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { fmtDateTime, fmtMoney, useFetch, type Status } from '../lib/format';
import { Button, Card, CardHeader, Empty, Spinner, StatusBadge } from '../components/ui';

interface Row { status: Status; n: number; amount: number }
interface ListRes { items: any[]; total: number }

export default function Home() {
  const { me, companyId, company } = useAuth();
  const sum = useFetch<Row[]>(companyId ? `/api/requests/summary?companyId=${companyId}` : null);
  const recent = useFetch<ListRes>(companyId ? `/api/requests?companyId=${companyId}&scope=mine&limit=6` : null);

  const get = (...s: Status[]) => (sum.data ?? []).filter((r) => s.includes(r.status)).reduce((a, r) => ({ n: a.n + r.n, amount: a.amount + r.amount }), { n: 0, amount: 0 });
  const pending = get('pending');
  const fix = get('returned', 'rejected');
  const done = get('approved', 'paid');
  const draft = get('draft');

  const cards = [
    { label: 'Đang chờ duyệt', ...pending, icon: Clock3, tone: 'bg-amber-50 text-amber-700' },
    { label: 'Cần chỉnh sửa', ...fix, icon: RotateCcw, tone: 'bg-orange-50 text-orange-700' },
    { label: 'Đã duyệt / đã chi', ...done, icon: Wallet, tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Bản nháp', ...draft, icon: FileText, tone: 'bg-slate-100 text-slate-600' },
  ];

  return (
    <div className="fade-up">
      <div className="bg-mega relative mb-6 overflow-hidden rounded-2xl p-6 text-white shadow-card sm:p-8">
        <div aria-hidden className="absolute -right-10 -top-16 size-64 rounded-full bg-white/10" />
        <div aria-hidden className="absolute -bottom-20 right-32 h-40 w-72 rotate-[-10deg] rounded-[50%] bg-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-white/75">Xin chào,</p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl">{me?.fullName.replace(/\s*\(.*\)/, '')}</h1>
            <p className="mt-1.5 text-sm text-white/80">{company?.name}</p>
          </div>
          <Link to="/requests/new">
            <Button variant="secondary" icon={<FilePlus2 className="size-4" />} className="!h-11 !bg-white !text-navy-800 shadow-lg">Tạo đề nghị thanh toán</Button>
          </Link>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(({ label, n, amount, icon: Icon, tone }) => (
          <Card key={label} className="p-4 sm:p-5">
            <div className={`mb-3 grid size-10 place-items-center rounded-xl ${tone}`}><Icon className="size-5" /></div>
            <p className="text-[13px] text-slate-500">{label}</p>
            <p className="mt-0.5 text-3xl font-bold tabular tracking-tight text-ink">{n}</p>
            <p className="mt-0.5 text-xs text-slate-500 tabular">{fmtMoney(amount)}</p>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader title="Phiếu gần đây" desc="Các đề nghị thanh toán bạn đã tạo gần nhất"
          action={<Link to="/requests" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-brand-700 hover:underline">Xem tất cả <ArrowRight className="size-4" /></Link>} />
        {recent.loading ? <Spinner /> : !recent.data?.items.length ? (
          <Empty icon={<FileText className="size-6" />} title="Chưa có phiếu nào" desc="Tạo đề nghị thanh toán đầu tiên của bạn." action={<Link to="/requests/new"><Button>Tạo đề nghị</Button></Link>} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {recent.data.items.map((r) => (
              <li key={r.id}>
                <Link to={`/requests/${r.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-brand-50/50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{r.title}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{r.code ?? 'Chưa có mã'} · {fmtDateTime(r.updated_at)}</p>
                  </div>
                  <p className="hidden text-sm font-semibold tabular sm:block">{fmtMoney(r.total_amount)}</p>
                  <StatusBadge status={r.status} round={r.round} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
