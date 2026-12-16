import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errorText } from '../lib/api';
import { useSession, type Me } from '../lib/session';
import { Button, Field, Input } from '../components/ui';
import { AuthLayout, FormError } from './AuthLayout';
import { safeNext } from './Login';

export function Register() {
  const { me, setMe } = useSession();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (me) return <Navigate to={next} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError('Mật khẩu cần ít nhất 8 ký tự');
    setBusy(true);
    try {
      const m = await api.post<Me>('/api/auth/register', { name, email, password });
      setMe(m);
      nav(next === '/' ? '/bat-dau' : next, { replace: true });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Tạo tài khoản"
      subtitle="Mỗi người trong nhà dùng một tài khoản riêng để biết ai đã chăm bé."
      footer={
        <>
          Đã có tài khoản?{' '}
          <Link to={`/dang-nhap${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-leaf-deep underline-offset-2 hover:underline">
            Đăng nhập
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Tên của bạn" hint="Cả nhà sẽ thấy tên này, ví dụ “Mẹ Lan”.">
          {(id) => <Input id={id} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />}
        </Field>
        <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}</Field>
        <Field label="Mật khẩu" hint="Ít nhất 8 ký tự.">
          {(id) => <Input id={id} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />}
        </Field>
        <FormError error={error} />
        <Button type="submit" size="lg" loading={busy} className="mt-2">
          Tạo tài khoản
        </Button>
      </form>
    </AuthLayout>
  );
}
