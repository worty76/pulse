'use client';
import { clock, elapsedMs } from '../../lib/focus';
import { Icon } from '../ui';
import type { FocusController } from './use-focus';

/** Shown at the top of the main area when a Focus session (> 5s) is paused in the background. */
export function FocusBar({ focus }: { focus: FocusController }) {
  const { session, open, currentItem, resume, discard } = focus;
  if (!session || open || session.phase !== 'paused' || !currentItem) return null;

  const secs = Math.floor(elapsedMs(session, Date.now()) / 1000);

  return (
    <div className="fbar" role="region" aria-label="Paused focus session">
      <span className="fbar-dot" aria-hidden="true" />
      <span className="fbar-lbl">Focus paused</span>
      <span className="fbar-name">{currentItem.activity.name}</span>
      <span className="fbar-time mono">{clock(secs)}</span>
      <div className="fbar-act">
        <button
          type="button"
          className="btn p"
          onClick={(e) => resume({ el: e.currentTarget, x: e.clientX || undefined, y: e.clientY || undefined })}
        >
          <Icon n="play" s={13} /> Resume
        </button>
        <button type="button" className="btn" onClick={discard}>
          Discard
        </button>
      </div>
    </div>
  );
}
