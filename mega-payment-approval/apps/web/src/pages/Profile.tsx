import { useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Card, CardHeader, ErrorBox, Field, Input, PageHeader, useToast } from '../components/ui';

export default function Profile() {
  const { me, refresh } = useAuth();
  const toast = useToast();
  const [cur, setCur] = useState(''); const [next, setNext] = useState(''); const [next2, setNext2] = useState('');
  const [pw, setPw] = useState(''); const [pin, setPin] = useState(''); const [pin2, setPin2] = useState('');
  const [e1, setE1] = useState(''); const [e2, setE2] = useState('');
  const [b1, setB1] = useState(false); const [b2, setB2] = useState(false);

  async function changePw(ev: FormEvent) {
    ev.preventDefault(); setE1('');
    if (next !== next2) return setE1('Mật khẩu nhập lại không khớp');
    setB1(true);
    try { await api.post('/api/me/password', { current: cur, next }); toast('ok', 'Đã đổi mật khẩu'); setCur(''); setNext(''); setNext2(''); }
    catch (err: any) { setE1(err.message); } finally { setB1(false); }
  }
  async function savePin(ev: FormEvent) {
    ev.preventDefault(); setE2('');
    if (pin !== pin2) return setE2('PIN nhập lại không khớp');
    setB2(true);
    try { await api.post('/api/me/pin', { password: pw, pin }); toast('ok', 'Đã lưu mã PIN'); setPw(''); setPin(''); setPin2(''); await refresh(); }
    catch (err: any) { setE2(err.message); } finally { setB2(false); }
  }

  return (
    <div className="fade-up">
      <PageHeader title="Tài khoản" desc={`${me?.fullName} · ${me?.email}`} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Mã PIN duyệt" desc="PIN 6 số dùng để xác nhận khi Duyệt, Từ chối hoặc Duyệt hàng loạt" action={me?.hasPin ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"><ShieldCheck className="size-3.5" /> Đã thiết lập</span> : <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">Chưa thiết lập</span>} />
          <form onSubmit={savePin} className="space-y-4 p-5">
            <Field label="Mật khẩu đăng nhập (để xác nhận)" required><Input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label={me?.hasPin ? 'PIN mới' : 'PIN'} required><Input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="••••••" className="tracking-[0.4em]" /></Field>
              <Field label="Nhập lại PIN" required><Input type="password" inputMode="numeric" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} placeholder="••••••" className="tracking-[0.4em]" /></Field>
            </div>
            {e2 && <ErrorBox message={e2} />}
            <Button type="submit" loading={b2} disabled={pin.length !== 6 || !pw} icon={<ShieldCheck className="size-4" />}>{me?.hasPin ? 'Đổi mã PIN' : 'Lưu mã PIN'}</Button>
            <p className="text-xs text-slate-500">Nhập sai PIN 5 lần sẽ bị khoá 15 phút. Quên PIN, liên hệ Admin để đặt lại.</p>
          </form>
        </Card>
        <Card>
          <CardHeader title="Đổi mật khẩu" desc="Tối thiểu 8 ký tự" />
          <form onSubmit={changePw} className="space-y-4 p-5">
            <Field label="Mật khẩu hiện tại" required><Input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
            <Field label="Mật khẩu mới" required><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
            <Field label="Nhập lại mật khẩu mới" required><Input type="password" autoComplete="new-password" value={next2} onChange={(e) => setNext2(e.target.value)} /></Field>
            {e1 && <ErrorBox message={e1} />}
            <Button type="submit" loading={b1} disabled={!cur || next.length < 8} icon={<KeyRound className="size-4" />}>Đổi mật khẩu</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
