import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { FamilyProvider, Splash } from './lib/family';
import { useSession } from './lib/session';
import { Shell } from './components/Shell';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { InviteAccept } from './pages/InviteAccept';
import { Onboarding } from './pages/Onboarding';
import { Today } from './pages/Today';
import { History } from './pages/History';
import { CareTogether } from './pages/CareTogether';
import { Vaccines } from './pages/Vaccines';
import { VaccinePrint } from './pages/VaccinePrint';
import { Family } from './pages/Family';
import { Settings } from './pages/Settings';
import { InstallGuide } from './pages/InstallGuide';
import { NotFound } from './pages/NotFound';

// recharts nặng: chỉ tải khi mở Thống kê
const Stats = lazy(() => import('./pages/Stats').then((m) => ({ default: m.Stats })));

/** Cần đăng nhập; chưa có gia đình thì sang Bắt đầu */
function RequireFamily() {
  const { me, loading, familyId } = useSession();
  const loc = useLocation();
  if (!me) return loading ? <Splash /> : <Navigate to={`/dang-nhap?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (!me.families.length) return <Navigate to="/bat-dau" replace />;
  if (!familyId) return <Splash />;
  return (
    <FamilyProvider key={familyId}>
      <Outlet />
    </FamilyProvider>
  );
}

const lazyPage = (node: ReactNode) => <Suspense fallback={<Splash />}>{node}</Suspense>;

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/dang-nhap" element={<Login />} />
        <Route path="/dang-ky" element={<Register />} />
        <Route path="/moi/:token" element={<InviteAccept />} />
        <Route path="/bat-dau" element={<Onboarding />} />
        <Route path="/huong-dan-cai-dat" element={<InstallGuide />} />
        <Route element={<RequireFamily />}>
          <Route path="/tiem-chung/in" element={<VaccinePrint />} />
          <Route element={<Shell />}>
            <Route index element={<Today />} />
            <Route path="/lich-su" element={<History />} />
            <Route path="/thong-ke" element={lazyPage(<Stats />)} />
            <Route path="/cung-cham" element={<CareTogether />} />
            <Route path="/tiem-chung" element={<Vaccines />} />
            <Route path="/gia-dinh" element={<Family />} />
            <Route path="/cai-dat" element={<Settings />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
