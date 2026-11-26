import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { VI } from './vi';

export type Lang = 'en' | 'vi';
const KEY = 'mega.lang';

function initial(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'vi' || v === 'en') return v;
  } catch {
    /* storage unavailable */
  }
  return 'en'; // English is the default
}

let current: Lang = initial();
export const getLang = () => current;
export const localeOf = (l: Lang = current) => (l === 'vi' ? 'vi-VN' : 'en-GB');

/** Source strings are English. Vietnamese comes from the VI dictionary; missing keys fall back to English. */
// English singular forms, used when the count is exactly 1 (Vietnamese has no plural).
const SINGULAR: Record<string, string> = {
  '{n} requests waiting': '{n} request waiting',
  '{n} requests': '{n} request',
  '{n} requests are waiting for your approval': '{n} request is waiting for your approval',
  '{n} approved requests are ready for payment': '{n} approved request is ready for payment',
  '{n} requests · {amount} in total': '{n} request · {amount} in total',
  '{n} fields': '{n} field',
  '{n} items': '{n} item',
  '{ok} requests {label}': '{ok} request {label}',
};

export function translate(en: string, lang: Lang, params?: Record<string, string | number>): string {
  const src = en;
  if (lang === 'en' && SINGULAR[en] && (params?.n === 1 || params?.ok === 1)) en = SINGULAR[en];
  if (import.meta.env.DEV && lang === 'vi' && src && !(src in VI) && /[a-z]{3}/i.test(en)) console.warn('[i18n-missing]', src);
  let s = lang === 'vi' ? (VI[src] ?? src) : en;
  if (params) s = s.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ''));
  return s;
}

interface Ctx { lang: Lang; setLang: (l: Lang) => void }
const LangCtx = createContext<Ctx>({ lang: 'en', setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(current);
  const setLang = useCallback((l: Lang) => {
    current = l;
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = l;
    set(l);
  }, []);
  useEffect(() => {
    document.documentElement.lang = current;
  }, []);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);

export function useT() {
  const { lang } = useLang();
  return useCallback((en: string, params?: Record<string, string | number>) => translate(en, lang, params), [lang]);
}

/** Pick the localized column of a catalog row: `name` (EN) or `name_vi` (VI, falls back to EN). */
export function useLoc() {
  const { lang } = useLang();
  return useCallback(
    (o: any, field = 'name'): string => (lang === 'vi' && o?.[`${field}_vi`] ? o[`${field}_vi`] : (o?.[field] ?? '')),
    [lang],
  );
}
