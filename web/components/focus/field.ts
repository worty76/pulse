/**
 * Perspective 3D Joy-Division ridgeline pulse field (Prototype 2 fidelity).
 * Pure hairline strokes with occluding background fills, travelling P-Q-R-S-T ECG pulse,
 * radial shockwaves, and damped pointer bulge + parallax CSS vars (--px, --py).
 * Pauses rAF when tab is hidden or paused & settled; cleans up cleanly on unmount.
 */
import type { FocusAccentFx, FocusPhase } from '../../lib/focus';

export type RidgelineOptions = {
  intensity: number; // 0..1
  pulseSpikes: boolean;
  pointerReact: boolean;
  accent: FocusAccentFx;
  phase: FocusPhase;
  lightTheme: boolean;
};

type Wave = { x0: number; amp: number; speed: number; t0: number; life: number };

const ACCENT_HEX: Record<FocusAccentFx, { dark: string; light: string }> = {
  lime: { dark: '#C3F36B', light: '#4B6D0A' },
  blue: { dark: '#829BFF', light: '#4D66D8' },
  ink: { dark: '#E8EBEF', light: '#1A1C1E' },
};

const gauss = (x: number, c: number, w: number) => Math.exp(-((x - c) * (x - c)) / (w * w));
const ecg = (d: number) =>
  1 * gauss(d, 0, 0.011) -
  0.26 * gauss(d, -0.019, 0.009) -
  0.34 * gauss(d, 0.017, 0.011) +
  0.2 * gauss(d, 0.075, 0.028) +
  0.11 * gauss(d, -0.085, 0.024);

export class RidgelineField {
  private cv: HTMLCanvasElement;
  private cx: CanvasRenderingContext2D;
  private root: HTMLElement;
  private opts: RidgelineOptions;
  private ys = new Float32Array(131);
  private W = 0;
  private H = 0;
  private raf = 0;
  private prev = performance.now();
  private tt = 0;
  private tick = 0;
  private alive = true;
  private hidden = false;
  private ro: ResizeObserver | null = null;

  private st = {
    amp: 0,
    ampT: 1,
    speed: 0,
    speedT: 1,
    pulse: 0,
    pulseT: 1,
    enter: 0,
    fade: 1,
    fadeT: 1,
    ptr: { x: -999, y: -999, tx: -999, ty: -999, e: 0 },
    waves: [] as Wave[],
  };

  private col = { bg: '#0A0C0D', line: '146,155,165', accent: '#C3F36B' };

