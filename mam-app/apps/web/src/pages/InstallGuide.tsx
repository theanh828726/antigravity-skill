import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, MoreVertical, PlusSquare, Share } from 'lucide-react';
import { Button, Card } from '../components/ui';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Hướng dẫn thêm Mầm vào màn hình chính (iPhone / Android) */
export function InstallGuide() {
  const nav = useNavigate();
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(window.matchMedia('(display-mode: standalone)').matches);
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);

  return (
    <div className="safe-top mx-auto max-w-[480px] px-4 pb-12">
      <div className="flex items-center gap-1 pt-2">
        <button onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="Quay lại" className="grid h-11 w-11 place-items-center rounded-full hover:bg-leaf-soft">
          <ArrowLeft size={22} aria-hidden />
        </button>
        <h1 className="text-[22px] font-bold tracking-tight">Cài Mầm lên điện thoại</h1>
      </div>
      <p className="mt-2 px-1 text-[15px] text-muted">Cài lên màn hình chính để mở nhanh như ứng dụng, dùng được khi mất mạng và nhận thông báo nhắc việc, nhắc lịch tiêm.</p>

      {installed && <Card className="mt-4 border-leaf/40 bg-leaf-soft font-medium text-leaf-deep">Mầm đã được cài trên thiết bị này.</Card>}
      {evt && !installed && (
        <Button size="lg" className="mt-4" onClick={() => void evt.prompt().then(() => evt.userChoice).then((c) => c.outcome === 'accepted' && setInstalled(true))}>
          Cài đặt ngay
        </Button>
      )}

      <Card className={`mt-4 ${ios ? 'border-leaf/50' : ''}`}>
        <h2 className="font-semibold">iPhone / iPad (Safari)</h2>
        <ol className="mt-3 flex flex-col gap-3 text-[15px]">
          <Step n={1}>Mở Mầm bằng <b>Safari</b> (iOS 16.4 trở lên để nhận thông báo).</Step>
          <Step n={2}>
            Bấm nút <b>Chia sẻ</b> <Share size={16} className="inline align-[-2px]" aria-label="biểu tượng chia sẻ" /> ở thanh dưới.
          </Step>
          <Step n={3}>
            Chọn <b>Thêm vào MH chính</b> <PlusSquare size={16} className="inline align-[-2px]" aria-label="biểu tượng thêm" />, rồi bấm <b>Thêm</b>.
          </Step>
          <Step n={4}>Mở Mầm từ biểu tượng trên màn hình chính, vào Gia đình → Cài đặt → Bật thông báo.</Step>
        </ol>
      </Card>
      <Card className={`mt-3 ${!ios ? 'border-leaf/50' : ''}`}>
        <h2 className="font-semibold">Android (Chrome)</h2>
        <ol className="mt-3 flex flex-col gap-3 text-[15px]">
          <Step n={1}>Mở Mầm bằng <b>Chrome</b>.</Step>
          <Step n={2}>
            Bấm menu <MoreVertical size={16} className="inline align-[-2px]" aria-label="biểu tượng menu" /> ở góc trên bên phải.
          </Step>
          <Step n={3}>Chọn <b>Thêm vào màn hình chính</b> hoặc <b>Cài đặt ứng dụng</b>.</Step>
          <Step n={4}>Mở Mầm, vào Gia đình → Cài đặt → Bật thông báo.</Step>
        </ol>
      </Card>
    </div>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-leaf-soft text-sm font-semibold text-leaf-deep">{n}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}
