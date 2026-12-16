import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { api, errorText } from '../../lib/api';
import { Button, Segmented, useToast } from '../ui';

/** Tạo liên kết mời (hạn 7 ngày, dùng một lần) và chia sẻ */
export function InvitePanel({ familyId, familyName }: { familyId: string; familyName: string }) {
  const toast = useToast();
  const [role, setRole] = useState<'parent' | 'caregiver'>('caregiver');
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function create() {
    setBusy(true);
    try {
      const r = await api.post<{ url: string }>(`/api/families/${familyId}/invites`, { role });
      // dùng origin hiện tại để liên kết luôn mở đúng nơi đang chạy app
      setLink(`${location.origin}${new URL(r.url).pathname}`);
      setCopied(false);
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast('Đã chép liên kết mời', 'success');
    } catch {
      toast('Không chép được, hãy giữ ngón tay lên liên kết để chép', 'error');
    }
  }
  async function share() {
    if (!link) return;
    try {
      await navigator.share({ title: 'Mời vào Mầm', text: `Mời bạn cùng chăm bé trong gia đình “${familyName}” trên Mầm`, url: link });
    } catch {
      /* người dùng huỷ chia sẻ */
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Segmented label="Vai trò người được mời" value={role} onChange={(v) => { setRole(v); setLink(null); }} options={[{ value: 'caregiver', label: 'Người chăm' }, { value: 'parent', label: 'Bố/Mẹ' }]} />
      <p className="text-sm text-muted">{role === 'parent' ? 'Bố/Mẹ xem và quản lý mọi thứ: bé, việc, lịch tiêm, thành viên.' : 'Người chăm (ông bà, người giúp việc) ghi nhật ký và đánh dấu việc đã làm.'}</p>
      {link ? (
        <>
          <p className="break-all rounded-xl border border-line bg-cream px-3 py-2.5 text-[15px]" aria-label="Liên kết mời">
            {link}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => void copy()}>
              {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />} {copied ? 'Đã chép' : 'Chép liên kết'}
            </Button>
            {'share' in navigator && (
              <Button className="flex-1" onClick={() => void share()}>
                <Share2 size={18} aria-hidden /> Chia sẻ…
              </Button>
            )}
          </div>
          <p className="text-sm text-muted">Liên kết dùng được một lần, hết hạn sau 7 ngày.</p>
        </>
      ) : (
        <Button variant="soft" onClick={() => void create()} loading={busy}>
          Tạo liên kết mời
        </Button>
      )}
    </div>
  );
}