  constructor(cv: HTMLCanvasElement, root: HTMLElement, opts: RidgelineOptions) {
    this.cv = cv;
    this.root = root;
    const cx = cv.getContext('2d');
    if (!cx) throw new Error('Canvas 2D context unavailable');
    this.cx = cx;
    this.opts = { ...opts };

    this.applyTargets();
    this.resize();
    this.readColors();

    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(cv);
    }
    window.addEventListener('pointermove', this.onMove);
    document.documentElement.addEventListener('mouseleave', this.onLeave);
    document.addEventListener('visibilitychange', this.onVis);
    this.ensureRunning();
  }

  update(next: RidgelineOptions): void {
    this.opts = { ...next };
    this.applyTargets();
    this.readColors();
    this.ensureRunning();
  }

  wave(x0: number, amp = 1, speed = 0.55, life = 2600): void {
    this.st.waves.push({ x0, amp, speed, t0: performance.now(), life });
    if (this.st.waves.length > 6) this.st.waves.shift();
    this.ensureRunning();
  }

  fadeOut(): void {
    this.st.fadeT = 0;
    this.ensureRunning();
  }

  destroy(): void {
    this.alive = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro?.disconnect();
    window.removeEventListener('pointermove', this.onMove);
    document.documentElement.removeEventListener('mouseleave', this.onLeave);
    document.removeEventListener('visibilitychange', this.onVis);
  }

  private applyTargets(): void {
    const inten = Math.max(0.05, this.opts.intensity);
    if (this.opts.phase === 'active') {
      this.st.ampT = inten;
      this.st.speedT = 0.55 + inten * 0.65;
      this.st.pulseT = this.opts.pulseSpikes ? 1 : 0;
    } else if (this.opts.phase === 'paused') {
      this.st.ampT = inten * 0.22;
      this.st.speedT = 0.08;
      this.st.pulseT = 0;
    } else {
      this.st.ampT = inten * 0.5;
      this.st.speedT = 0.3;
      this.st.pulseT = 0;
    }
  }

  private readColors(): void {
    this.col.bg = getComputedStyle(this.root).backgroundColor || (this.opts.lightTheme ? '#E6E1D5' : '#0A0C0D');
    this.col.line = this.opts.lightTheme ? '70,62,48' : '146,155,165';
    this.col.accent = this.opts.lightTheme
      ? ACCENT_HEX[this.opts.accent].light
      : ACCENT_HEX[this.opts.accent].dark;
  }

  private resize(): void {
    const d = Math.min(window.devicePixelRatio || 1, 2);
    this.W = this.cv.clientWidth || window.innerWidth;
    this.H = this.cv.clientHeight || window.innerHeight;
    this.cv.width = Math.max(1, Math.round(this.W * d));
    this.cv.height = Math.max(1, Math.round(this.H * d));
    this.cx.setTransform(d, 0, 0, d, 0, 0);
  }

  private onMove = (e: PointerEvent) => {
    this.st.ptr.tx = e.clientX;
    this.st.ptr.ty = e.clientY;
    if (this.opts.pointerReact) this.ensureRunning();
  };

  private onLeave = () => {
    this.st.ptr.tx = -999;
    this.st.ptr.ty = -999;
  };

  private onVis = () => {
    this.hidden = document.hidden;
    if (this.hidden && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else if (!this.hidden) {
      this.prev = performance.now();
      this.ensureRunning();
    }
  };

  private ensureRunning(): void {
    if (!this.alive || this.hidden || this.raf) return;
    this.prev = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private draw(now: number): void {
    const { cx, W, H, st, col } = this;
    const small = W < 720;
    const scale = 0.45 + 0.55 * this.opts.intensity;
    const N = Math.max(10, Math.round((small ? 24 : 40) * scale));
    const M = small ? 80 : 130;
    if (this.ys.length < M + 1) this.ys = new Float32Array(M + 1);
    const ys = this.ys;

    const top = H * (small ? 0.5 : 0.46);
    const bot = H - (small ? 184 : 164);
    const amp0 = st.amp * st.fade;
    cx.clearRect(0, 0, W, H);
    if (amp0 <= 0.001 && st.fade <= 0.001) return;

    const wv = st.waves.filter((w) => now - w.t0 < w.life);
    st.waves = wv;

    for (let i = 0; i < N; i++) {
      const u = i / Math.max(1, N - 1);
      const y0 = top + (bot - top) * Math.pow(u, 1.28);
      const ea = Math.max(0, Math.min(1, (st.enter - (1 - u) * 0.55) / 0.45));
      if (ea <= 0.001) continue;

      const A = (16 + 38 * Math.pow(u, 1.35)) * amp0 * ea;
      const sx = ((this.tt * 0.14 - u * 0.32) % 1.32 + 1.32) % 1.32 - 0.16;
      let lo = M + 1;
      let hi = -1;

      for (let j = 0; j <= M; j++) {
        const x = j / M;
        const xp = x * W * 1.04 - W * 0.02;
        const env = 0.16 + 0.84 * gauss(x, 0.5, 0.3);
        const n =
          Math.sin(x * 6.2 + this.tt * 0.55 + i * 0.31) * 0.5 +
          Math.sin(x * 13.1 - this.tt * 0.8 + i * 0.7) * 0.3 +
          Math.sin(x * 23.7 + this.tt * 1.2 - i * 1.1) * 0.2;
        const room = 1 - 0.94 * gauss(x, 0.5, 0.3) * Math.max(0, 1 - u * 0.3);
        let h = Math.pow(Math.max(0, n * 0.5 + 0.5), 2.4) * env * A * room;

        if (st.pulse > 0.01) {
          const dd = x - sx;
          if (dd > -0.12 && dd < 0.14) {
            const sp = ecg(dd) * A * 1.5 * room * st.pulse;
            h += sp;
            if (j < lo) lo = j;
            if (j > hi) hi = j;
          }
        }

        for (let k = 0; k < wv.length; k++) {
          const w = wv[k];
          const age = (now - w.t0) / 1000;
          const r = age * w.speed;
          h += w.amp * Math.exp(-age * 1.5) * A * 1.7 * gauss(Math.abs(x - w.x0), r, 0.055);
        }

        if (this.opts.pointerReact && st.ptr.e > 0.01) {
          h +=
            st.ptr.e *
            34 *
            Math.exp(-((xp - st.ptr.x) * (xp - st.ptr.x)) / (2 * 80 * 80)) *
            Math.exp(-((y0 - st.ptr.y) * (y0 - st.ptr.y)) / (2 * 70 * 70));
        }
        ys[j] = y0 - h;
      }

      cx.beginPath();
      cx.moveTo(-W * 0.02, ys[0]);
      for (let j = 1; j <= M; j++) {
        cx.lineTo((j / M) * W * 1.04 - W * 0.02, ys[j]);
      }
      cx.lineWidth = 1;
      cx.strokeStyle = `rgba(${col.line},${((0.07 + 0.5 * Math.pow(u, 1.5)) * Math.min(1, ea * 1.4) * st.fade).toFixed(3)})`;
      cx.stroke();

      // Occluding fill behind each ridge gives true 3D perspective depth
      cx.lineTo(W * 1.02, H + 8);
      cx.lineTo(-W * 0.02, H + 8);
      cx.closePath();
      cx.fillStyle = col.bg;
      cx.fill();

      if (st.pulse > 0.02 && hi > lo) {
        cx.beginPath();
        for (let j = lo; j <= hi; j++) {
          const xx = (j / M) * W * 1.04 - W * 0.02;
          if (j === lo) cx.moveTo(xx, ys[j]);
          else cx.lineTo(xx, ys[j]);
        }
        cx.lineWidth = 1.6;
        cx.strokeStyle = col.accent;
        cx.globalAlpha = Math.min(1, (0.12 + 0.8 * u) * st.pulse * ea) * st.fade;
        cx.stroke();
        cx.globalAlpha = 1;
      }
    }
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (!this.alive || this.hidden) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.prev) / 1000));
    this.prev = now;
    const k = (r: number) => 1 - Math.exp(-dt * r);

    const { st } = this;
    st.amp += (st.ampT - st.amp) * k(2.6);
    st.speed += (st.speedT - st.speed) * k(2.2);
    st.pulse += (st.pulseT - st.pulse) * k(3);
    st.fade += (st.fadeT - st.fade) * k(9);
    st.enter = Math.min(1, st.enter + dt / 1.7);
    this.tt += dt * st.speed;

    const p = st.ptr;
    p.x += (p.tx - p.x) * k(9);
    p.y += (p.ty - p.y) * k(9);
    p.e += ((p.tx > -900 ? 1 : 0) - p.e) * k(4);

    if (this.opts.pointerReact) {
      this.root.style.setProperty('--px', (p.x / Math.max(this.W, 1) - 0.5).toFixed(3));
      this.root.style.setProperty('--py', (p.y / Math.max(this.H, 1) - 0.5).toFixed(3));
    }

    if ((this.tick++ & 7) === 0) this.readColors();
    this.draw(now);

    const settledPaused =
      this.opts.phase === 'paused' &&
      Math.abs(st.amp - st.ampT) < 0.008 &&
      st.waves.length === 0 &&
      p.e < 0.01;
    if (!settledPaused) {
      this.raf = requestAnimationFrame(this.frame);
    }
  };
}
