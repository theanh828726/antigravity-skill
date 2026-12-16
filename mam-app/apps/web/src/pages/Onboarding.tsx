import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import type { Child } from '@mam/shared';
import { api, errorText } from '../lib/api';
import { useSession } from '../lib/session';
import { uid } from '../lib/format';
import { Button, Field, Input } from '../components/ui';
import { ChildForm } from '../components/family/ChildForm';
import { InvitePanel } from '../components/family/InvitePanel';
import { AuthLayout, FormError } from './AuthLayout';

/** Bắt đầu: đặt tên gia đình → thêm bé → (tuỳ chọn) mời người thân */
export function Onboarding() {
  const { me, refresh, selectFamily } = useSession();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [family, setFamily] = useState<{ id: string; name: string } | null>(null);
  const [name, setName] = useState(me ? `Nhà ${me.user.name.split(/\s+/).slice(-1)[0]}` : '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!me) return <Navigate to="/dang-nhap" replace />;
  // đã có gia đình và không chủ động tạo thêm
  if (me.families.length && !params.has('moi') && step === 1) return <Navigate to="/" replace />;

  async function createFamily(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const f = await api.post<{ id: string; name: string }>('/api/families', { id: uid(), name });
      setFamily(f);
      setStep(2);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function addChild(c: Child) {
    const r = await api.post<{ rejected: { message_vi: string }[] }>('/api/sync/push', { familyId: family!.id, changes: [{ entity: 'children', record: c }] });
    if (r.rejected.length) throw new Error(r.rejected[0].message_vi);
    localStorage.setItem(`mam:child:${family!.id}`, c.id);
    setStep(3);
  }

  async function finish() {
    await refresh();
    selectFamily(family!.id);
    nav('/', { replace: true });
  }

  const progress = (
    <ol className="mb-6 flex gap-2" aria-label={`Bước ${step} trên 3`}>
      {[1, 2, 3].map((i) => (
        <li key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-leaf' : 'bg-line'}`} aria-current={i === step ? 'step' : undefined} />
      ))}
    </ol>
  );

  if (step === 1)
    return (
      <AuthLayout title={`Chào ${me.user.name}!`} subtitle="Bắt đầu bằng việc đặt tên cho gia đình của bạn.">
        {progress}
        <form onSubmit={createFamily} className="flex flex-col gap-4" noValidate>
          <Field label="Tên gia đình" hint="Người thân sẽ thấy tên này khi được mời.">
            {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />}
          </Field>
          <FormError error={error} />
          <Button type="submit" size="lg" loading={busy} className="mt-2">
            Tiếp tục
          </Button>
        </form>
      </AuthLayout>
    );
  if (step === 2)
    return (
      <AuthLayout title="Thêm bé" subtitle="Bạn có thể thêm bé khác sau trong mục Gia đình.">
        {progress}
        <ChildForm familyId={family!.id} submitLabel="Lưu và tiếp tục" onSubmit={addChild} />
      </AuthLayout>
    );
  return (
    <AuthLayout title="Mời người cùng chăm" subtitle="Gửi liên kết cho vợ/chồng, ông bà hoặc người giúp việc. Bạn có thể làm việc này sau.">
      {progress}
      <InvitePanel familyId={family!.id} familyName={family!.name} />
      <Button size="lg" variant="primary" className="mt-8" onClick={() => void finish()}>
        Vào Mầm
      </Button>
    </AuthLayout>
  );
}
