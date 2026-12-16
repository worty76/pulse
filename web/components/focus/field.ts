/**
 * 60fps line-work ridgeline pulse field for Focus mode.
 * Pure hairline strokes (no gradients, no glow surfaces).
 * Scales density with viewport and fieldIntensity, pauses when hidden or settled-paused.
 */
import type { FocusAccentFx } from '../../lib/focus';

export type RidgelineOptions = {
  intensity: number; // 0..1
  pulseSpikes: boolean;
  pointerReact: boolean;
  accent: FocusAccentFx;
  paused: boolean;
  lightTheme: boolean;
};

type Shockwave = { x: number; y: number; born: number };
type Spike = { row: number; u: number; speed: number; amp: number };

const ACCENT_HEX: Record<FocusAccentFx, { dark: string; light: string }> = {
  lime: { dark: '#C3F36B', light: '#3D6200' },
  blue: { dark: '#829BFF', light: '#3651B5' },
  ink: { dark: '#F4F6F5', light: '#181A18' },
};

export class RidgelineField {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private opts: RidgelineOptions;
  private raf = 0;
  private t = 0;
  private lastTs = 0;
  private energy = 1;
  private pointer = { x: -9999, y: -9999, active: false };
  private shocks: Shockwave[] = [];
  private spikes: Spike[] = [];
  private nextSpikeAt = 0;
  private hidden = false;
  private destroyed = false;

