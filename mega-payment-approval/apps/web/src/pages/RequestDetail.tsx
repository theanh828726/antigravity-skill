import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, Building2, CalendarClock, Download, Pencil, Trash2, User2, UserCog } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { EVENT_LABEL, fmtDate, fmtDateTime, fmtMoney, fmtSize, useFetch, type Status } from '../lib/format';
import { Button, Card, CardHeader, ErrorBox, Spinner, StatusBadge, cx, useToast } from '../components/ui';

const EVENT_TONE: Record<string, string> = {
  created: 'bg-slate-400', updated: 'bg-slate-400', submitted: 'bg-brand-500', resubmitted: 'bg-brand-500',
  approved: 'bg-emerald-500', returned: 'bg-orange-500', rejected: 'bg-red-500', cancelled: 'bg-slate-400',
  assigned: 'bg-navy-600', paid: 'bg-emerald-600',
};

export default function RequestDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { me } = useAuth();
  const { data: r, loading, error, reload } = useFetch<any>(`/api/requests/${id}`);

  if (loading) return <Spinner />;
  if (error || !r) return <ErrorBox message={error ?? 'Không tìm thấy phiếu'} />;

  const mine = r.requester_id === me?.id;
  const editable = mine && ['draft', 'returned', 'rejected'].includes(r.status);
  const cancellable = mine && ['draft', 'pending', 'returned', 'rejected'].includes(r.status);
  const deletable = mine && r.status === 'draft' && !r.code;
  const subtotal = r.lines.reduce((s: number, l: any) => s + l.amount, 0);

  async function cancel() {
    if (!confirm('Huỷ phiếu này? Hành động này không thể hoàn tác.')) return;
    try { await api.post(`/api/requests/${r.id}/cancel`, {}); toast('ok', 'Đã huỷ phiếu'); reload(); } catch (e: any) { toast('err', e.message); }
  }
  async function remove() {
    if (!confirm('Xoá bản nháp này?')) return;
    try { await api.del(`/api/requests/${r.id}`); toast('ok', 'Đã xoá nháp'); nav('/requests'); } catch (e: any) { toast('err', e.message); }
  }

  const fieldRows = (r.template_fields ?? []).filter((f: any) => r.form_data?.[f.key] !== undefined && r.form_data?.[f.key] !== '');
  const lastIssue = [...r.events].reverse().find((e: any) => ['returned', 'rejected'].includes(e.action));

  return (
    <div className="fade-up">
      <Link to="/requests" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="size-4" /> Danh sách phiếu
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">{r.code ?? 'Bản nháp'}</span>
            <StatusBadge status={r.status as Status} round={r.round} />
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{r.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{r.template_name ?? 'Đề nghị thanh toán'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {deletable && <Button variant="danger" onClick={remove} icon={<Trash2 className="size-4" />}>Xoá nháp</Button>}
          {cancellable && !deletable && <Button variant="danger" onClick={cancel} icon={<Ban className="size-4" />}>Huỷ phiếu</Button>}
          {editable && (
            <Link to={`/requests/${r.id}/edit`}>
              <Button icon={<Pencil className="size-4" />}>{r.status === 'draft' ? 'Chỉnh sửa' : 'Chỉnh sửa & gửi lại'}</Button>
            </Link>
          )}
        </div>
      </div>

      {['returned', 'rejected'].includes(r.status) && lastIssue && (
        <div className={cx('mb-5 rounded-2xl p-4 ring-1', r.status === 'rejected' ? 'bg-red-50 ring-red-200' : 'bg-orange-50 ring-orange-200')}>
          <p className={cx('text-sm font-semibold', r.status === 'rejected' ? 'text-red-900' : 'text-orange-900')}>
            {r.status === 'rejected' ? 'Bị từ chối' : 'Bị trả lại'} bởi {lastIssue.actor_name} · {fmtDateTime(lastIssue.created_at)}
          </p>
          <p className="mt-1 text-sm text-slate-700">{lastIssue.note || 'Không có ghi chú.'}</p>
          {mine && <p className="mt-1.5 text-xs text-slate-500">Bạn có thể chỉnh sửa theo yêu cầu và gửi lại để tiếp tục quy trình.</p>}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Thông tin thanh toán" />
            <dl className="grid gap-x-6 gap-y-4 p-5 text-sm sm:grid-cols-2">
              {[
                ['Đơn vị thụ hưởng', r.payee_name],
                ['Ngân hàng', r.payee_bank],
                ['Số tài khoản', r.payee_account],
                ['Hạn thanh toán', r.due_date ? fmtDate(r.due_date) : null],
                ...fieldRows.map((f: any) => [f.label, f.type === 'checkbox' ? (r.form_data[f.key] ? 'Có' : 'Không') : r.form_data[f.key]]),
              ].map(([k, v]: any) => (
                <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="mt-0.5 font-medium">{v || '—'}</dd></div>
              ))}
              {r.description && <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Ghi chú</dt><dd className="mt-0.5 whitespace-pre-wrap">{r.description}</dd></div>}
            </dl>
          </Card>

          <Card>
            <CardHeader title="Chi tiết khoản chi" />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                  <tr><th className="px-5 py-2.5 font-semibold">Hạng mục</th><th className="px-3 py-2.5 font-semibold">Diễn giải</th><th className="px-3 py-2.5 text-right font-semibold">Chưa VAT</th><th className="px-3 py-2.5 text-right font-semibold">VAT</th><th className="px-5 py-2.5 text-right font-semibold">Thành tiền</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {r.lines.map((l: any) => (
                    <tr key={l.id}>
                      <td className="px-5 py-3 text-slate-600">{l.category_name ?? '—'}</td>
                      <td className="px-3 py-3">{l.description}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular">{fmtMoney(l.amount)}</td>
                      <td className="px-3 py-3 text-right tabular text-slate-500">{Number(l.vat_rate)}%</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right font-semibold tabular">{fmtMoney(Math.round(l.amount * (1 + Number(l.vat_rate) / 100)))}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/50">
                    <td colSpan={2} className="px-5 py-3 text-xs text-slate-500">Cộng tiền hàng: {fmtMoney(subtotal)}</td>
                    <td colSpan={3} className="px-5 py-3 text-right text-base font-bold">Tổng: <span className="text-mega tabular text-lg">{fmtMoney(r.total_amount)}</span></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader title={`Chứng từ đính kèm (${r.attachments.length})`} />
            {!r.attachments.length ? <p className="p-5 text-sm text-slate-500">Không có chứng từ.</p> : (
              <ul className="divide-y divide-slate-100">
                {r.attachments.map((a: any) => (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                    <a href={`/api/attachments/${a.id}`} className="flex min-w-0 flex-1 items-center gap-3 text-sm font-medium hover:text-brand-700">
                      <Download className="size-4 text-brand-600" /><span className="truncate">{a.filename}</span>
                    </a>
                    <span className="text-xs text-slate-500">{fmtSize(a.size)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <p className="text-xs text-slate-500">Tổng thanh toán</p>
            <p className="text-mega mt-1 text-3xl font-bold tabular tracking-tight">{fmtMoney(r.total_amount)}</p>
            <dl className="mt-5 space-y-3.5 text-sm">
              {[
                [User2, 'Người đề nghị', `${r.requester_name}${r.department_name ? ' · ' + r.department_name : ''}`],
                [Building2, 'Công ty', r.company_name],
                [UserCog, 'Kế toán xử lý', r.accountant_name ?? 'Chờ kế toán chi nhánh phân công'],
                [CalendarClock, 'Ngày gửi', r.submitted_at ? fmtDateTime(r.submitted_at) : 'Chưa gửi'],
              ].map(([Icon, k, v]: any) => (
                <div key={k} className="flex gap-3">
                  <Icon className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  <div className="min-w-0"><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <CardHeader title="Lịch sử xử lý" desc="Toàn bộ các bước của phiếu" />
            <ol className="relative px-5 py-4">
              <span aria-hidden className="absolute bottom-6 left-[27px] top-6 w-px bg-slate-200" />
              {[...r.events].reverse().map((e: any) => (
                <li key={e.id} className="relative flex gap-3.5 pb-5 last:pb-0">
                  <span className={cx('relative z-10 mt-1 size-3 shrink-0 rounded-full ring-4 ring-white', EVENT_TONE[e.action] ?? 'bg-slate-400')} />
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">{EVENT_LABEL[e.action] ?? e.action}{e.round > 1 && <span className="ml-1.5 text-xs font-normal text-slate-500">· lần {e.round}</span>}</p>
                    <p className="text-xs text-slate-500">{e.actor_name ?? 'Hệ thống'} · {fmtDateTime(e.created_at)}</p>
                    {e.note && <p className="mt-1.5 rounded-lg bg-slate-50 px-3 py-2 text-[13px] text-slate-700 ring-1 ring-slate-100">{e.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
