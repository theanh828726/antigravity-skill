import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Role } from '@mam/shared';
import { api, ApiError } from './api';

export interface MeFamily {
  id: string;
  name: string;
  role: Role;
  nickname: string | null;
  color: string;
}
export interface Me {
  user: { id: number; email: string; name: string };
  families: MeFamily[];
}
interface SessionCtx {
  me: Me | null;
  loading: boolean;
  /** true khi không gọi được server (offline) nhưng có phiên đã lưu */
  offline: boolean;
  setMe: (m: Me | null) => void;
  refresh: () => Promise<Me | null>;
  logout: () => Promise<void>;
  familyId: string | null;
  selectFamily: (id: string) => void;
}
const Ctx = createContext<SessionCtx>(null as any);
const CACHE = 'mam:me';
const FAMILY = 'mam:family';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMeState] = useState<Me | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(CACHE) ?? 'null');
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [familyId, setFamilyId] = useState<string | null>(() => localStorage.getItem(FAMILY));

  const setMe = useCallback((m: Me | null) => {
    setMeState(m);
    if (m) localStorage.setItem(CACHE, JSON.stringify(m));
    else localStorage.removeItem(CACHE);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const m = await api.get<Me>('/api/me');
      setMe(m);
      setOffline(false);
      return m;
    } catch (e) {
      if (e instanceof ApiError && e.offline) {
        setOffline(true);
        return null;
      }
      setMe(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [setMe]);

  useEffect(() => {
    void refresh();
    const expired = () => setMe(null);
    window.addEventListener('mam:auth-expired', expired);
    return () => window.removeEventListener('mam:auth-expired', expired);
  }, [refresh, setMe]);

  // Gia đình đang chọn phải là một trong các gia đình của người dùng
  useEffect(() => {
    if (!me) return;
    if (!familyId || !me.families.some((f) => f.id === familyId)) {
      const first = me.families[0]?.id ?? null;
      setFamilyId(first);
      if (first) localStorage.setItem(FAMILY, first);
      else localStorage.removeItem(FAMILY);
    }
  }, [me, familyId]);

  const selectFamily = (id: string) => {
    localStorage.setItem(FAMILY, id);
    setFamilyId(id);
  };

  const logout = async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      /* vẫn xoá phiên cục bộ */
    }
    localStorage.removeItem(FAMILY);
    setMe(null);
  };

  return <Ctx.Provider value={{ me, loading, offline, setMe, refresh, logout, familyId, selectFamily }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
