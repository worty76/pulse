'use client';
import {
  PRESET_CALM,
  PRESET_CINEMATIC,
  readCustomFocusFx,
  writeCustomFocusFx,
  type FocusAccentFx,
  type FocusDoneSeqFx,
  type FocusEntryFx,
  type FocusFinishFx,
  type FocusFx,
  type FocusTimerFx,
} from '../../lib/focus';
import { Seg } from '../ui';
import { useReducedMotion } from './use-reduced-motion';

type Props = {
  fx: FocusFx;
  onChange: (next: FocusFx) => void;
};

function PresetPreview({ kind, reduced }: { kind: 'calm' | 'cinematic'; reduced: boolean }) {
  if (kind === 'calm') {
    return (
      <div className="fx-prev calm" aria-hidden="true">
        <span className="fx-prev-t mono">24:18</span>
        <span className="fx-prev-bar">
          <i style={{ width: '42%' }} />
        </span>
      </div>
    );
  }
  return (
    <div className={'fx-prev cine' + (reduced ? ' static' : '')} aria-hidden="true">
      <svg viewBox="0 0 180 56" width="100%" height="56" preserveAspectRatio="none">
        <path className="w1" d="M0 16 Q 45 8, 90 16 T 180 16" />
        <path className="w2" d="M0 28 Q 45 20, 90 28 L 106 28 L 112 12 L 118 35 L 123 28 Q 152 24, 180 28" />
        <path className="w3" d="M0 40 Q 45 34, 90 40 T 180 40" />
      </svg>
      <span className="fx-prev-t mono">24:18</span>
    </div>
  );
}