  constructor(canvas: HTMLCanvasElement, opts: RidgelineOptions) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.opts = { ...opts };
    this.resize();
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.startLoop();
  }

  update(next: RidgelineOptions): void {
    const wasPaused = this.opts.paused;
    this.opts = { ...next };
    if (wasPaused && !next.paused) {
      this.ensureRunning();
    } else if (this.raf === 0) {
      this.ensureRunning();
    }
  }

  setPointer(x: number, y: number, active: boolean): void {
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.active = active;
    if (active && this.opts.pointerReact) this.ensureRunning();
  }

  triggerShock(x: number, y: number): void {
    if (!this.opts.pointerReact) return;
    this.shocks.push({ x, y, born: performance.now() });
    if (this.shocks.length > 4) this.shocks.shift();
    this.ensureRunning();
  }

  triggerPulseBurst(): void {
    if (!this.opts.pulseSpikes) return;
    const rows = this.rowCount();
    const mid = Math.floor(rows * 0.5);
    this.spikes.push({ row: mid, u: 0, speed: 0.72, amp: 1.3 });
    this.ensureRunning();
  }

  destroy(): void {
    this.destroyed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  private onResize = () => {
    this.resize();
    this.draw(performance.now());
  };

  private onVisibility = () => {
    this.hidden = document.hidden;
    if (this.hidden && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else if (!this.hidden) {
      this.lastTs = performance.now();
      this.ensureRunning();
    }
  };

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private rowCount(): number {
    const mobile = (this.canvas.clientWidth || window.innerWidth) < 640;
    const maxRows = mobile ? 24 : 40;
    const scale = 0.35 + 0.65 * this.opts.intensity;
    return Math.max(8, Math.round(maxRows * scale));
  }

  private colCount(): number {
    const mobile = (this.canvas.clientWidth || window.innerWidth) < 640;
    return mobile ? 80 : 130;
  }

  private startLoop(): void {
    this.lastTs = performance.now();
    this.ensureRunning();
  }

  private ensureRunning(): void {
    if (this.destroyed || this.hidden || this.raf) return;
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.destroyed || this.hidden) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;

    const targetEnergy = this.opts.paused ? 0.12 : 1;
    this.energy += (targetEnergy - this.energy) * Math.min(1, dt * 4);

    const speed = (0.35 + this.opts.intensity * 0.9) * this.energy;
    this.t += dt * speed;

    // Spawn periodic ECG spikes along a row when enabled and active
    if (this.opts.pulseSpikes && !this.opts.paused && now >= this.nextSpikeAt) {
      const rows = this.rowCount();
      const row = Math.floor(rows * 0.25 + Math.random() * rows * 0.5);
      this.spikes.push({ row, u: -0.05, speed: 0.42 + Math.random() * 0.22, amp: 0.85 + Math.random() * 0.4 });
      if (this.spikes.length > 3) this.spikes.shift();
      this.nextSpikeAt = now + 2600 + Math.random() * 2400;
    }

    for (let i = this.spikes.length - 1; i >= 0; i--) {
      this.spikes[i].u += dt * this.spikes[i].speed;
      if (this.spikes[i].u > 1.15) this.spikes.splice(i, 1);
    }
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      if (now - this.shocks[i].born > 1200) this.shocks.splice(i, 1);
    }

    this.draw(now);

    // Pause rAF loop once paused and settled (zero background CPU)
    const settledPaused =
      this.opts.paused &&
      Math.abs(this.energy - targetEnergy) < 0.01 &&
      this.spikes.length === 0 &&
      this.shocks.length === 0 &&
      !this.pointer.active;

    if (!settledPaused) {
      this.raf = requestAnimationFrame(this.tick);
    }
  };

  private draw(now: number): void {
    const ctx = this.ctx;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    const rows = this.rowCount();
    const cols = this.colCount();
    const intensity = this.opts.intensity;
    const baseAmp = (10 + intensity * 26) * (0.45 + 0.55 * this.energy);
    const padY = h * 0.08;
    const spanY = h - padY * 2;

    const lineRgb = this.opts.lightTheme ? '24, 26, 24' : '244, 246, 245';
    const accentHex = this.opts.lightTheme
      ? ACCENT_HEX[this.opts.accent].light
      : ACCENT_HEX[this.opts.accent].dark;

    ctx.lineWidth = 1;

    for (let r = 0; r < rows; r++) {
      const ry = padY + (r / Math.max(1, rows - 1)) * spanY;
      const centerDist = Math.abs(r / Math.max(1, rows - 1) - 0.5) * 2;
      const rowAlpha = (0.04 + (1 - centerDist) * 0.09) * (0.45 + 0.55 * intensity);
      const rowSpike = this.spikes.find((sp) => sp.row === r);

      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const x = u * w;
        const env = Math.sin(u * Math.PI);
        let dy =
          (Math.sin(u * 6.5 + this.t * 1.1 + r * 0.35) * 0.55 +
            Math.sin(u * 13 - this.t * 0.7 + r * 0.7) * 0.28 +
            Math.cos(u * 3.2 + this.t * 0.45 - r * 0.2) * 0.17) *
          baseAmp *
          env *
          (0.35 + 0.65 * (1 - centerDist));

        if (this.opts.pointerReact && this.pointer.active) {
          const dxp = x - this.pointer.x;
          const dyp = ry - this.pointer.y;
          const d2 = dxp * dxp + dyp * dyp;
          if (d2 < 32000) {
            dy -= Math.exp(-d2 / 9000) * 18 * (0.5 + 0.5 * intensity);
          }
        }

        if (this.opts.pointerReact && this.shocks.length > 0) {
          for (const sh of this.shocks) {
            const age = (now - sh.born) / 1000;
            const radius = age * 460;
            const dist = Math.hypot(x - sh.x, ry - sh.y);
            const band = Math.abs(dist - radius);
            if (band < 48) {
              dy -= Math.cos((band / 48) * Math.PI * 0.5) * (1 - age / 1.2) * 14;
            }
          }
        }

        if (rowSpike) {
          const du = u - rowSpike.u;
          if (Math.abs(du) < 0.045) {
            // Sharp ECG QRS pulse
            const qrs =
              Math.exp(-((du / 0.009) ** 2)) * -26 * rowSpike.amp +
              Math.exp(-(((du - 0.014) / 0.007) ** 2)) * 10 * rowSpike.amp;
            dy += qrs;
          }
        }

        const y = ry + dy;
        if (c === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${lineRgb}, ${rowAlpha.toFixed(3)})`;
      ctx.stroke();

      // Draw accent highlight segment over the travelling ECG spike
      if (rowSpike && this.opts.pulseSpikes) {
        ctx.beginPath();
        let started = false;
        const startC = Math.max(0, Math.floor((rowSpike.u - 0.05) * cols));
        const endC = Math.min(cols, Math.ceil((rowSpike.u + 0.05) * cols));
        for (let c = startC; c <= endC; c++) {
          const u = c / cols;
          const x = u * w;
          const env = Math.sin(u * Math.PI);
          let dy =
            (Math.sin(u * 6.5 + this.t * 1.1 + r * 0.35) * 0.55 +
              Math.sin(u * 13 - this.t * 0.7 + r * 0.7) * 0.28 +
              Math.cos(u * 3.2 + this.t * 0.45 - r * 0.2) * 0.17) *
            baseAmp *
            env *
            (0.35 + 0.65 * (1 - centerDist));
          const du = u - rowSpike.u;
          const qrs =
            Math.exp(-((du / 0.009) ** 2)) * -26 * rowSpike.amp +
            Math.exp(-(((du - 0.014) / 0.007) ** 2)) * 10 * rowSpike.amp;
          dy += qrs;
          if (!started) {
            ctx.moveTo(x, ry + dy);
            started = true;
          } else {
            ctx.lineTo(x, ry + dy);
          }
        }
        ctx.strokeStyle = accentHex;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1;
      }
    }
  }
}
