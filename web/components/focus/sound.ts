/** WebAudio synthesizer for Focus mode (Prototype 2 cinematic cues). Created lazily on user gesture. */

export type FocusSoundCue = 'enter' | 'minute' | 'pause' | 'resume' | 'target' | 'done' | 'leave';

type ToneOpts = {
  at?: number;
  g?: number;
  slide?: number;
  type?: OscillatorType;
};

class FocusAudio {
  private ctx: AudioContext | null = null;

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

  private tone(freq: number, dur: number, scale: number, o: ToneOpts = {}): void {
    const ctx = this.ensure();
    const peak = (o.g ?? 0.05) * scale;
    if (!ctx || peak <= 0.0002) return;

    const t = ctx.currentTime + (o.at ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur);

    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  play(cue: FocusSoundCue, enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const scale = Math.max(0, Math.min(1, volume)) * 1.4;
    switch (cue) {
      case 'enter':
        this.tone(62, 0.9, scale, { g: 0.16, slide: 150 });
        this.tone(1180, 0.35, scale, { g: 0.02, at: 0.22, type: 'triangle' });
        this.tone(1760, 0.3, scale, { g: 0.012, at: 0.3, type: 'triangle' });
        break;
      case 'minute':
        this.tone(1900, 0.09, scale, { g: 0.035, type: 'triangle' });
        break;
      case 'pause':
        this.tone(560, 0.22, scale, { g: 0.05, slide: 330 });
        break;
      case 'resume':
        this.tone(330, 0.24, scale, { g: 0.05, slide: 640 });
        break;
      case 'target':
        this.tone(880, 0.5, scale, { g: 0.045 });
        this.tone(1318, 0.6, scale, { g: 0.035, at: 0.12 });
        break;
      case 'done':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          this.tone(f, 0.9, scale, { g: 0.05, at: i * 0.075, type: 'triangle' }),
        );
        this.tone(130.8, 1.3, scale, { g: 0.1, slide: 98 });
        break;
      case 'leave':
        this.tone(420, 0.4, scale, { g: 0.05, slide: 110 });
        break;
    }
  }
}

export const focusAudio = new FocusAudio();
