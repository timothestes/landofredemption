'use client';

import { useEffect, useState } from 'react';
import { noticeTop, overBoard } from '@/app/shared/layout/boardArea';

/** A page refresh or a network blip is back within this, so it shows nothing. */
const GRACE_MS = 5_000;

interface OpponentLeftNoticeProps {
  name: string;
  /** When the win can be claimed; null while the opponent is connected. */
  deadlineMicros: bigint | null;
  /** The wait is over and the opponent is still gone. */
  canClaim: boolean;
}

/**
 * Says in words that the opponent has dropped out of a game in play, and how
 * long until the win can be claimed. The Claim Victory button itself is in
 * TurnIndicator.
 */
export default function OpponentLeftNotice({ name, deadlineMicros, canClaim }: OpponentLeftNoticeProps) {
  const [graceOver, setGraceOver] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setGraceOver(false);
    if (deadlineMicros === null) return;
    setNowMs(Date.now());
    const grace = setTimeout(() => setGraceOver(true), GRACE_MS);
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearTimeout(grace);
      clearInterval(tick);
    };
  }, [deadlineMicros]);

  if (!canClaim && (deadlineMicros === null || !graceOver)) return null;

  const secondsLeft =
    deadlineMicros === null ? 0 : Math.max(0, Math.ceil((Number(deadlineMicros / 1000n) - nowMs) / 1000));
  const clock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <div style={{ ...overBoard('top'), zIndex: 700 /* under the consent prompts (800) */ }}>
      <div
        style={{
          marginTop: noticeTop(72),
          maxWidth: 'min(calc(100% - 24px), 420px)',
          background: 'rgba(var(--gf-bg-dark-rgb), 0.95)',
          border: '1px solid rgba(234, 179, 8, 0.45)',
          borderRadius: 8,
          padding: '10px 16px',
          textAlign: 'center',
          fontFamily: 'Georgia, serif',
          fontSize: 14,
          lineHeight: 1.4,
          color: 'var(--gf-text-bright)',
          boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
        }}
      >
        <p role="status" style={{ margin: 0, fontWeight: 700 }}>
          {canClaim ? `${name} hasn't come back.` : `${name} disconnected.`}
        </p>
        <p style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>
          {canClaim
            ? 'Press Claim Victory to take the win, or keep waiting.'
            : `If they don't return, you can claim the win in ${clock}.`}
        </p>
      </div>
    </div>
  );
}
