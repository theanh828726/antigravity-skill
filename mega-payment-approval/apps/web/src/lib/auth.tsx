import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';

export type Role = 'requester' | 'approver' | 'accountant' | 'chief_accountant' | 'finance_director' | 'ceo';

export interface Me {
  id: number;
  email: string;
  fullName: string;
  isAdmin: boolean;
  hasPin: boolean;
  position: { id: number; name: string } | null;
  department: { id: number; name: string } | null;
  homeCompanyId: number | null;
  companies: { id: number; code: string; name: string; roles: Role[] }[];
}

interface AuthCtx {
  me: Me | null;
  loading: boolean;
  companyId: number | null;
  company: Me['companies'][number] | null;
  setCompanyId: (id: number) => void;
  roles: Role[];
  isViewer: boolean; // được xem toàn bộ phiếu của công ty
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>(null as any);
export const useAuth = () => useContext(Ctx);

const KEY = 'mega.companyId';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [companyId, setCid] = useState<number | null>(null);

  const pickCompany = useCallback((m: Me | null) => {
    if (!m) return setCid(null);
    let saved: number | null = null;
    try {
      saved = Number(localStorage.getItem(KEY)) || null;
    } catch {
      /* storage unavailable */
    }
    const valid = (id: number | null) => (id && m.companies.some((c) => c.id === id) ? id : null);
    setCid(valid(saved) ?? valid(m.homeCompanyId) ?? m.companies[0]?.id ?? null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const m = await api.get<Me>('/api/me');
      setMe(m);
      pickCompany(m);
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, [pickCompany]);

  useEffect(() => {
    refresh();
    const onExpired = () => setMe(null);
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, [refresh]);

  const value = useMemo<AuthCtx>(() => {
    const company = me?.companies.find((c) => c.id === companyId) ?? null;
    const roles = company?.roles ?? [];
    return {
      me,
      loading,
      companyId,
      company,
      roles,
      isViewer: !!me && (me.isAdmin || roles.some((r) => ['finance_director', 'ceo', 'accountant', 'chief_accountant'].includes(r))),
      setCompanyId: (id) => {
        setCid(id);
        try {
          localStorage.setItem(KEY, String(id));
        } catch {
          /* ignore */
        }
      },
      login: async (email, password) => {
        const m = await api.post<Me>('/api/auth/login', { email, password });
        setMe(m);
        pickCompany(m);
      },
      logout: async () => {
        await api.post('/api/auth/logout');
        setMe(null);
      },
      refresh,
    };
  }, [me, loading, companyId, pickCompany, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const ROLE_LABEL: Record<Role, string> = {
  requester: 'Người đề nghị',
  approver: 'Người duyệt',
  accountant: 'Kế toán',
  chief_accountant: 'Kế toán trưởng',
  finance_director: 'Giám đốc Tài chính',
  ceo: 'Tổng Giám đốc',
};
