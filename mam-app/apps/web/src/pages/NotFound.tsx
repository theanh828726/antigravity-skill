import { Link } from 'react-router-dom';
import { AuthLayout } from './AuthLayout';

export function NotFound() {
  return (
    <AuthLayout title="Không tìm thấy trang" subtitle="Đường dẫn có thể đã sai hoặc trang đã được chuyển.">
      <Link to="/" className="inline-flex min-h-12 items-center rounded-full bg-leaf px-6 font-semibold text-white night:text-[#1c1a17]">
        Về trang chính
      </Link>
    </AuthLayout>
  );
}
