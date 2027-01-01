'use client';

import { useInputMode } from '@/app/shared/hooks/useInputMode';
import { noticeTop, overBoard } from '@/app/shared/layout/boardArea';

interface RequestWaitingNoticeProps {
  /** Who has to answer. */
  name: string;
  /** The OpponentLeftNotice is up, and has the top spot. */
  second: boolean;
  onCancel: () => void;
}

/** Stays up for as long as the opponent has a request of ours to answer. */
export default function RequestWaitingNotice({ name, second, onCancel }: RequestWaitingNoticeProps) {
  const isTouch = useInputMode() === 'touch';
  return (
    <div style={{ ...overBoard('top'), zIndex: 700 /* under the consent prompts (800) */ }}>
      <div
        style={{
          marginTop: noticeTop(72, second ? 72 : 0),
          maxWidth: 'min(calc(100% - 24px), 420px)',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          background: 'rgba(var(--gf-bg-dark-rgb), 0.95)',
          border: '1px solid rgba(var(--gf-accent-rgb), 0.4)',
          borderRadius: 8,
          padding: '8px 10px 8px 16px',
          boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
        }}
      >
        <p
          role="status"
          style={{ margin: 0, fontFamily: 'Georgia, serif', fontSize: 14, lineHeight: 1.4, color: 'var(--gf-text-bright)' }}
        >
          Waiting for {name} to answer
        </p>
        <button
          onClick={onCancel}
          style={{
            pointerEvents: 'auto',
            padding: '6px 12px',
            minHeight: isTouch ? 44 : undefined,
            borderRadius: 4,
            border: '1px solid rgba(var(--gf-accent-rgb), 0.45)',
            background: 'transparent',
            color: 'var(--gf-text-bright)',
            fontFamily: 'var(--font-cinzel), Georgia, serif',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
