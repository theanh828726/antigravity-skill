import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, ChevronRight, Download, LogOut, Moon, Smartphone, Trash2 } from 'lucide-react';
import { can } from '@mam/shared';
import { api, errorText } from '../lib/api';
import { useFamily } from '../lib/family';
import { useSession } from '../lib/session';
import { useTheme, type ThemeMode } from '../lib/theme';
import { disablePush, enablePush, pushState, type PushState } from '../lib/push';
import { Button, Card, Field, Input, Section, Segmented, Sheet, Spinner, useToast } from '../components/ui';
import { PageHeader } from './History';

const PUSH_TEXT: Record<PushState, string> = {
  on: 'Đang bật trên thiết bị này.',
  off: 'Đang tắt trên thiết bị này.',
  denied: 'Trình duyệt đang chặn thông báo của Mầm. Mở cài đặt trình duyệt để cho phép lại.',
  unsupported: 'Trình duyệt này không hỗ trợ thông báo đẩy.',
  'needs-install': 'Trên iPhone, hãy thêm Mầm vào Màn hình chính rồi mở từ đó để bật thông báo.',
  'server-off': 'Máy chủ chưa cấu hình thông báo đẩy.',
};

export function Settings() {
  const { me, logout } = useSession();
  const { role, familyId, store } = useFamily();
  const { mode, setMode } = useTheme();
  const toast = useToast();
  const [push, setPush] = useState<PushState | null>(null);
  const [prefs, setPrefs] = useState<{ push_tasks: boolean; push_vaccines: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void pushState().then(setPush);
    api.get<{ push_tasks: boolean; push_vaccines: boolean }>('/api/settings').then(setPrefs, () => undefined);
  }, []);

  async function togglePush() {
    setBusy(true);
    try {
      if (push === 'on') await disablePush();
      else await enablePush();
      setPush(await pushState());
    } catch (e) {
      toast(e instanceof Error && !('status' in e) ? e.message : errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  }
  async function savePrefs(next: { push_tasks: boolean; push_vaccines: boolean }) {
    const prev = prefs;
    setPrefs(next);
    try {
      await api.put('/api/settings', next);
    } catch (e) {
      setPrefs(prev);
      toast(errorText(e), 'error');
    }
  }
  async function test() {
    try {
      await api.post('/api/push/test');
      toast('Đã gửi thông báo thử, kiểm tra điện thoại nhé', 'success');
    } catch (e) {
      toast(errorText(e), 'error');
    }
  }

  return (
    <div>
      <PageHeader title="Cài đặt" back="/gia-dinh" />

      <Section title="Giao diện">
        <Card>
          <div className="mb-2 flex items-center gap-2 font-medium">
            <Moon size={18} aria-hidden /> Chế độ hiển thị
          </div>
          <Segmented<ThemeMode> label="Chế độ hiển thị" value={mode} onChange={setMode} options={[{ value: 'auto', label: 'Tự động' }, { value: 'light', label: 'Sáng' }, { value: 'night', label: 'Đêm' }]} />
          <p className="mt-2 text-sm text-muted">Tự động chuyển sang nền tối ấm từ 21h đến 6h để đỡ chói khi cho bé bú đêm.</p>
        </Card>
      </Section>

      <Section title="Thông báo">
        <Card className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <Bell size={20} className="mt-0.5 text-leaf" aria-hidden />
            <div className="flex-1">
              <p className="font-medium">Thông báo trên thiết bị này</p>
              <p className="text-sm text-muted">{push ? PUSH_TEXT[push] : 'Đang kiểm tra…'}</p>
            </div>
            {!push && <Spinner />}
          </div>
          {(push === 'on' || push === 'off') && (
            <Button variant={push === 'on' ? 'secondary' : 'primary'} loading={busy} onClick={() => void togglePush()}>
              {push === 'on' ? 'Tắt thông báo' : 'Bật thông báo'}
            </Button>
          )}
          {push === 'needs-install' && (
            <Link to="/huong-dan-cai-dat" className="inline-flex min-h-11 items-center justify-center rounded-full bg-leaf-soft px-5 font-semibold text-leaf-deep">
              Xem cách cài lên Màn hình chính
            </Link>
          )}
          {prefs && (
            <div className="flex flex-col divide-y divide-line rounded-xl border border-line">
              <Toggle label="Nhắc việc được giao" hint="5 phút trước giờ việc" checked={prefs.push_tasks} onChange={(v) => void savePrefs({ ...prefs, push_tasks: v })} />
              <Toggle label="Nhắc lịch hẹn tiêm" hint="Trước ngày hẹn 3 ngày và 1 ngày, lúc 8 giờ sáng" checked={prefs.push_vaccines} onChange={(v) => void savePrefs({ ...prefs, push_vaccines: v })} />
            </div>
          )}
          {push === 'on' && (
            <Button variant="ghost" onClick={() => void test()}>
              Gửi thông báo thử
            </Button>
          )}
        </Card>
      </Section>

      <Section title="Ứng dụng">
        <Card className="p-1">
          <Link to="/huong-dan-cai-dat" className="flex min-h-14 items-center gap-3 rounded-xl px-3 hover:bg-leaf-soft/60">
            <Smartphone size={20} className="text-leaf" aria-hidden />
            <span className="flex-1 font-medium">Cài Mầm lên điện thoại</span>
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </Link>
          {can(role, 'exportData') && (
            <a href={`/api/families/${familyId}/export`} download className="flex min-h-14 items-center gap-3 rounded-xl px-3 hover:bg-leaf-soft/60">
              <Download size={20} className="text-leaf" aria-hidden />
              <span className="flex-1">
                <span className="block font-medium">Tải toàn bộ dữ liệu</span>
                <span className="block text-sm text-muted">File JSON để lưu trữ hoặc chuyển đi</span>
              </span>
            </a>
          )}
        </Card>
      </Section>

      <Section title="Tài khoản">
        <Card className="flex flex-col gap-3">
          <div>
            <p className="font-semibold">{me?.user.name}</p>
            <p className="text-sm text-muted">{me?.user.email}</p>
          </div>
          <Button variant="secondary" onClick={() => void logout()}>
            <LogOut size={18} aria-hidden /> Đăng xuất
          </Button>
        </Card>
      </Section>

      {can(role, 'manageFamily') && (
        <Section title="Vùng nguy hiểm">
          <Card className="border-danger/30">
            <p className="text-[15px]">Xoá gia đình “{store.familyName}” cùng toàn bộ nhật ký, việc, lịch tiêm. Không thể khôi phục.</p>
            <Button variant="ghost" className="mt-2 w-full text-danger" onClick={() => setDeleting(true)}>
              <Trash2 size={18} aria-hidden /> Xoá gia đình
            </Button>
          </Card>
        </Section>
      )}
      <p className="mt-8 text-center text-xs text-muted">Mầm · phiên bản {__APP_VERSION__}</p>
      <DeleteFamilySheet open={deleting} onClose={() => setDeleting(false)} />
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2">
      <span className="flex-1">
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
      <input type="checkbox" role="switch" className="h-6 w-11 cursor-pointer appearance-none rounded-full bg-line transition before:block before:h-5 before:w-5 before:translate-x-0.5 before:rounded-full before:bg-paper before:shadow before:transition checked:bg-leaf checked:before:translate-x-[22px]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function DeleteFamilySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { familyId, store } = useFamily();
  const { refresh } = useSession();
  const nav = useNavigate();
  const toast = useToast();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await api.del(`/api/families/${familyId}`, { confirmName: name });
      indexedDB.deleteDatabase(`mam-${familyId}`);
      toast('Đã xoá gia đình', 'success');
      await refresh();
      nav('/', { replace: true });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Xoá gia đình" footer={<Button size="lg" variant="danger" loading={busy} disabled={name.trim() !== store.familyName.trim()} onClick={() => void confirm()}>Xoá vĩnh viễn</Button>}>
      <p className="mb-4 text-[15px]">Nên tải dữ liệu về trước. Nhập lại tên gia đình để xác nhận:</p>
      <Field label={`Nhập “${store.familyName}”`} error={error}>
        {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />}
      </Field>
    </Sheet>
  );
}
