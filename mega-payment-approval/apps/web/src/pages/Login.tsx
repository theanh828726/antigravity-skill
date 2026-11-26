import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Mail, ShieldCheck, Workflow, BarChart3 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Button, ErrorBox } from '../components/ui';

const DEMO = [
  ['Người đề nghị', 'nv.kd1.hcm@mega.vn'],
  ['Kế toán', 'kt1.hcm@mega.vn'],
  ['Giám đốc TC', 'fd@mega.vn'],
  ['CEO', 'ceo@mega.vn'],
  ['Admin', 'admin@mega.vn'],
];

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err: any) {
      setError(err.message || 'Không đăng nhập được');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-full lg:grid-cols-[1.05fr_1fr]">
      {/* Panel thương hiệu */}
      <section className="bg-mega relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute -right-32 -top-24 size-[34rem] rounded-full bg-white/10 blur-sm" />
        <div aria-hidden className="absolute -bottom-40 -left-24 size-[30rem] rounded-[50%] bg-white/10" />
        <div aria-hidden className="absolute bottom-24 right-10 h-48 w-80 rotate-[-12deg] rounded-[50%] bg-white/10" />
        <div className="relative">
          <div className="inline-flex rounded-2xl bg-white px-5 py-3 shadow-lg">
            <img src="/mega-logo.png" alt="MEGA We care" className="h-11 w-auto" />
          </div>
        </div>
        <div className="relative max-w-md">
          <h1 className="text-4xl font-bold leading-tight tracking-tight">Duyệt thanh toán nhanh, minh bạch, đúng quy trình.</h1>
          <p className="mt-4 text-white/80">Một nơi duy nhất để đề nghị, phê duyệt và theo dõi mọi khoản chi của toàn hệ thống chi nhánh.</p>
          <ul className="mt-8 space-y-4 text-sm">
            {[
              [Workflow, 'Quy trình duyệt nhiều cấp theo chức danh'],
              [ShieldCheck, 'Xác nhận bằng mã PIN, lưu vết đầy đủ'],
              [BarChart3, 'Theo dõi ngân sách và thời gian xử lý theo thời gian thực'],
            ].map(([Icon, text]: any) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-xl bg-white/15"><Icon className="size-[18px]" /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/60">© {new Date().getFullYear()} MEGA We care · Megaverse</p>
      </section>

      {/* Form */}
      <section className="flex items-center justify-center px-6 py-12">
        <div className="fade-up w-full max-w-sm">
          <img src="/mega-logo.png" alt="MEGA We care" className="mb-8 h-10 w-auto lg:hidden" />
          <h2 className="text-2xl font-bold tracking-tight text-ink">Đăng nhập</h2>
          <p className="mt-1.5 text-sm text-slate-500">Sử dụng email công ty và mật khẩu được cấp.</p>

          <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-700">Email</span>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)}
                  placeholder="ten@mega.vn"
                  className="h-11 w-full rounded-xl bg-white pl-10 pr-3 text-sm ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-700">Mật khẩu</span>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={show ? 'text' : 'password'} autoComplete="current-password" required value={password}
                  onChange={(e) => setPassword(e.target.value)} placeholder="••••••••"
                  className="h-11 w-full rounded-xl bg-white pl-10 pr-11 text-sm ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </label>
            {error && <ErrorBox message={error} />}
            <Button type="submit" loading={busy} className="h-11 w-full">Đăng nhập</Button>
          </form>

          {import.meta.env.DEV && (
            <div className="mt-8 rounded-xl bg-brand-50 p-4 ring-1 ring-brand-100">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Tài khoản demo · mật khẩu Mega@2026</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {DEMO.map(([label, mail]) => (
                  <button key={mail} type="button" onClick={() => { setEmail(mail); setPassword('Mega@2026'); }}
                    className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-navy-800 ring-1 ring-brand-200 hover:bg-brand-100">
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
