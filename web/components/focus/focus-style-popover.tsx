'use client';
import { useEffect, useRef } from 'react';
import { PRESET_CALM, PRESET_CINEMATIC, type FocusFx } from '../../lib/focus';

type Props = {
  open: boolean;
  fx: FocusFx;
  reducedMotion: boolean;
  onChange: (next: FocusFx) => void;
  onClose: () => void;
};

/** Compact in-Focus Style popover (key S): preset switch + 3 most common toggles. Applies live. */
export function FocusStylePopover({ open, fx, reducedMotion, onChange, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open, onClose]);

  if (!open) return null;

  const patch = (p: Partial<FocusFx>) => onChange({ ...fx, ...p, preset: 'custom' });

  return (
    <div className="fx-pop" ref={ref} role="dialog" aria-label="Focus style">
      <div className="fx-pop-h">
        <span className="eyebrow">Style</span>
        <span className="kbd">S</span>
      </div>

      <div className="seg" role="group" aria-label="Focus preset" style={{ width: '100%' }}>
        <button
          type="button"
          className={fx.preset === 'calm' ? 'on' : ''}
          aria-pressed={fx.preset === 'calm'}
          onClick={() => onChange({ ...PRESET_CALM })}
        >
          Calm
        </button>
        <button
          type="button"
          className={fx.preset === 'cinematic' ? 'on' : ''}
          aria-pressed={fx.preset === 'cinematic'}
          onClick={() => onChange({ ...PRESET_CINEMATIC })}
        >
          Cinematic
        </button>
      </div>

      <div className="fx-pop-list">
        <label className={'fx-tog' + (reducedMotion ? ' locked' : '')}>
          <span>Ridgeline field</span>
          <input
            type="checkbox"
            checked={!reducedMotion && fx.field === 'ridgeline'}
            disabled={reducedMotion}
            onChange={(e) =>
              patch({
                field: e.target.checked ? 'ridgeline' : 'off',
                fieldIntensity: e.target.checked ? Math.max(0.5, fx.fieldIntensity || 0.75) : fx.fieldIntensity,
              })
            }
          />
        </label>

        <label className="fx-tog">
          <span>Sound</span>
          <input
            type="checkbox"
            checked={fx.sound}
            onChange={(e) => patch({ sound: e.target.checked })}
          />
        </label>

        <label className="fx-tog">
          <span>Hold to finish</span>
          <input
            type="checkbox"
            checked={fx.finish === 'hold'}
            onChange={(e) => patch({ finish: e.target.checked ? 'hold' : 'press' })}
          />
        </label>
      </div>

      {reducedMotion ? (
        <p className="fx-pop-note">Motion effects are locked by your OS reduced-motion setting.</p>
      ) : null}
    </div>
  );
}
