import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, CheckCircle2, Clock3, OctagonAlert, RotateCcw, ShieldCheck, X, XCircle } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useLang, useT, useLoc } from '../lib/i18n';
import { APPROVER_LABEL, fmtMoney } from '../lib/format';
import { vndWordsEn, vndWordsVi } from '../lib/words';
import { Button, ErrorBox, LangSwitch, PinInput, Spinner, Textarea, cx } from '../components/ui';

type Act = 'approve' | 'return' | 'reject';

/** Public page opened from the "Quick action" link in an email. The approver's PIN is still required. */
export default function QuickApprove() {
  const { token } = useParams();
  const t = useT();
  const loc = useLoc();
  const { lang } = useLang();
  const [state, setState] = useState<'loading' | 'ready' | 'invalid' | 'done'>('loading');
  const [reason, setReason] = useState('');
  const [req, setReq] = useState<any>(null);
  const [act, setAct] = useState<Act | null>(null);
  const [pin, setPin] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Act | null>(null);

  useEffect(() => {
    api.get(`/api/quick/${token}`)
      .then((d) => { setReq(d.request); setState('ready'); })
      .catch((e: ApiError) => { setReason(e.data?.reason ?? 'invalid'); setState('invalid'); });
  }, [token]);

  async function confirm() {
    if (!act) return;
    setBusy(true); setErr('');
    try {
      await api.post(`/api/quick/${token}/act`, { action: act, pin, note: note.trim() || undefined });
      setResult(act); setState('done');
    } catch (e: any) {
      if (e.status === 404) { setReason(e.data?.reason ?? 'invalid'); setState('invalid'); } else { setErr(e.message); setPin(''); }
    } finally { setBusy(false); }
  }

  const reasonText: Record<string, string> = {
    invalid: 'This link is not valid. Please use the link from your most recent email.',
    expired: 'This link has expired. Open the request in the system, or wait for the next reminder.',
    used: 'This request was already decided with this link.',
    closed: 'This request has already been processed by someone else, or is no longer waiting for you.',
  };
  const ready = act && pin.length === 6 && (act === 'approve' || note.trim().length > 0);
  const words = req ? (lang === 'vi' ? vndWordsVi(req.total_amount) : vndWordsEn(req.total_amount)) : '';

  return (
    <div className="min-h-full bg-mega-soft px-4 py-8">
      <div className="mx-auto max-w-lg">
        <div className="mb-5 flex items-center justify-between">
          <img src="/mega-logo.png" alt="MEGA We care" className="h-9 w-auto" />
          <LangSwitch />
        </div>

        <div className="fade-up overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
          <div className="bg-mega px-6 py-4 text-white">
            <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4" /> {t('Quick approval')}</p>
            <p className="mt-0.5 text-xs text-white/80">{t('Confirm with your 6-digit PIN. This link works once.')}</p>
          </div>

          {state === 'loading' && <Spinner />}

          {state === 'invalid' && (
            <div className="px-6 py-10 text-center">
              <XCircle className="mx-auto mb-3 size-10 text-slate-400" />
              <p className="font-semibold text-ink">{t('This link cannot be used')}</p>
              <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-600">{t(reasonText[reason] ?? reasonText.invalid)}</p>
              <a href="/" className="mt-5 inline-block text-sm font-semibold text-brand-700 underline">{t('Go to MEGA Payment')}</a>
            </div>
          )}

          {state === 'done' && (
            <div className="px-6 py-10 text-center">
              <CheckCircle2 className={cx('mx-auto mb-3 size-12', result === 'approve' ? 'text-emerald-500' : 'text-amber-500')} />
              <p className="text-lg font-bold text-ink">
                {result === 'approve' ? t('Approved') : result === 'return' ? t('Returned to the requester') : t('Rejected')}
              </p>
              <p className="mt-1 text-sm text-slate-600">{req?.code} · {req?.title}</p>
              <p className="mt-4 text-xs text-slate-500">{t('You can close this page.')}</p>
              <a href={`/requests/${req?.id}`} className="mt-3 inline-block text-sm font-semibold text-brand-700 underline">{t('Open the request')}</a>
            </div>
          )}

          {state === 'ready' && req && (
            <div className="space-y-5 p-6">
              <div>
                <p className="text-xs text-slate-500">{loc({ name: req.company_name, name_vi: req.company_name_vi })} · <span className="font-mono">{req.code}</span></p>
                <h1 className="mt-1 text-lg font-bold tracking-tight text-ink">{req.title}</h1>
                <p className="mt-0.5 text-sm text-slate-600">
                  {req.requester_name.replace(/\s*\(.*\)/, '')}{req.department_name ? ` · ${loc({ name: req.department_name, name_vi: req.department_name_vi })}` : ''}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">{t('Total payment')}</p>
                <p className="text-mega text-3xl font-bold tabular tracking-tight">{fmtMoney(req.total_amount)}</p>
                <p className="mt-0.5 text-xs italic text-slate-500">{words}</p>
                {req.payee_name && <p className="mt-2 text-sm text-slate-700"><span className="text-slate-500">{t('Payee')}: </span>{req.payee_name}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200"><Clock3 className="size-3.5" />{t(APPROVER_LABEL[req.approver_type])} · {req.step_index}/{req.step_total}</span>
                {req.round > 1 && <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">{t('resubmitted')}</span>}
                {req.over_budget && <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 ring-1 ring-red-200"><OctagonAlert className="size-3.5" />{t('Over budget')}</span>}
              </div>
              <p className="text-xs text-slate-500">{t('Acting as {name}', { name: req.approver_name.replace(/\s*\(.*\)/, '') })}</p>

              {!act ? (
                <div className="grid grid-cols-3 gap-2">
                  <Button variant="danger" onClick={() => setAct('reject')} icon={<X className="size-4" />}>{t('Reject')}</Button>
                  <Button variant="secondary" onClick={() => setAct('return')} icon={<RotateCcw className="size-4" />}>{t('Return')}</Button>
                  <Button onClick={() => setAct('approve')} icon={<Check className="size-4" />}>{t('Approve')}</Button>
                </div>
              ) : (
                <div className="space-y-4 rounded-xl ring-1 ring-slate-200 p-4">
                  <p className="text-sm font-semibold">{act === 'approve' ? t('Approve request') : act === 'return' ? t('Return for changes') : t('Reject request')}</p>
                  {act !== 'approve' && (
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] font-medium text-slate-700">{t('Note')} <span className="text-red-500">*</span></span>
                      <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder={t('Explain the reason so the requester can act on it')} />
                    </label>
                  )}
                  <div>
                    <p className="mb-2.5 text-center text-[13px] font-medium text-slate-700">{t('Enter your 6-digit PIN to confirm')}</p>
                    <PinInput value={pin} onChange={setPin} autoFocus disabled={busy} />
                  </div>
                  {err && <ErrorBox message={err} />}
                  <div className="flex gap-2">
                    <Button variant="secondary" className="flex-1" onClick={() => { setAct(null); setPin(''); setErr(''); }} disabled={busy}>{t('Back')}</Button>
                    <Button className={cx('flex-1', act === 'reject' && '!bg-none !bg-red-600')} loading={busy} disabled={!ready} onClick={confirm}>
                      {act === 'approve' ? t('Approve') : act === 'return' ? t('Return') : t('Reject')}
                    </Button>
                  </div>
                </div>
              )}
              <a href={`/requests/${req.id}`} className="block text-center text-xs font-semibold text-brand-700 underline">{t('Review the full request first (sign-in required)')}</a>
            </div>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">© {new Date().getFullYear()} MEGA We care · {t('Payment approval')}</p>
      </div>
    </div>
  );
}
