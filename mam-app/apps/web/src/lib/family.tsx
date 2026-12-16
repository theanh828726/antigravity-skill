import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { localDate, type Child, type Member, type Role } from '@mam/shared';
import { FamilyStore } from './store';
import { SyncEngine, type SyncStatus } from './sync';
import { useSession } from './session';
import { useToast } from '../components/ui';

interface FamilyCtx {
  store: FamilyStore;
  sync: SyncEngine;
  familyId: string;
  role: Role;
  userId: number;
  children: Child[];
  child: Child | null;
  selectChild: (id: string) => void;
  members: Member[];
  memberOf: (userId: number | null | undefined) => Member | undefined;
  today: string;
}
const Ctx = createContext<FamilyCtx | null>(null);

/** Mở kho offline + đồng bộ cho gia đình đang chọn */
export function FamilyProvider({ children: content }: { children: ReactNode }) {
  const { me, familyId } = useSession();
  const toast = useToast();
  const [state, setState] = useState<{ store: FamilyStore; sync: SyncEngine } | null>(null);

  useEffect(() => {
    if (!familyId) return;
    let alive = true;
    let opened: { store: FamilyStore; sync: SyncEngine } | null = null;
    void FamilyStore.open(familyId).then((store) => {
      if (!alive) return store.close();
      const sync = new SyncEngine(store);
      sync.onRejected = (msgs) => msgs.forEach((m) => toast(m, 'error'));
      sync.start();
      opened = { store, sync };
      setState(opened);
    });
    return () => {
      alive = false;
      opened?.sync.stop();
      opened?.store.close();
      setState(null);
    };
  }, [familyId, toast]);

  if (!state || !me || !familyId) return <Splash />;
  return (
    <Inner store={state.store} sync={state.sync} familyId={familyId} userId={me.user.id} fallbackRole={me.families.find((f) => f.id === familyId)?.role ?? 'caregiver'}>
      {content}
    </Inner>
  );
}

function Inner({ store, sync, familyId, userId, fallbackRole, children: content }: { store: FamilyStore; sync: SyncEngine; familyId: string; userId: number; fallbackRole: Role; children: ReactNode }) {
  const version = useSyncExternalStore(store.subscribe, () => store.version);
  const [childId, setChildId] = useState<string | null>(() => localStorage.getItem(`mam:child:${familyId}`));
  const [today, setToday] = useState(localDate());
  useEffect(() => {
    const t = setInterval(() => setToday(localDate()), 30_000);
    return () => clearInterval(t);
  }, []);

  const value = useMemo<FamilyCtx>(() => {
    const kids = store.all('children').sort((a, b) => a.birth_date.localeCompare(b.birth_date));
    const child = kids.find((c) => c.id === childId) ?? kids[0] ?? null;
    const members = store.members;
    const role = members.find((m) => m.user_id === userId)?.role ?? fallbackRole;
    return {
      store, sync, familyId, role, userId, children: kids, child, members, today,
      memberOf: (id) => members.find((m) => m.user_id === id),
      selectChild: (id) => {
        localStorage.setItem(`mam:child:${familyId}`, id);
        setChildId(id);
      },
    };
    // version: tính lại khi kho thay đổi
  }, [store, sync, familyId, userId, fallbackRole, childId, today, version]);

  return <Ctx.Provider value={value}>{content}</Ctx.Provider>;
}

export function useFamily() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useFamily ngoài FamilyProvider');
  return c;
}

/** Đọc dữ liệu từ kho, tự cập nhật khi kho đổi */
export function useStoreVersion() {
  const { store } = useFamily();
  return useSyncExternalStore(store.subscribe, () => store.version);
}

export function useSyncStatus(): SyncStatus {
  const { sync } = useFamily();
  return useSyncExternalStore(sync.subscribe, () => sync.status);
}

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center bg-cream" role="status" aria-label="Đang tải">
      <img src="/favicon.svg" alt="" className="h-14 w-14 animate-pulse rounded-full" />
    </div>
  );
}
