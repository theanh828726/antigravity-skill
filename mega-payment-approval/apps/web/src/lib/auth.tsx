import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import { getLang, useLang } from './i18n';

export type Role = 'requester' | 'approver' | 'branch_director' | 'accountant' | 'chief_accountant' | 'finance_director' | 'ceo';

export interface Me {
  id: number;
  email: string;
  fullName: string;
  isAdmin: boolean;
  hasPin: boolean;
  mustChangePw: boolean;
  lang: 'en' | 'vi';
  position: { id: number; name: string; name_vi: string | null } | null;
  department: { id: number; name: string; name_vi: string | null } | null;
  homeCompanyId: number | null;
  companies: { id: number; code: string; name: string; name_vi: string | null; roles: Role[] }[];
}

interface AuthCtx {
  me: Me | null;
  loading: boolean;
  companyId: number | null;
  company: Me['companies'][number] | null;
  setCompanyId: (id: number) => void;
  roles: Role[];
  isViewer: boolean; // can see all requests of the company
  isAccounting: boolean;
  isChief: boolean;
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
  const { setLang } = useLang();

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
      setLang(m.lang);
      pickCompany(m);
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, [pickCompany, setLang]);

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
      isViewer: !!me && (me.isAdmin || roles.some((r) => ['finance_director', 'ceo', 'accountant', 'chief_accountant', 'branch_director'].includes(r))),
      isAccounting: !!me && (me.isAdmin || roles.some((r) => ['accountant', 'chief_accountant'].includes(r))),
      isChief: !!me && (me.isAdmin || roles.includes('chief_accountant')),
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
        let explicit = false;
        try { explicit = sessionStorage.getItem('mega.lang.explicit') === '1'; } catch { /* ignore */ }
        if (explicit) api.put('/api/me/lang', { lang: getLang() }).catch(() => {}); // user's explicit choice on this device wins
        else setLang(m.lang);
        pickCompany(m);
      },
      logout: async () => {
        await api.post('/api/auth/logout');
        setMe(null);
      },
      refresh,
    };
  }, [me, loading, companyId, pickCompany, refresh, setLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// English source labels; render with t().
export const ROLE_LABEL: Record<Role, string> = {
  requester: 'Requester',
  approver: 'Department head',
  branch_director: 'Branch director',
  accountant: 'Accountant',
  chief_accountant: 'Chief accountant',
  finance_director: 'Finance director',
  ceo: 'CEO',
};
