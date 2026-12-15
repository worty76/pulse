'use client';
import Link from 'next/link';
import { useEffect, useState, type CSSProperties } from 'react';

type Theme = 'dark' | 'light';
const THEMES: Record<Theme, Record<string, string>> = {
  light: { '--bg': '#F3F0EA', '--bg2': '#FAF8F4', '--bg3': '#FFFFFF', '--line': '#E4DFD6', '--line2': '#CDC6B9', '--fg': '#1A1C1E', '--fg2': '#55504A', '--fg3': '#6E685E', '--lime': '#9BCB2E', '--lime-ink': '#12160A', '--lime-text': '#4B6D0A', '--blue': '#4D66D8', '--blue-dim': 'rgba(77,102,216,.11)' },
  dark: { '--bg': '#101214', '--bg2': '#191D21', '--bg3': '#23282E', '--line': '#262C32', '--line2': '#353C44', '--fg': '#E8EBEF', '--fg2': '#929BA5', '--fg3': '#7A838D', '--lime': '#C3F36B', '--lime-ink': '#101214', '--lime-text': '#C3F36B', '--blue': '#829BFF', '--blue-dim': 'rgba(130,155,255,.16)' },
};

const CSS = `
.lp{background:var(--bg);color:var(--fg);font-family:var(--font-geist-sans),ui-sans-serif,system-ui,sans-serif;font-size:15px;line-height:1.5;-webkit-font-smoothing:antialiased;min-height:100vh}
.lp *{box-sizing:border-box}
.lp button{font:inherit;color:inherit;cursor:pointer}
.lp a{color:inherit;text-decoration:none}
.lp .m{font-family:var(--font-geist-mono),ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
.lp .eb{font-family:var(--font-geist-mono),ui-monospace,monospace;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--fg3)}
.lp .hl{border-top:1px solid var(--line)}
.lp .kb{font-family:var(--font-geist-mono),ui-monospace,monospace;font-size:11px;padding:3px 6px;border:1px solid var(--line2);border-bottom-width:2px;border-radius:5px;color:var(--fg2);background:var(--bg2)}
.lp a.cta:hover{filter:brightness(1.07)}
.lp a.ghost:hover{border-color:var(--fg3)}
.lp button:focus-visible,.lp a:focus-visible{outline:2px solid var(--blue);outline-offset:2px;border-radius:6px}
@media (prefers-reduced-motion:reduce){.lp *{transition:none!important}}
`;

const wrap: CSSProperties = { maxWidth: 1180, margin: '0 auto' };
const h2: CSSProperties = { margin: '16px 0 0', maxWidth: 760, fontWeight: 600, fontSize: 'clamp(32px,4vw,52px)', lineHeight: 1.06, letterSpacing: '-.04em' };
const col: CSSProperties = { flex: '1 1 300px', minWidth: 0, paddingTop: 20 };
const colTitle: CSSProperties = { fontSize: 24, fontWeight: 600, letterSpacing: '-.03em', margin: '14px 0 18px' };
const note: CSSProperties = { margin: '20px 0 0', fontSize: 14, color: 'var(--fg2)' };
const tagStyle: CSSProperties = { height: 26, padding: '0 10px', display: 'inline-flex', alignItems: 'center', borderRadius: 7, background: 'var(--blue-dim)', color: 'var(--blue)', fontSize: 12.5 };

type Item = { id: 'math' | 'jp' | 'algo' | 'obs' | 'read'; name: string; meta: string };
const ITEMS: Item[] = [
  { id: 'math', name: 'Study one mathematics chapter', meta: 'Binary · Mathematics' },
  { id: 'jp', name: 'Learn 10 Japanese words', meta: 'Measurable · Japanese' },
  { id: 'algo', name: 'Solve one algorithm problem', meta: 'Binary · Problem-solving' },
  { id: 'obs', name: 'Review production metrics', meta: 'Observation · Work' },
  { id: 'read', name: 'Read for 20 minutes', meta: 'Binary · Reading' },
];
const FIXED_NOTE: Record<string, string> = { jp: '10 / 10', obs: '1,284' };

