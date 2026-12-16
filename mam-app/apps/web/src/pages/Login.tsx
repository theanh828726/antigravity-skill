import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errorText } from '../lib/api';
import { useSession, type Me } from '../lib/session';
import { Button, Field, Input } from '../components/ui';
import { AuthLayout, FormError } from './AuthLayout';

/** Chỉ cho phép quay lại đường dẫn nội bộ */
export const safeNext = (v: string | null) => (v && v.startsWith('/') && !v.startsWith('//') ? v : '/');

export function Login() {
  const { me, setMe } = useSession();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (me) return <Navigate to={next} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const m = await api.post<Me>('/api/auth/login', { email, password });
      setMe(m);
      nav(next, { replace: true });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Chào mừng trở lại"
      subtitle="Đăng nhập để cùng cả nhà theo dõi bé."
      footer={
        <>
          Chưa có tài khoản?{' '}
          <Link to={`/dang-ky${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-leaf-deep underline-offset-2 hover:underline">
            Tạo tài khoản
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}</Field>
        <Field label="Mật khẩu">{(id) => <Input id={id} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />}</Field>
        <FormError error={error} />
        <Button type="submit" size="lg" loading={busy} className="mt-2">
          Đăng nhập
        </Button>
      </form>
    </AuthLayout>
  );
}
