import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errorText } from '../lib/api';
import { useSession } from '../lib/session';
import { Button, Spinner } from '../components/ui';
import { AuthLayout, FormError } from './AuthLayout';

interface InviteInfo {
  familyName: string;
  invitedBy: string;
  role: 'parent' | 'caregiver';
  valid: boolean;
}
const ROLE_TEXT = { parent: 'Bố/Mẹ — xem và quản lý mọi thứ', caregiver: 'Người chăm — ghi nhật ký và đánh dấu việc đã làm' };

export function InviteAccept() {
  const { token = '' } = useParams();
  const { me, refresh, selectFamily } = useSession();
  const nav = useNavigate();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<InviteInfo>(`/api/invites/${encodeURIComponent(token)}`).then(setInfo, (e) => setError(errorText(e)));
  }, [token]);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const { familyId } = await api.post<{ familyId: string }>(`/api/invites/${encodeURIComponent(token)}/accept`);
      await refresh();
      selectFamily(familyId);
      nav('/', { replace: true });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const next = encodeURIComponent(`/moi/${token}`);
  if (!info && !error)
    return (
      <AuthLayout title="Lời mời vào gia đình">
        <Spinner />
      </AuthLayout>
    );
  if (!info || !info.valid)
    return (
      <AuthLayout title="Lời mời không còn hiệu lực" subtitle="Lời mời đã được dùng hoặc đã hết hạn sau 7 ngày. Hãy nhờ người mời gửi lại liên kết mới.">
        <FormError error={info ? null : error} />
        <Link to="/" className="mt-6 inline-block font-semibold text-leaf-deep">
          Về trang chính
        </Link>
      </AuthLayout>
    );

  return (
    <AuthLayout title={`Tham gia “${info.familyName}”`} subtitle={`${info.invitedBy} mời bạn cùng chăm bé trên Mầm.`}>
      <div className="rounded-card border border-line bg-paper p-4">
        <p className="text-sm text-muted">Vai trò của bạn</p>
        <p className="mt-1 font-semibold">{ROLE_TEXT[info.role]}</p>
      </div>
      <div className="mt-6 flex flex-col gap-3">
        <FormError error={error} />
        {me ? (
          <>
            <p className="text-[15px] text-muted">
              Đang đăng nhập: <span className="font-semibold text-ink">{me.user.name}</span>
            </p>
            <Button size="lg" onClick={() => void accept()} loading={busy}>
              Tham gia gia đình
            </Button>
          </>
        ) : (
          <>
            <Link to={`/dang-ky?next=${next}`} className="inline-flex min-h-13 items-center justify-center rounded-full bg-leaf px-6 font-semibold text-white night:text-[#1c1a17]">
              Tạo tài khoản để tham gia
            </Link>
            <Link to={`/dang-nhap?next=${next}`} className="inline-flex min-h-13 items-center justify-center rounded-full border border-line bg-paper px-6 font-semibold">
              Tôi đã có tài khoản
            </Link>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