const Tick = ({ s = 15, w = 3, c = 'var(--lime-ink)' }: { s?: number; w?: number; c?: string }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

const WEEK = ['d', 'd', 'p', 'd', 'd', 'r', 'r'];
const LV = [0, 2, 3, 1, 3, 0, 0, 3, 3, 2, 3, 2, 0, 0, 2, 3, 3, 3, 1, 0, 0, 3, 1, 0, 3, 3, 2, 0, 3, 3, 3, 2, 3, 0, 0];
const HS = [46, 58, 40, 66, 72, 52, 80, 76, 88, 96];
const PALETTE = [
  { label: 'Go to Today', kind: 'Navigate', key: '1', on: true },
  { label: 'New activity', kind: 'Create', key: 'N' },
  { label: 'Check in: Solve one algorithm problem', kind: 'Activity', key: '↵' },
  { label: 'Open Insights', kind: 'Navigate', key: '5' },
  { label: 'Toggle theme', kind: 'Setting', key: 'T' },
];

export function Landing() {
  const [theme, setTheme] = useState<Theme>('dark');
  const [done, setDone] = useState({ math: false, algo: true, read: false, jp: true, obs: true });
  const [water, setWater] = useState(5);
  useEffect(() => { try { const t = localStorage.getItem('pulse.theme'); if (t === 'light' || t === 'dark') setTheme(t); } catch { /* storage unavailable */ } }, []);
  const flip = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));

  const count = (['math', 'jp', 'algo', 'obs', 'read'] as const).filter((k) => done[k]).length + (water >= 8 ? 1 : 0);
  const headline = count === 0 ? 'A clean slate.' : count === 6 ? 'Day complete.' : 'Your day, in motion.';
  const ease = 'cubic-bezier(.2,.8,.2,1)';

  return (
    <div className="lp" style={THEMES[theme] as CSSProperties}>
      <style>{CSS}</style>
      <header style={{ ...wrap, padding: '0 32px', height: 72, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <svg width="30" height="20" viewBox="0 0 26 24" fill="none" stroke="var(--lime-text)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 14h5l3-8 5 16 3-8h8" /></svg>
          <span className="m" style={{ fontWeight: 600, letterSpacing: '.2em', fontSize: 14 }}>PULSE</span>
        </div>
        <nav aria-label="Sections" style={{ display: 'flex', gap: 28, color: 'var(--fg2)', fontSize: 14, flexWrap: 'wrap' }}>
          <a href="#connect">How it connects</a><a href="#types">Activities</a><a href="#lookback">Look back</a><a href="#keys">Keyboard</a>
        </nav>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={flip} aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'} style={{ height: 40, minWidth: 44, padding: '0 14px', background: 'transparent', border: '1px solid var(--line2)', borderRadius: 10, color: 'var(--fg2)', fontSize: 13 }}>{theme === 'light' ? 'Dark' : 'Light'}</button>
          <Link className="cta" href="/app" style={{ height: 40, padding: '0 18px', display: 'inline-flex', alignItems: 'center', background: 'var(--lime)', color: 'var(--lime-ink)', fontWeight: 600, fontSize: 14, borderRadius: 10 }}>Open the app</Link>
        </div>
      </header>

      <section style={{ ...wrap, padding: '64px 32px 96px', display: 'flex', flexWrap: 'wrap', gap: 56, alignItems: 'center' }}>
        <div style={{ flex: '1 1 460px', minWidth: 0 }}>
          <div className="eb" style={{ marginBottom: 24 }}>A daily execution tracker</div>
          <h1 style={{ margin: 0, fontWeight: 600, fontSize: 'clamp(46px,6.6vw,86px)', lineHeight: 1.02, letterSpacing: '-.045em' }}>Your progress is <span style={{ color: 'var(--lime-text)' }}>what you do.</span></h1>
          <p style={{ margin: '28px 0 0', maxWidth: 480, fontSize: 18, lineHeight: 1.55, color: 'var(--fg2)' }}>Goals say where you are going. Activities are the repeatable actions that get you there. A check-in records what actually happened. Nothing else to configure.</p>
          <div style={{ marginTop: 36, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link className="cta" href="/app" style={{ height: 48, padding: '0 24px', display: 'inline-flex', alignItems: 'center', background: 'var(--lime)', color: 'var(--lime-ink)', fontWeight: 600, borderRadius: 12 }}>Open the app</Link>
            <a className="ghost" href="#connect" style={{ height: 48, padding: '0 22px', display: 'inline-flex', alignItems: 'center', border: '1px solid var(--line2)', borderRadius: 12, color: 'var(--fg)' }}>See how it works</a>
          </div>
          <p className="m" style={{ margin: '28px 0 0', fontSize: 12, color: 'var(--fg3)' }}>Self-hosted. No account. Your data stays in your own database.</p>
        </div>

        <div style={{ flex: '1 1 500px', minWidth: 0, background: 'var(--bg2)', border: '1px solid var(--line2)', borderRadius: 16, padding: '28px 28px 12px', boxShadow: '0 30px 80px rgba(0,0,0,.28)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
            <div><div className="eb">Tue 15 Dec 2026</div><div style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-.03em', marginTop: 6 }}>{headline}</div></div>
            <div className="m" style={{ textAlign: 'right', lineHeight: 1 }}><span style={{ fontSize: 52, fontWeight: 500, letterSpacing: '-.04em' }}>{count}</span><span style={{ fontSize: 22, color: 'var(--fg3)' }}> / 6</span></div>
          </div>
          <div style={{ display: 'flex', gap: 4, margin: '20px 0 8px' }} aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => <i key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i < count ? 'var(--lime)' : 'var(--line2)', transition: `background .3s ${ease}` }} />)}
          </div>
          {ITEMS.map((it) => {
            const on = done[it.id];
            const note2 = FIXED_NOTE[it.id] ?? (on ? 'DONE' : '');
            return (
              <div key={it.id} className="hl" style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 60 }}>
                <button onClick={() => setDone((d) => ({ ...d, [it.id]: !d[it.id] }))} aria-pressed={on} aria-label={(on ? 'Mark not done: ' : 'Mark done: ') + it.name}
                  style={{ width: 28, height: 28, flex: 'none', display: 'grid', placeItems: 'center', borderRadius: 8, background: on ? 'var(--lime)' : 'transparent', border: `1.5px solid ${on ? 'var(--lime)' : 'var(--line2)'}`, padding: 0, transition: 'background .2s, border-color .2s' }}>
                  {on ? <Tick /> : null}
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, color: on ? 'var(--fg2)' : 'var(--fg)' }}>{it.name}</div>
                  <div className="eb" style={{ fontSize: 10.5, marginTop: 2 }}>{it.meta}</div>
                </div>
                <div className="m" style={{ fontSize: 12, color: on ? 'var(--lime-text)' : 'var(--fg3)' }}>{note2}</div>
              </div>
            );
          })}
          <div className="hl" style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 60 }}>
            <div className="m" style={{ width: 28, flex: 'none', fontSize: 12, color: 'var(--lime-text)', textAlign: 'center' }} aria-hidden="true">{water}</div>
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 15 }}>Drink 8 glasses of water</div><div className="eb" style={{ fontSize: 10.5, marginTop: 2 }}>Measurable · Health</div></div>
            <div style={{ display: 'flex', alignItems: 'center', border: '1px solid var(--line2)', borderRadius: 9 }}>
              <button onClick={() => setWater((w) => Math.max(0, w - 1))} aria-label="One glass less" style={{ width: 36, height: 36, background: 'transparent', border: 0, color: 'var(--fg2)', fontSize: 18 }}>−</button>
              <span className="m" style={{ minWidth: 52, textAlign: 'center', fontSize: 13 }}>{water} / 8</span>
              <button onClick={() => setWater((w) => Math.min(8, w + 1))} aria-label="One glass more" style={{ width: 36, height: 36, background: 'transparent', border: 0, color: 'var(--fg2)', fontSize: 18 }}>+</button>
            </div>
          </div>
        </div>
      </section>

      <section id="connect" style={{ ...wrap, padding: '96px 32px' }}>
        <div className="eb">01 · How it connects</div>
        <h2 style={h2}>Goals set direction. Activities do the work. Check-ins keep it honest.</h2>
        <div style={{ marginTop: 56, display: 'flex', flexWrap: 'wrap', gap: 40 }}>
          <div className="hl" style={col}>
            <div className="eb" style={{ color: 'var(--blue)' }}>Goal</div>
            <div style={colTitle}>Improve problem-solving skills</div>
            <div className="m" style={{ lineHeight: 1 }}><span style={{ fontSize: 44, letterSpacing: '-.04em' }}>42</span><span style={{ fontSize: 18, color: 'var(--fg3)' }}> / 120 problems</span></div>
            <div style={{ position: 'relative', height: 4, background: 'var(--line)', borderRadius: 3, margin: '22px 0 10px' }}>
              <i style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '35%', background: 'var(--lime)', borderRadius: 3 }} />
              <i style={{ position: 'absolute', left: '42%', top: -5, width: 2, height: 14, background: 'var(--blue)', borderRadius: 1 }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--fg2)' }}><span>Slightly behind pace</span><span className="m">Due 28 Feb 2027</span></div>
            <p style={note}>Progress comes from the activity linked below. Nobody types a percentage.</p>
          </div>
          <div className="hl" style={col}>
            <div className="eb">Activity</div>
            <div style={colTitle}>Solve one algorithm problem</div>
            <div style={{ display: 'flex', gap: 6 }} aria-hidden="true">
              {WEEK.map((k, i) => <i key={i} style={{ width: 26, height: 26, borderRadius: 7, background: k === 'd' ? 'var(--lime)' : k === 'p' ? 'var(--line2)' : 'transparent', border: k === 'd' ? '1px solid var(--lime)' : k === 'p' ? '1px solid var(--line2)' : '1px dashed var(--line2)' }} />)}
            </div>
            <div className="m" style={{ marginTop: 10, fontSize: 11, color: 'var(--fg3)' }}>MON TUE WED THU FRI SAT SUN</div>
            <div style={{ marginTop: 18, display: 'inline-flex', alignItems: 'center', gap: 8, height: 30, padding: '0 12px', borderRadius: 8, background: 'var(--blue-dim)', color: 'var(--blue)', fontSize: 13 }}>Linked to Improve problem-solving skills</div>
            <p style={note}>Daily, weekdays only, or any days you choose. Rest days never lower consistency.</p>
          </div>
          <div className="hl" style={col}>
            <div className="eb" style={{ color: 'var(--lime-text)' }}>Check-in</div>
            <div style={colTitle}>Done today</div>
            <div style={{ padding: '16px 0', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', fontSize: 15, color: 'var(--fg2)', lineHeight: 1.6 }}>Two pointers, then a sliding window. It finally clicked on the second try.</div>
            <div className="m" style={{ marginTop: 14, fontSize: 12, color: 'var(--fg3)' }}>NOTE · TUE 15 DEC</div>
            <p style={note}>One tap to mark it. A line of context if you want it. That is the whole ritual.</p>
          </div>
        </div>
      </section>

      <section id="types" style={{ ...wrap, padding: '96px 32px' }}>
        <div className="eb">02 · Three kinds of activity</div>
        <h2 style={h2}>Track a thing the way it actually happens.</h2>
        <div style={{ marginTop: 56, display: 'flex', flexWrap: 'wrap', gap: 40 }}>
          {[
            { t: 'Binary', d: "Did it or didn't. Study a chapter, go for a run.", ico: <path d="M5 12.5l4.5 4.5L19 7.5" /> },
            { t: 'Measurable', d: 'A number against a target. Glasses, words, pages.', ico: <path d="M5 20V12M12 20V5M19 20v-5" /> },
            { t: 'Observation', d: 'Look at something and write down what you saw.', ico: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></> },
          ].map((k, i) => (
            <div key={k.t} className="hl" style={col}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--fg2)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{k.ico}</svg>
                <span style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-.02em' }}>{k.t}</span>
              </div>
              <p style={{ margin: '12px 0 24px', color: 'var(--fg2)', fontSize: 15 }}>{k.d}</p>
              {i === 0 ? <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}><span style={{ width: 28, height: 28, display: 'grid', placeItems: 'center', borderRadius: 8, background: 'var(--lime)' }} aria-hidden="true"><Tick /></span><span>Study one mathematics chapter</span></div> : null}
              {i === 1 ? <><div className="m" style={{ lineHeight: 1 }}><span style={{ fontSize: 36, letterSpacing: '-.04em' }}>10</span><span style={{ fontSize: 16, color: 'var(--fg3)' }}> / 10 words</span></div><div style={{ height: 3, background: 'var(--line)', borderRadius: 3, marginTop: 14 }}><i style={{ display: 'block', height: '100%', width: '100%', background: 'var(--lime)', borderRadius: 3 }} /></div></> : null}
              {i === 2 ? <><div className="m" style={{ lineHeight: 1 }}><span style={{ fontSize: 36, letterSpacing: '-.04em' }}>1,284</span><span style={{ fontSize: 16, color: 'var(--fg3)' }}> registrations</span></div><div style={{ marginTop: 14, fontSize: 14, color: 'var(--fg2)' }}>Steady after Monday&apos;s release. Nothing to chase.</div></> : null}
            </div>
          ))}
        </div>
      </section>

      <section id="lookback" style={{ ...wrap, padding: '96px 32px' }}>
        <div className="eb">03 · Look back</div>
        <h2 style={h2}>Patterns, without the pressure.</h2>
        <div style={{ marginTop: 56, display: 'flex', flexWrap: 'wrap', gap: 40 }}>
          <div className="hl" style={{ ...col, flexBasis: 340 }}>
            <div className="eb">History</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 5, margin: '20px 0 16px', maxWidth: 320 }} aria-hidden="true">
              {LV.map((l, i) => {
                const rest = i % 7 > 4 && l === 0;
                return <i key={i} style={{ aspectRatio: '1', borderRadius: 5, background: rest ? 'transparent' : l === 0 ? 'var(--fg3)' : 'var(--lime)', opacity: rest ? 1 : l === 0 ? 0.35 : [0, 0.28, 0.58, 1][l], border: rest ? '1px dashed var(--line2)' : 0 }} />;
              })}
            </div>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--fg2)' }}>Missed days are quiet dots. Rest days are dashes. Nothing here to fix, just to notice.</p>
          </div>
          <div className="hl" style={{ ...col, flexBasis: 340 }}>
            <div className="eb">Insights</div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 112, margin: '20px 0 16px' }} aria-hidden="true">
              {HS.map((h, i) => <i key={i} style={{ flex: 1, height: h, borderRadius: '3px 3px 1px 1px', background: i === 9 ? 'var(--lime)' : 'var(--line2)' }} />)}
            </div>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--fg2)' }}>Thursdays are your steadiest day. Ten weeks of consistency, one bar each.</p>
          </div>
          <div className="hl" style={{ ...col, flexBasis: 340 }}>
            <div className="eb">Journal</div>
            <div style={{ margin: '20px 0 16px', fontSize: 22, fontWeight: 500, letterSpacing: '-.025em', lineHeight: 1.3 }}>What slowed me down this week, and what helped.</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><span style={tagStyle}>Problem-solving</span><span style={tagStyle}>Review metrics</span></div>
            <p style={{ margin: '16px 0 0', fontSize: 14, color: 'var(--fg2)' }}>Entries link to the goals and activities they are about.</p>
          </div>
        </div>
      </section>

      <section id="keys" style={{ ...wrap, padding: '96px 32px', display: 'flex', flexWrap: 'wrap', gap: 56, alignItems: 'center' }}>
        <div style={{ flex: '1 1 420px', minWidth: 0 }}>
          <div className="eb">04 · Keyboard first</div>
          <h2 style={{ ...h2, maxWidth: 'none' }}>Open it. Check in. Close it.</h2>
          <p style={{ margin: '24px 0 32px', maxWidth: 440, fontSize: 17, lineHeight: 1.55, color: 'var(--fg2)' }}>A command palette reaches everything. Single keys move between screens. On a phone, the checklist is the home screen.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 24px', color: 'var(--fg2)', fontSize: 14 }}>
            <span><span className="kb">⌘K</span> Palette</span><span><span className="kb">1–6</span> Screens</span><span><span className="kb">N</span> New activity</span><span><span className="kb">T</span> Theme</span><span><span className="kb">?</span> All shortcuts</span>
          </div>
        </div>
        <div style={{ flex: '1 1 440px', minWidth: 0, background: 'var(--bg2)', border: '1px solid var(--line2)', borderRadius: 16, overflow: 'hidden', boxShadow: '0 30px 80px rgba(0,0,0,.28)' }}>
          <div style={{ padding: '18px 22px', display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--line)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--fg3)" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <span style={{ color: 'var(--fg3)', fontSize: 16 }}>Search or jump to…</span><span className="kb" style={{ marginLeft: 'auto' }}>esc</span>
          </div>
          {PALETTE.map((p) => (
            <div key={p.label} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 22px', height: 52, background: p.on ? 'var(--bg3)' : 'transparent' }}>
              <span style={{ flex: 1, fontSize: 15 }}>{p.label}</span><span className="eb" style={{ fontSize: 10.5 }}>{p.kind}</span><span className="kb">{p.key}</span>
            </div>
          ))}
        </div>
      </section>

      <section style={{ ...wrap, padding: '120px 32px 96px', textAlign: 'center' }}>
        <h2 style={{ margin: '0 auto', maxWidth: 820, fontWeight: 600, fontSize: 'clamp(40px,6vw,76px)', lineHeight: 1.03, letterSpacing: '-.045em', textWrap: 'balance' }}>A clean slate, <span style={{ color: 'var(--lime-text)' }}>every morning.</span></h2>
        <p style={{ margin: '24px auto 0', maxWidth: 460, fontSize: 17, color: 'var(--fg2)' }}>Run it on your own machine with Docker Compose. Everything you record is stored in your own database.</p>
        <div style={{ marginTop: 36 }}><Link className="cta" href="/app" style={{ height: 52, padding: '0 30px', display: 'inline-flex', alignItems: 'center', background: 'var(--lime)', color: 'var(--lime-ink)', fontWeight: 600, fontSize: 16, borderRadius: 12 }}>Open the app</Link></div>
      </section>

      <footer style={{ ...wrap, padding: '28px 32px 48px', borderTop: '1px solid var(--line)', display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', color: 'var(--fg3)', fontSize: 13 }}>
        <span className="m" style={{ letterSpacing: '.2em', fontWeight: 600 }}>PULSE</span>
        <span>Your progress should be measured by what you actually do.</span>
      </footer>
    </div>
  );
}
