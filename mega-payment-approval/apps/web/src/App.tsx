import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { LangProvider } from './lib/i18n';
import { Spinner, ToastProvider } from './components/ui';
import Layout from './components/Layout';
import Login from './pages/Login';
import Home from './pages/Home';
import Requests from './pages/Requests';
import RequestForm from './pages/RequestForm';
import RequestDetail from './pages/RequestDetail';
import Profile from './pages/Profile';
import Admin from './pages/admin/Admin';
import Approvals from './pages/Approvals';
import Accounting from './pages/Accounting';
import QuickApprove from './pages/QuickApprove';
const Dashboard = lazy(() => import('./pages/Dashboard'));
import Budgets from './pages/Budgets';
import Reports from './pages/Reports';

function Gate() {
  const { me, loading } = useAuth();
  if (loading) return <div className="grid min-h-full place-items-center"><Spinner /></div>;
  if (!me) return <Login />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="approvals" element={<Approvals />} />
        <Route path="accounting" element={<Accounting />} />
        <Route path="dashboard" element={<Suspense fallback={<Spinner />}><Dashboard /></Suspense>} />
        <Route path="budgets" element={<Budgets />} />
        <Route path="reports" element={<Reports />} />
        <Route path="requests" element={<Requests />} />
        <Route path="requests/new" element={<RequestForm />} />
        <Route path="requests/:id" element={<RequestDetail />} />
        <Route path="requests/:id/edit" element={<RequestForm />} />
        <Route path="profile" element={<Profile />} />
        <Route path="admin" element={me.isAdmin ? <Admin /> : <Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <LangProvider>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              <Route path="/q/:token" element={<QuickApprove />} />
              <Route path="*" element={<Gate />} />
            </Routes>
          </ToastProvider>
        </AuthProvider>
      </LangProvider>
    </BrowserRouter>
  );
}
