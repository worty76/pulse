/** Minimal WebAudio synthesizer for Focus mode. Created lazily on user gesture; no external audio files. */

export type FocusSoundCue = 'enter' | 'minute' | 'pause' | 'resume' | 'target' | 'done' | 'leave';

class FocusAudio {
  private ctx: AudioContext | null = null;

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      if (!this.ctx) this.ctx = new Ctor();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(freq: number, dur: number, gainPeak: number, delay = 0, type: OscillatorType = 'sine'): void {
    const ctx = this.ensure();
    if (!ctx || gainPeak <= 0.001) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  play(cue: FocusSoundCue, enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const v = Math.max(0, Math.min(1, volume)) * 0.12;
    switch (cue) {
      case 'enter':
        this.tone(330, 0.22, v * 0.7, 0);
        this.tone(440, 0.28, v * 0.85, 0.08);
        break;
      case 'minute':
        this.tone(528, 0.14, v * 0.45, 0, 'triangle');
        break;
      case 'pause':
        this.tone(392, 0.16, v * 0.6, 0);
        this.tone(330, 0.2, v * 0.5, 0.07);
        break;
      case 'resume':
        this.tone(330, 0.14, v * 0.55, 0);
        this.tone(440, 0.18, v * 0.65, 0.06);
        break;
      case 'target':
        this.tone(440, 0.22, v * 0.75, 0);
        this.tone(554.37, 0.24, v * 0.75, 0.09);
        this.tone(659.25, 0.34, v * 0.85, 0.18);
        break;
      case 'done':
        this.tone(392, 0.2, v * 0.7, 0);
        this.tone(493.88, 0.24, v * 0.75, 0.08);
        this.tone(587.33, 0.32, v * 0.85, 0.16);
        this.tone(783.99, 0.48, v * 0.9, 0.25);
        break;
      case 'leave':
        this.tone(293.66, 0.16, v * 0.45, 0);
        break;
    }
  }
}

export const focusAudio = new FocusAudio();