/** Settings → Focus appearance editor with live preset cards, grouped controls, and reduced-motion locks. */
export function FocusSettings({ fx, onChange }: Props) {
  const reduced = useReducedMotion();
  const savedCustom = readCustomFocusFx();

  const patch = (p: Partial<FocusFx>) => {
    const next: FocusFx = { ...fx, ...p, preset: 'custom' };
    writeCustomFocusFx(next);
    onChange(next);
  };

  const selectPreset = (preset: 'calm' | 'cinematic' | 'custom') => {
    if (fx.preset === 'custom') writeCustomFocusFx(fx);
    if (preset === 'calm') onChange({ ...PRESET_CALM });
    else if (preset === 'cinematic') onChange({ ...PRESET_CINEMATIC });
    else if (savedCustom) onChange({ ...savedCustom, preset: 'custom' });
  };

  const resetToPreset = () => {
    const target = fx.preset === 'calm' ? PRESET_CALM : PRESET_CINEMATIC;
    onChange({ ...target });
  };

  return (
    <div className="fx-set">
      {reduced ? (
        <div className="fx-lock-banner" role="note">
          Reduced motion is enabled in your OS. Motion effects are locked to static mode; your saved preferences are preserved.
        </div>
      ) : null}

      {/* Preset cards */}
      <div className="fx-cards">
        <button
          type="button"
          className={'fx-card' + (fx.preset === 'calm' ? ' on' : '')}
          aria-pressed={fx.preset === 'calm'}
          onClick={() => selectPreset('calm')}
        >
          <PresetPreview kind="calm" reduced={reduced} />
          <div className="fx-card-m">
            <strong>Calm</strong>
            <span>Restrained timer, minute ruler, no field.</span>
          </div>
        </button>

        <button
          type="button"
          className={'fx-card' + (fx.preset === 'cinematic' ? ' on' : '')}
          aria-pressed={fx.preset === 'cinematic'}
          onClick={() => selectPreset('cinematic')}
        >
          <PresetPreview kind="cinematic" reduced={reduced} />
          <div className="fx-card-m">
            <strong>Cinematic</strong>
            <span>Ridgeline pulse field, odometer, hold-to-finish, sound.</span>
          </div>
        </button>
      </div>

      <div className="fx-set-bar">
        <span className="eyebrow">
          Active: <strong>{fx.preset}</strong>
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          {savedCustom && fx.preset !== 'custom' ? (
            <button type="button" className="btn" style={{ height: 28, fontSize: 12 }} onClick={() => selectPreset('custom')}>
              Restore custom
            </button>
          ) : null}
          <button type="button" className="btn" style={{ height: 28, fontSize: 12 }} onClick={resetToPreset}>
            Reset to preset
          </button>
        </div>
      </div>

      {/* Motion group */}
      <div className="fx-grp">
        <div className="eyebrow">Motion {reduced ? '· Locked by OS' : ''}</div>

        <div className={'fx-row' + (reduced ? ' locked' : '')}>
          <span>Entry transition</span>
          <Seg<FocusEntryFx>
            label="Entry transition"
            value={reduced ? 'fade' : fx.entry}
            onChange={(entry) => !reduced && patch({ entry })}
            options={[
              { v: 'flip', label: 'Flip' },
              { v: 'wipe', label: 'Wipe' },
              { v: 'fade', label: 'Fade' },
            ]}
          />
        </div>

        <label className={'fx-row' + (reduced ? ' locked' : '')}>
          <span>Ridgeline pulse field</span>
          <input
            type="checkbox"
            checked={!reduced && fx.field === 'ridgeline'}
            disabled={reduced}
            onChange={(e) =>
              patch({
                field: e.target.checked ? 'ridgeline' : 'off',
                fieldIntensity: e.target.checked ? Math.max(0.4, fx.fieldIntensity || 0.75) : fx.fieldIntensity,
              })
            }
          />
        </label>

        {!reduced && fx.field === 'ridgeline' ? (
          <>
            <label className="fx-row">
              <span>Field intensity ({Math.round(fx.fieldIntensity * 100)}%)</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={fx.fieldIntensity}
                onChange={(e) => patch({ fieldIntensity: Number(e.target.value) })}
              />
            </label>
            <label className="fx-row">
              <span>ECG pulse spikes</span>
              <input type="checkbox" checked={fx.pulseSpikes} onChange={(e) => patch({ pulseSpikes: e.target.checked })} />
            </label>
            <label className="fx-row">
              <span>Pointer reaction</span>
              <input type="checkbox" checked={fx.pointerReact} onChange={(e) => patch({ pointerReact: e.target.checked })} />
            </label>
          </>
        ) : null}

        <div className={'fx-row' + (reduced ? ' locked' : '')}>
          <span>Timer digits</span>
          <Seg<FocusTimerFx>
            label="Timer digits"
            value={reduced ? 'static' : fx.timer}
            onChange={(timer) => !reduced && patch({ timer })}
            options={[
              { v: 'static', label: 'Static' },
              { v: 'odometer', label: 'Odometer' },
            ]}
          />
        </div>

        <label className={'fx-row' + (reduced ? ' locked' : '')}>
          <span>Sonar rings</span>
          <input type="checkbox" checked={!reduced && fx.sonar} disabled={reduced} onChange={(e) => patch({ sonar: e.target.checked })} />
        </label>

        <label className={'fx-row' + (reduced ? ' locked' : '')}>
          <span>Title reveal & parallax</span>
          <input type="checkbox" checked={!reduced && fx.titleReveal} disabled={reduced} onChange={(e) => patch({ titleReveal: e.target.checked })} />
        </label>

        <div className={'fx-row' + (reduced ? ' locked' : '')}>
          <span>Done sequence</span>
          <Seg<FocusDoneSeqFx>
            label="Done sequence"
            value={reduced ? 'simple' : fx.doneSequence}
            onChange={(doneSequence) => !reduced && patch({ doneSequence })}
            options={[
              { v: 'simple', label: 'Simple' },
              { v: 'full', label: 'Full' },
            ]}
          />
        </div>

        <label className="fx-row">
          <span>Idle chrome fade (3s)</span>
          <input type="checkbox" checked={fx.idleFade} onChange={(e) => patch({ idleFade: e.target.checked })} />
        </label>
      </div>

      {/* Finish group */}
      <div className="fx-grp">
        <div className="eyebrow">Finish</div>
        <div className="fx-row">
          <span>Completion gesture</span>
          <Seg<FocusFinishFx>
            label="Completion gesture"
            value={fx.finish}
            onChange={(finish) => patch({ finish })}
            options={[
              { v: 'press', label: 'Press' },
              { v: 'hold', label: 'Hold' },
            ]}
          />
        </div>
        {fx.finish === 'hold' ? (
          <label className="fx-row">
            <span>Hold duration ({fx.holdMs} ms)</span>
            <input
              type="range"
              min={400}
              max={1200}
              step={40}
              value={fx.holdMs}
              onChange={(e) => patch({ holdMs: Number(e.target.value) })}
            />
          </label>
        ) : null}
      </div>

      {/* Sound group */}
      <div className="fx-grp">
        <div className="eyebrow">Sound</div>
        <label className="fx-row">
          <span>WebAudio cues</span>
          <input type="checkbox" checked={fx.sound} onChange={(e) => patch({ sound: e.target.checked })} />
        </label>
        {fx.sound ? (
          <label className="fx-row">
            <span>Volume ({Math.round(fx.volume * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={fx.volume}
              onChange={(e) => patch({ volume: Number(e.target.value) })}
            />
          </label>
        ) : null}
      </div>

      {/* Look group */}
      <div className="fx-grp">
        <div className="eyebrow">Look</div>
        <div className="fx-row">
          <span>Accent colour</span>
          <Seg<FocusAccentFx>
            label="Accent colour"
            value={fx.accent}
            onChange={(accent) => patch({ accent })}
            options={[
              { v: 'lime', label: 'Lime' },
              { v: 'blue', label: 'Blue' },
              { v: 'ink', label: 'Ink' },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
