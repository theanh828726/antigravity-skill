import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemeMode = 'light' | 'night' | 'auto';
const KEY = 'mam:theme';
/** Tự động: chế độ đêm từ 21h đến 6h */
const isNightHour = () => {
  const h = new Date().getHours();
  return h >= 21 || h < 6;
};
const Ctx = createContext<{ mode: ThemeMode; setMode: (m: ThemeMode) => void; night: boolean }>(null as any);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => (localStorage.getItem(KEY) as ThemeMode) ?? 'auto');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 60_000);
    return () => clearInterval(t);
  }, []);
  const night = mode === 'night' || (mode === 'auto' && isNightHour());
  useEffect(() => {
    document.documentElement.dataset.theme = night ? 'night' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#1C1A17' : '#4E8B57');
  }, [night, tick]);
  const setMode = (m: ThemeMode) => {
    localStorage.setItem(KEY, m);
    setModeState(m);
  };
  return <Ctx.Provider value={{ mode, setMode, night }}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
