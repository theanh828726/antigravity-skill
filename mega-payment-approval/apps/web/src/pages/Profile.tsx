import { useState, type FormEvent } from 'react';
import { CalendarRange, KeyRound, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useT } from '../lib/i18n';
import { fmtDate, todayInput, useFetch } from '../lib/format';
import { Button, Card, CardHeader, ErrorBox, Field, Input, LangSwitch, PageHeader, Select, Spinner, cx, useToast } from '../components/ui';

export default function Profile() {
  const { me, refresh } = useAuth();
  const t = useT();
  const toast = useToast();
  const [cur, setCur] = useState(''); const [next, setNext] = useState(''); const [next2, setNext2] = useState('');
  const [pw, setPw] = useState(''); const [pin, setPin] = useState(''); const [pin2, setPin2] = useState('');
  const [e1, setE1] = useState(''); const [e2, setE2] = useState('');
  const [b1, setB1] = useState(false); const [b2, setB2] = useState(false);

  async function changePw(ev: FormEvent) {
    ev.preventDefault(); setE1('');
    if (next !== next2) return setE1(t('The passwords do not match'));
    setB1(true);
    try { await api.post('/api/me/password', { current: cur, next }); toast('ok', t('Password changed')); await refresh(); setCur(''); setNext(''); setNext2(''); }
    catch (err: any) { setE1(err.message); } finally { setB1(false); }
  }
  async function savePin(ev: FormEvent) {
    ev.preventDefault(); setE2('');
    if (pin !== pin2) return setE2(t('The PINs do not match'));
    setB2(true);
    try { await api.post('/api/me/pin', { password: pw, pin }); toast('ok', t('PIN saved')); setPw(''); setPin(''); setPin2(''); await refresh(); }
    catch (err: any) { setE2(err.message); } finally { setB2(false); }
  }

  return (
    <div className="fade-up">
      <PageHeader title={t('Account')} desc={`${me?.fullName} · ${me?.email}`} actions={<div className="flex items-center gap-2 text-sm text-slate-500">{t('Language & email language')} <LangSwitch /></div>} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('Approval PIN')} desc={t('A 6-digit PIN confirms Approve, Return, Reject and batch approvals')}
            action={me?.hasPin
              ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"><ShieldCheck className="size-3.5" /> {t('Set')}</span>
              : <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">{t('Not set')}</span>} />
          <form onSubmit={savePin} className="space-y-4 p-5">
            <Field label={t('Sign-in password (to confirm)')} required><Input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label={me?.hasPin ? t('New PIN') : t('PIN')} required><Input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="••••••" className="tracking-[0.4em]" /></Field>
              <Field label={t('Repeat PIN')} required><Input type="password" inputMode="numeric" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} placeholder="••••••" className="tracking-[0.4em]" /></Field>
            </div>
            {e2 && <ErrorBox message={e2} />}
            <Button type="submit" loading={b2} disabled={pin.length !== 6 || !pw} icon={<ShieldCheck className="size-4" />}>{me?.hasPin ? t('Change PIN') : t('Save PIN')}</Button>
            <p className="text-xs text-slate-500">{t('5 wrong attempts lock the PIN for 15 minutes. If you forget it, ask an administrator to reset it.')}</p>
          </form>
        </Card>

        <Card>
          <CardHeader title={t('Change password')} desc={t('At least 8 characters')} />
          <form onSubmit={changePw} className="space-y-4 p-5">
            <Field label={t('Current password')} required><Input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
            <Field label={t('New password')} required><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
            <Field label={t('Repeat new password')} required><Input type="password" autoComplete="new-password" value={next2} onChange={(e) => setNext2(e.target.value)} /></Field>
            {e1 && <ErrorBox message={e1} />}
            <Button type="submit" loading={b1} disabled={!cur || next.length < 8} icon={<KeyRound className="size-4" />}>{t('Change password')}</Button>
          </form>
        </Card>
      </div>

      <Delegations />
    </div>
  );
}

function Delegations() {
  const { me } = useAuth();
  const t = useT();
  const toast = useToast();
  const list = useFetch<{ items: any[] }>('/api/delegations');
  const cands = useFetch<{ id: number; full_name: string; email: string }[]>('/api/delegations/candidates');
  const [delegate, setDelegate] = useState('');
  const [from, setFrom] = useState(todayInput());
  const [to, setTo] = useState(todayInput());
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function add(ev: FormEvent) {
    ev.preventDefault(); setErr(''); setBusy(true);
    try {
      await api.post('/api/delegations', { delegateId: Number(delegate), fromDate: from, toDate: to, note: note || undefined });
      toast('ok', t('Delegation created')); setDelegate(''); setNote(''); list.reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function revoke(id: number) {
    try { await api.post(`/api/delegations/${id}/revoke`, {}); toast('ok', t('Delegation revoked')); list.reload(); } catch (e: any) { toast('err', e.message); }
  }
  const clean = (n: string) => n.replace(/\s*\(.*\)/, '');

  return (
    <Card className="mt-5">
      <CardHeader title={t('Approval delegation')} desc={t('While you are away, a colleague can approve on your behalf. Every action records who acted for whom.')} />
      <div className="grid gap-6 p-5 lg:grid-cols-[1fr_1.2fr]">
        <form onSubmit={add} className="space-y-4">
          <Field label={t('Delegate to')} required>
            <Select value={delegate} onChange={(e) => setDelegate(e.target.value)}>
              <option value="">{t('— Select a colleague —')}</option>
              {cands.data?.map((c) => <option key={c.id} value={c.id}>{clean(c.full_name)} · {c.email}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('From')} required><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label={t('To')} required><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
          <Field label={t('Note')}><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('e.g. Annual leave')} maxLength={500} /></Field>
          {err && <ErrorBox message={err} />}
          <Button type="submit" loading={busy} disabled={!delegate} icon={<UserPlus className="size-4" />}>{t('Delegate')}</Button>
        </form>

        <div>
          {list.loading ? <Spinner /> : !list.data?.items.length ? (
            <div className="grid h-full place-items-center rounded-xl border-2 border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              <div><CalendarRange className="mx-auto mb-2 size-6 text-brand-500" />{t('No delegations')}</div>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
              {list.data.items.map((d) => {
                const outgoing = d.delegator_id === me?.id;
                return (
                  <li key={d.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-semibold">{outgoing ? t('You → {name}', { name: clean(d.delegate_name) }) : t('{name} → You', { name: clean(d.delegator_name) })}</p>
                      <p className="text-xs text-slate-500">{fmtDate(d.from_date)} – {fmtDate(d.to_date)}{d.note ? ` · ${d.note}` : ''}</p>
                    </div>
                    <span className={cx('rounded-full px-2.5 py-1 text-xs font-semibold', !d.active ? 'bg-slate-100 text-slate-500' : d.in_effect ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700')}>
                      {!d.active ? t('Revoked') : d.in_effect ? t('Active') : t('Scheduled')}
                    </span>
                    {outgoing && d.active && <button onClick={() => revoke(d.id)} aria-label={t('Revoke')} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}
