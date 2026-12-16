'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { addDays } from '../lib/stats';
import { useUi } from './app-context';
import { Icon, Pulse } from './ui';
import { Drawer } from './drawer';
import { Keys, Palette, SettingsModal } from './overlays';
import { NewGoal, NewHabit } from './forms';
import { FocusBar, FocusMode } from './focus';

export const SCREENS = [['today', 'Today'], ['goals', 'Goals'], ['habits', 'Habits'], ['history', 'History'], ['insights', 'Insights'], ['journal', 'Journal']] as const;
const hrefOf = (base: string, k: string) => (k === 'today' ? base : base + '/' + k);

/** The screen and id in the current URL: /app/goals/g1 is goals, g1. */
export function useRoute() {
  const seg = usePathname().split('/').filter(Boolean).slice(1);
  const screen = SCREENS.some(([k]) => k === seg[0]) ? seg[0] : 'today';
  return { screen, id: seg[1] ?? null };
}

export function Shell({ children }: { children: ReactNode }) {
  const ui = useUi();
  const { screen } = useRoute();
  const [more, setMore] = useState(false);
  const live = useRef({ screen, modal: ui.modal, date: ui.date, today: ui.today, focus: ui.focus });
  live.current = { screen, modal: ui.modal, date: ui.date, today: ui.today, focus: ui.focus };

  useEffect(() => { setMore(false); window.scrollTo(0, 0); }, [screen]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const { screen: scr, modal, date, today, focus } = live.current;
      if (focus.open) return;
      const t = e.target as HTMLElement | null;
      const typing = !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modal?.type === 'palette') ui.closeModal(); else ui.openModal({ type: 'palette' });
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || modal) return;
      if ((e.key === 'f' || e.key === 'F') && scr === 'today' && date && date === today) {
        e.preventDefault();
        const activeRow = document.activeElement?.closest<HTMLElement>('[data-hid]');
        const hoverRow = document.querySelector<HTMLElement>('[data-hid]:hover');
        const pickRow = [activeRow, hoverRow].find((el) => el && el.dataset.hid && focus.eligible.some((x) => x.activity.id === el.dataset.hid));
        const targetId = pickRow?.dataset.hid ?? focus.eligible[0]?.activity.id;
        if (targetId) focus.start(targetId, { el: pickRow ?? undefined });
        else ui.toast('All habits for today are done');
        return;
      }
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= 6) { ui.nav('/' + (SCREENS[n - 1][0] === 'today' ? '' : SCREENS[n - 1][0])); return; }
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        if (scr === 'today') ui.quickRef.current?.focus();
        else if (scr === 'goals') ui.openModal({ type: 'goal' });
        else if (scr === 'journal') ui.nav('/journal/new');
        else ui.openModal({ type: 'habit' });
      } else if (e.key === 't' || e.key === 'T') ui.toggleTheme();
      else if (e.key === '?') ui.openModal({ type: 'keys' });
      else if ((e.key === '[' || e.key === ']') && date && today) {
        ui.setViewDate(addDays(date, e.key === '[' ? -1 : 1));
        if (scr !== 'today') ui.nav('/');
      } else if (e.key === 'Escape') ui.closeDrawer();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.toggleTheme, ui.nav, ui.setViewDate]);

  const NI = ({ k, label }: { k: string; label: string }) => (
    <Link href={hrefOf(ui.basePath, k)} className={'ni' + (screen === k ? ' on' : '')} aria-current={screen === k ? 'page' : undefined} title={label}><Icon n={k} s={19} /><span>{label}</span></Link>
  );
  const dark = ui.settings?.theme !== 'light';

  return (
    <div className="app">
      <a className="skip" href="#main">Skip to content</a>
      <aside className="rail">
        <a className="brand" href="/" title="PULSE — Home"><Pulse /></a>
        <nav aria-label="Primary">{SCREENS.map(([k, l]) => <NI key={k} k={k} label={l} />)}</nav>
        <div className="sp" />
        <div className="foot">
          <button className="ib" aria-label="Command palette" title="Command palette  ⌘K" onClick={() => ui.openModal({ type: 'palette' })}><Icon n="search" s={18} /></button>
          <button className="ib" aria-label="Toggle theme" title="Theme  T" onClick={ui.toggleTheme}><Icon n={dark ? 'moon' : 'today'} s={18} /></button>
          <button className="ib" aria-label="Settings" title="Settings" onClick={() => ui.openModal({ type: 'settings' })}><Icon n="settings" s={18} /></button>
          <button className="avatar" aria-label="Profile and settings" onClick={() => ui.openModal({ type: 'settings' })}>{(ui.settings?.name || 'A')[0].toUpperCase()}</button>
        </div>
      </aside>
      <main className="main" id="main">
        <FocusBar focus={ui.focus} />
        {ui.isDemo ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 16px', marginBottom: 18, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--bg-2)', fontSize: 13 }}>
            <span style={{ color: 'var(--fg-2)' }}><strong style={{ color: 'var(--lime-text)' }}>Demo mode</strong> · Interactive sample data stays in your browser</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button className="btn" style={{ height: 28, padding: '0 10px', fontSize: 12 }} onClick={ui.resetDemo}>Reset demo</button>
              <a className="btn" style={{ height: 28, padding: '0 10px', fontSize: 12 }} href="https://github.com/worty76/pulse" target="_blank" rel="noopener noreferrer">Star on GitHub</a>
              <a className="btn" style={{ height: 28, padding: '0 10px', fontSize: 12 }} href="/">Home</a>
            </div>
          </div>
        ) : null}
        {children}
      </main>
      <nav className="mbar" aria-label="Primary mobile">
        {SCREENS.slice(0, 4).map(([k, l]) => <NI key={k} k={k} label={l} />)}
        <button className={'ni' + (['insights', 'journal'].includes(screen) || more ? ' on' : '')} onClick={() => setMore(!more)} aria-label="More"><Icon n="more" s={19} /><span>More</span></button>
      </nav>
      {more ? (
        <>
          <div className="scrim" onClick={() => setMore(false)} />
          <div className="sheet">
            <Link href={ui.basePath + '/insights'}><Icon n="insights" />Insights</Link>
            <Link href={ui.basePath + '/journal'}><Icon n="journal" />Journal</Link>
            <button className="it" onClick={() => { ui.toggleTheme(); setMore(false); }}><Icon n="moon" />Switch theme</button>
            <button className="it" onClick={() => { setMore(false); ui.openModal({ type: 'settings' }); }}><Icon n="settings" />Settings</button>
          </div>
        </>
      ) : null}
      {screen === 'today' ? (
        <button className="fab" aria-label="Quick add" onClick={() => { const q = ui.quickRef.current; if (q) { q.scrollIntoView({ block: 'center', behavior: 'smooth' }); q.focus(); } }}><Icon n="plus" s={22} w={2} /></button>
      ) : null}
      {ui.drawer ? <Drawer /> : null}
      {ui.modal?.type === 'palette' ? <Palette onClose={ui.closeModal} /> : null}
      {ui.modal?.type === 'settings' ? <SettingsModal onClose={ui.closeModal} /> : null}
      {ui.modal?.type === 'keys' ? <Keys onClose={ui.closeModal} /> : null}
      {ui.modal?.type === 'habit' ? <NewHabit onClose={ui.closeModal} /> : null}
      {ui.modal?.type === 'goal' ? <NewGoal onClose={ui.closeModal} /> : null}
      {ui.toastMsg ? <div className="toast" role="status" key={ui.toastMsg.k}><Icon n="check" s={14} />{ui.toastMsg.m}</div> : null}
      <FocusMode focus={ui.focus} fx={ui.focusFx} onUpdateFx={ui.setFocusFx} lightTheme={!dark} />
    </div>
  );
}
