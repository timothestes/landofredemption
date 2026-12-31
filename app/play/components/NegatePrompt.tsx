'use client';

import { useEffect, useState } from 'react';
import type { DrawCause } from '../lib/drawCause';
import { formatActionType, nodeToText } from './ChatPanel';
import { overBoard } from '@/app/shared/layout/boardArea';

interface NegatePromptProps {
  cardId: string;
  cardName: string;
  /** What can be put back, oldest first (negatableActions). */
  actions: { id: bigint; playerId: bigint; actionType: string; payload: string }[];
  /** Ids of the ones this card's text could have done. The rest wait behind "Show all". */
  likely: ReadonlySet<string>;
  /** Ids that start ticked: only this card could have done them. */
  ticked: ReadonlySet<string>;
  /** The card behind each draw, where it could be told (drawCauses). */
  causes: ReadonlyMap<string, DrawCause>;
  myPlayerId: bigint | undefined;
  opponentName: string;
  onConfirm: (actionIds: string[]) => void;
  onCancel: () => void;
}

/** "David's Messengers [K]" → "David's Messengers". A Lost Soul keeps its verse. */
export const shortCardName = (text: string) => (text.includes('Lost Soul') ? text : text.replace(/ (\[[^\]]*\]|\([^)]*\))/g, ''));

const serif = 'var(--font-cinzel), Georgia, serif';

/** "Which of these did the card do?" What this card probably caused starts
 *  ticked; the player ticks the rest. Nothing ticked is fine: the card is only
 *  stamped. */
export function NegatePrompt({ cardId, cardName, actions, likely, ticked, causes, myPlayerId, opponentName, onConfirm, onCancel }: NegatePromptProps) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(
    () => new Set(actions.map((a) => a.id.toString()).filter((id) => ticked.has(id) || isThisCard(causes.get(id)))),
  );
  const [showAll, setShowAll] = useState(likely.size === 0);
  const shown = showAll ? actions : actions.filter((a) => likely.has(a.id.toString()));
  function isThisCard(cause: DrawCause | undefined) {
    return !!cause && (cause.cardId ? cause.cardId === cardId : cause.cardName === cardName);
  }
  // A line can go while the prompt is open: the other player pressed Undo.
  const chosen = actions.map((a) => a.id.toString()).filter((id) => picked.has(id));

  // Who did it only needs saying when both players are in the list.
  const bothPlayers = new Set(shown.map((a) => a.playerId)).size > 1;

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
    <div style={{ ...overBoard(), zIndex: 900 }}>
      <div
        data-blocking-prompt
        role="dialog"
        aria-label={`Negate ${cardName}`}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          width: 'min(340px, calc(100% - 24px))', maxHeight: 'calc(100% - 24px)', display: 'flex', flexDirection: 'column',
          background: 'var(--gf-bg)', border: '1px solid var(--gf-border)', borderRadius: 8, padding: 16,
          boxShadow: '0 8px 32px rgba(0,0,0,0.7)', pointerEvents: 'auto',
        }}
      >
        <div style={{ fontSize: 16, color: 'var(--gf-text-bright)', fontFamily: serif, marginBottom: 10 }}>Negate {shortCardName(cardName)}</div>

        <div style={{ overflowY: 'auto', minHeight: 0, borderTop: '1px solid var(--gf-border)' }}>
          {shown.map((a) => {
            const id = a.id.toString();
            const cause = causes.get(id);
            // No viewer: the names of cards drawn are not needed to tell the lines apart.
            const did = shortCardName(nodeToText(formatActionType(a.actionType, a.payload, undefined, a.playerId.toString()))
              .replace(/\s+/g, ' ').replace(/ ([:,;)])/g, '$1').trim());
            const what = bothPlayers ? `${a.playerId === myPlayerId ? 'You' : opponentName} ${did}` : did.charAt(0).toUpperCase() + did.slice(1);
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
                <span>
                  {what}
                  {cause?.cardName && !isThisCard(cause) && (
                    <span style={{ color: 'var(--gf-text)' }}> · {cause.known ? '' : 'likely '}{shortCardName(cause.cardName)}</span>
                  )}
                </span>
              </label>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
          {shown.length < actions.length && (
            <button onClick={() => setShowAll(true)} style={{ ...button, background: 'transparent', borderColor: 'transparent', color: 'var(--gf-text)', padding: 0, marginRight: 'auto' }}>
              Show all
            </button>
          )}
          <button onClick={onCancel} style={{ ...button, background: 'transparent', color: 'var(--gf-text)' }}>Cancel</button>
          <button
            onClick={() => onConfirm(chosen)}
            style={{ ...button, background: '#2d5a27', borderColor: '#4a8a42', color: '#c4e8bf' }}
          >
            {chosen.length === 0 ? 'Stamp only' : 'Negate'}
          </button>
        </div>
      </div>
    </div>
  );
}

const button: React.CSSProperties = {
  minHeight: 44, padding: '0 16px', border: '1px solid var(--gf-border)', borderRadius: 6,
  fontSize: 14, fontFamily: serif, cursor: 'pointer',
};
