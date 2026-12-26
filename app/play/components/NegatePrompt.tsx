'use client';

import { useEffect, useState } from 'react';
import { formatActionType, nodeToText } from './ChatPanel';

interface NegatePromptProps {
  cardName: string;
  /** What can be put back, oldest first (negatableActions). */
  actions: { id: bigint; playerId: bigint; actionType: string; payload: string }[];
  myPlayerId: bigint | undefined;
  opponentName: string;
  onConfirm: (actionIds: string[]) => void;
  onCancel: () => void;
}

const serif = 'var(--font-cinzel), Georgia, serif';

/** "Which of these did the card do?" The log does not say what caused a move,
 *  so the player ticks it. Nothing ticked is fine: the card is only stamped. */
export function NegatePrompt({ cardName, actions, myPlayerId, opponentName, onConfirm, onCancel }: NegatePromptProps) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  // A line can go while the prompt is open: the other player pressed Undo.
  const chosen = actions.map((a) => a.id.toString()).filter((id) => picked.has(id));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const toggle = (id: string) => setPicked((old) => {
    const next = new Set(old);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  return (
    <div
      data-blocking-prompt
      role="dialog"
      aria-label={`Negate ${cardName}`}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 900,
        width: 'min(380px, calc(100% - 24px))', maxHeight: 'calc(100% - 24px)', display: 'flex', flexDirection: 'column',
        background: 'var(--gf-bg)', border: '1px solid var(--gf-border)', borderRadius: 8, padding: 16,
        boxShadow: '0 8px 32px rgba(0,0,0,0.7)', pointerEvents: 'auto',
      }}
    >
      <div style={{ fontSize: 16, color: 'var(--gf-text-bright)', fontFamily: serif }}>Negate {cardName}</div>
      <div style={{ fontSize: 13, color: 'var(--gf-text)', margin: '4px 0 10px' }}>Tick what it did, to put that back.</div>

      <div style={{ overflowY: 'auto', minHeight: 0, borderTop: '1px solid var(--gf-border)' }}>
        {actions.map((a) => {
          const id = a.id.toString();
          const mine = a.playerId === myPlayerId;
          const what = nodeToText(formatActionType(a.actionType, a.payload, undefined, a.playerId.toString(), myPlayerId?.toString()))
            .replace('(only visible to you)', '').replace(/\s+/g, ' ').replace(/ ([:,;)])/g, '$1').trim();
          return (
            <label
              key={id}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, padding: '6px 4px', cursor: 'pointer',
                borderBottom: '1px solid var(--gf-border)', fontSize: 14, lineHeight: 1.35, color: 'var(--gf-text-bright)',
              }}
            >
              <input
                type="checkbox"
                checked={picked.has(id)}
                onChange={() => toggle(id)}
                style={{ width: 18, height: 18, flexShrink: 0, accentColor: 'var(--gf-accent)' }}
              />
              <span><span style={{ color: 'var(--gf-accent)' }}>{mine ? 'You' : opponentName}</span> {what}</span>
            </label>
          );
        })}
      </div>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
        <button onClick={onCancel} style={{ ...button, background: 'transparent', color: 'var(--gf-text)' }}>Cancel</button>
        <button
          onClick={() => onConfirm(chosen)}
          style={{ ...button, background: '#2d5a27', borderColor: '#4a8a42', color: '#c4e8bf' }}
        >
          {chosen.length === 0 ? 'Only stamp it' : 'Negate and put back'}
        </button>
      </div>
    </div>
  );
}

const button: React.CSSProperties = {
  minHeight: 44, padding: '0 16px', border: '1px solid var(--gf-border)', borderRadius: 6,
  fontSize: 14, fontFamily: serif, cursor: 'pointer',
};
