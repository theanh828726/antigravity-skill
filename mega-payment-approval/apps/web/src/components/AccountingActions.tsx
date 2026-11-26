import { useState } from 'react';
import { BadgeCheck, HandMetal, UserCog } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useT } from '../lib/i18n';
import { useFetch } from '../lib/format';
import { Button, ErrorBox, Field, Input, Modal, Select, Textarea, useToast } from './ui';

interface Req { id: number; company_id: number; status: string; accountant_id: number | null; code?: string | null }

/** Claim / assign / mark-as-paid for an approved request (accounting team only). */
export default function AccountingActions({ req, onDone, compact }: { req: Req; onDone: () => void; compact?: boolean }) {
  const { me } = useAuth();
  const t = useT();
  const toast = useToast();
  const roles = me?.companies.find((c) => c.id === req.company_id)?.roles ?? [];
  const isAcc = !!me && (me.isAdmin || roles.includes('accountant') || roles.includes('chief_accountant'));
  const isChief = !!me && (me.isAdmin || roles.includes('chief_accountant'));
  const [modal, setModal] = useState<null | 'assign' | 'pay'>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [accId, setAccId] = useState('');
  const [voucher, setVoucher] = useState('');
  const [note, setNote] = useState('');
  const meta = useFetch<{ accountants: { id: number; full_name: string }[] }>(modal === 'assign' ? `/api/meta?companyId=${req.company_id}` : null);

  if (req.status !== 'approved' || !isAcc) return null;
  const mine = req.accountant_id === me?.id;
  const canPay = isChief || !req.accountant_id || mine;

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setErr('');
    try { await fn(); toast('ok', ok); setModal(null); onDone(); } catch (e: any) { setErr(e.message); toast('err', e.message); } finally { setBusy(false); }
  }
  const sz = compact ? '!h-8 !px-3 !text-xs' : '';

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {!req.accountant_id && roles.some((r) => r === 'accountant' || r === 'chief_accountant') && (
          <Button variant="secondary" className={sz} icon={<HandMetal className="size-4" />} loading={busy}
            onClick={() => run(() => api.post(`/api/accounting/${req.id}/claim`, {}), t('Request claimed'))}>{t('Claim')}</Button>
        )}
        {isChief && <Button variant="secondary" className={sz} icon={<UserCog className="size-4" />} onClick={() => { setAccId(''); setErr(''); setModal('assign'); }}>{req.accountant_id ? t('Reassign') : t('Assign')}</Button>}
        {canPay && <Button className={sz} icon={<BadgeCheck className="size-4" />} onClick={() => { setVoucher(''); setNote(''); setErr(''); setModal('pay'); }}>{t('Mark as paid')}</Button>}
      </div>

      <Modal open={modal === 'assign'} onClose={() => setModal(null)} title={t('Assign to an accountant')}
        footer={<><Button variant="secondary" onClick={() => setModal(null)}>{t('Cancel')}</Button><Button loading={busy} disabled={!accId} onClick={() => run(() => api.post(`/api/accounting/${req.id}/assign`, { accountantId: Number(accId) }), t('Accountant assigned'))}>{t('Assign')}</Button></>}>
        <div className="space-y-4">
          <Field label={t('Accountant')}>
            <Select value={accId} onChange={(e) => setAccId(e.target.value)}>
              <option value="">{t('— Select —')}</option>
              {meta.data?.accountants.map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
            </Select>
          </Field>
          {err && <ErrorBox message={err} />}
        </div>
      </Modal>

      <Modal open={modal === 'pay'} onClose={() => setModal(null)} title={t('Complete payment')}
        footer={<><Button variant="secondary" onClick={() => setModal(null)}>{t('Cancel')}</Button><Button loading={busy} disabled={!voucher.trim()} onClick={() => run(() => api.post(`/api/accounting/${req.id}/pay`, { voucherNo: voucher.trim(), note: note.trim() || undefined }), t('Payment recorded'))}>{t('Confirm payment')}</Button></>}>
        <div className="space-y-4">
          <p className="text-sm text-slate-600">{t('Record the payment voucher. The requester will be notified by email.')}</p>
          <Field label={t('Payment voucher number')} required><Input value={voucher} onChange={(e) => setVoucher(e.target.value)} placeholder="PC-2026-0001" autoFocus /></Field>
          <Field label={t('Note')}><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('e.g. Paid by bank transfer')} /></Field>
          {err && <ErrorBox message={err} />}
        </div>
      </Modal>
    </>
  );
}
