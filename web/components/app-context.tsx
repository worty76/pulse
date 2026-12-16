'use client';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useDay, useFocusFx, useSettings, useUpdateFocusFx, useUpdateSettings } from '../lib/api/hooks';
import { resetDemoDB } from '../lib/api/demo-mock';
import { DEFAULT_FOCUS_FX, type FocusFx } from '../lib/focus';
import type { Settings } from '../lib/api/client';
import { useFocus, type FocusController } from './focus';

export type ModalState = { type: 'palette' | 'settings' | 'keys' | 'habit' | 'goal' } | null;

type Ui = {
  /** The server's today, in the user's timezone. Undefined until the first response. */
  today: string | undefined;
  /** The day shown on Today. */
  date: string | undefined;
  /** What to ask the API for: "today" or a concrete date. */
  dayKey: string;
  setViewDate: (d: string) => void;
  drawer: string | null;
  openDrawer: (id: string) => void;
  closeDrawer: () => void;
  modal: ModalState;
  openModal: (m: NonNullable<ModalState>) => void;
  closeModal: () => void;
  toast: (m: string) => void;
  toastMsg: { m: string; k: number } | null;
  quickRef: RefObject<HTMLInputElement | null>;
  nav: (path: string) => void;
  basePath: '/app' | '/demo';
  isDemo: boolean;
  resetDemo: () => void;
  settings: Settings | undefined;
  toggleTheme: () => void;
  focus: FocusController;
  focusFx: FocusFx;
  setFocusFx: (next: FocusFx) => void;
};

const Ctx = createContext<Ui | null>(null);
export const useUi = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useUi outside the app');
  return v;
};

function Inner({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const isDemo = pathname.startsWith('/demo');
  const basePath: '/app' | '/demo' = isDemo ? '/demo' : '/app';
  const settings = useSettings().data;
  const update = useUpdateSettings();
  const focusFx = useFocusFx().data ?? DEFAULT_FOCUS_FX;
  const updateFocusFx = useUpdateFocusFx();
  const todayQ = useDay('today');
  const today = todayQ.data?.today;
  const [viewDate, setView] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [toastMsg, setToast] = useState<{ m: string; k: number } | null>(null);
  const quickRef = useRef<HTMLInputElement | null>(null);
  const tt = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // The theme is applied on the document and remembered, so the next load does not flash.
  useEffect(() => {
    if (!settings) return;
    document.documentElement.dataset.theme = settings.theme;
    try { localStorage.setItem('pulse.theme', settings.theme); } catch { /* storage unavailable */ }
  }, [settings]);

  const nav = useCallback((p: string) => { setModal(null); router.push(p === '/' ? basePath : basePath + p); }, [router, basePath]);
  const toast = useCallback((m: string) => {
    setToast({ m, k: Math.random() });
    clearTimeout(tt.current);
    tt.current = setTimeout(() => setToast(null), 2400);
  }, []);
  const resetDemo = useCallback(() => {
    if (!isDemo) return;
    resetDemoDB();
    setView(null);
    setDrawer(null);
    setModal(null);
    qc.invalidateQueries();
    toast('Demo data reset');
  }, [isDemo, qc, toast]);
  const setViewDate = useCallback((d: string) => setView(d === today ? null : d), [today]);
  const toggleTheme = useCallback(() => {
    if (settings) update.mutate({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  }, [settings, update]);
  const setFocusFx = useCallback((next: FocusFx) => {
    updateFocusFx.mutate(next);
  }, [updateFocusFx]);
  const focus = useFocus(today, toast);

  const value = useMemo<Ui>(() => ({
    today, date: viewDate ?? today, dayKey: viewDate ?? 'today', setViewDate,
    drawer, openDrawer: setDrawer, closeDrawer: () => setDrawer(null),
    modal, openModal: setModal, closeModal: () => setModal(null),
    toast, toastMsg, quickRef, nav, basePath, isDemo, resetDemo, settings, toggleTheme,
    focus, focusFx, setFocusFx,
  }), [today, viewDate, setViewDate, drawer, modal, toast, toastMsg, nav, basePath, isDemo, resetDemo, settings, toggleTheme, focus, focusFx, setFocusFx]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true } } }));
  return <QueryClientProvider client={client}><Inner>{children}</Inner></QueryClientProvider>;
}
