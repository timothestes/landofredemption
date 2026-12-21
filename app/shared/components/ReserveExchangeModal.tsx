'use client';

import { useEffect, useState } from 'react';
import type { GameCard } from '@/app/shared/types/gameCard';
import { getCardImageUrl, CARD_IMAGE_ASPECT_RATIO } from '@/app/shared/utils/cardImageUrl';
import { isLostSoulCard } from '@/lib/cards/cardAbilities';

interface ReserveExchangeModalProps {
  /** The local player's hand. */
  hand: GameCard[];
  /** The local player's Reserve. */
  reserve: GameCard[];
  /** Most cards that may change places: X, the cards in your discard pile once this card is in it. */
  limit: number;
  /** Name of the card that triggered this (Concealed Riches). */
  sourceCardName?: string;
  onConfirm: (handIds: string[], reserveIds: string[]) => void;
  onCancel: () => void;
}

/**
 * Picker for `discard_self_exchange_hand_with_reserve` (Concealed Riches):
 * pick up to `limit` cards from hand and the same number from Reserve. On
 * confirm the source card is discarded and the picked cards change places.
 * A Lost Soul can't go to Reserve, so one in hand can't be picked.
 */
export function ReserveExchangeModal({
  hand,
  reserve,
  limit,
  sourceCardName,
  onConfirm,
  onCancel,
}: ReserveExchangeModalProps) {
  const [pickedHand, setPickedHand] = useState<string[]>([]);
  const [pickedReserve, setPickedReserve] = useState<string[]>([]);

  // Esc closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  // A pick that left its zone under the modal no longer counts.
  const handIds = pickedHand.filter((id) => hand.some((c) => c.instanceId === id));
  const reserveIds = pickedReserve.filter((id) => reserve.some((c) => c.instanceId === id));
  const ready = handIds.length > 0 && handIds.length === reserveIds.length;

  let status: string;
  if (handIds.length === 0 && reserveIds.length === 0) {
    status = `Pick up to ${limit} from each side.`;
  } else if (handIds.length > reserveIds.length) {
    const n = handIds.length - reserveIds.length;
    status = `Pick ${n} more from your Reserve.`;
  } else if (reserveIds.length > handIds.length) {
    const n = reserveIds.length - handIds.length;
    status = `Pick ${n} more from your hand.`;
  } else {
    status = `${handIds.length} card${handIds.length === 1 ? '' : 's'} will change places.`;
  }

  const toggle = (
    id: string,
    picked: string[],
    setPicked: (ids: string[]) => void,
  ) => {
    if (picked.includes(id)) setPicked(picked.filter((p) => p !== id));
    else if (picked.length < limit) setPicked([...picked, id]);
  };

  return (
    <div
      data-blocking-prompt
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 900,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        role="dialog"
        aria-label="Exchange cards from hand with Reserve"
        style={{
          background: 'var(--gf-bg)',
          border: '1px solid var(--gf-border)',
          borderRadius: 8,
          padding: '18px 22px',
          width: 'min(720px, 94vw)',
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 8px 32px rgba(0,0,0,0.7)',
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div
          style={{
            fontSize: 16,
            color: 'var(--gf-text-bright)',
            fontFamily: 'var(--font-cinzel), Georgia, serif',
            marginBottom: 6,
          }}
        >
          Exchange with Reserve
        </div>
        <div style={{ fontSize: 12, color: 'var(--gf-text-dim)', marginBottom: 14, lineHeight: 1.5 }}>
          {sourceCardName ?? 'This card'} goes to your discard pile. Swap up to {limit} card{limit === 1 ? '' : 's'} from
          your hand with the same number from your Reserve ({limit} = cards in your discard pile).
        </div>

        <div style={{ overflowY: 'auto', flex: 1, marginBottom: 14 }}>
          <Section
            title="From your hand"
            cards={hand}
            picked={handIds}
            limit={limit}
            empty="Your hand is empty."
            isBlocked={(c) => isLostSoulCard(c)}
            blockedReason="A Lost Soul can't go to Reserve"
            onToggle={(id) => toggle(id, handIds, setPickedHand)}
          />
          <Section
            title="From your Reserve"
            cards={reserve}
            picked={reserveIds}
            limit={limit}
            empty="Your Reserve is empty."
            onToggle={(id) => toggle(id, reserveIds, setPickedReserve)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div
            aria-live="polite"
            style={{ flex: '1 1 220px', fontSize: 12, color: ready ? 'var(--gf-text)' : 'var(--gf-text-dim)' }}
          >
            {status}
          </div>
          <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
            <button
              onClick={onCancel}
              style={btnStyle('ghost', false)}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--gf-hover)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              Cancel
            </button>
            <button
              onClick={() => { if (ready) onConfirm(handIds, reserveIds); }}
              disabled={!ready}
              style={btnStyle('primary', !ready)}
            >
              {ready ? `Exchange ${handIds.length}` : 'Exchange'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({
  title,
  cards,
  picked,
  limit,
  empty,
  isBlocked,
  blockedReason,
  onToggle,
}: {
  title: string;
  cards: GameCard[];
  picked: string[];
  limit: number;
  empty: string;
  isBlocked?: (card: GameCard) => boolean;
  blockedReason?: string;
  onToggle: (instanceId: string) => void;
}) {
  const full = picked.length >= limit;
  return (
    <div style={{ marginBottom: 14 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          fontSize: 12,
          color: 'var(--gf-text)',
          marginBottom: 8,
        }}
      >
        <span>{title}</span>
        <span style={{ color: 'var(--gf-text-dim)' }}>{picked.length} of {limit} picked</span>
      </div>
      {cards.length === 0 ? (
        <div style={{ padding: '16px 0', textAlign: 'center', color: 'var(--gf-text-dim)', fontSize: 13 }}>
          {empty}
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))',
            gap: 8,
          }}
        >
          {cards.map((card) => {
            const isPicked = picked.includes(card.instanceId);
            const blocked = isBlocked?.(card) ?? false;
            const disabled = blocked || (full && !isPicked);
            const imageUrl = getCardImageUrl(card.cardImgFile);
            const border = isPicked ? `2px solid ${GREEN}` : '1px solid var(--gf-border)';
            return (
              <button
                key={card.instanceId}
                type="button"
                aria-pressed={isPicked}
                disabled={disabled}
                onClick={() => onToggle(card.instanceId)}
                title={blocked ? blockedReason : card.cardName}
                style={{
                  padding: 0,
                  background: 'transparent',
                  border: 'none',
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  opacity: disabled ? 0.35 : isPicked ? 1 : 0.85,
                  transition: 'opacity 0.1s ease',
                }}
              >
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={card.cardName}
                    draggable={false}
                    style={{
                      display: 'block',
                      width: '100%',
                      aspectRatio: CARD_IMAGE_ASPECT_RATIO,
                      objectFit: 'contain',
                      borderRadius: 4,
                      border,
                      boxShadow: isPicked ? '0 0 8px rgba(22, 163, 74, 0.5)' : 'none',
                      transition: 'border 0.1s ease',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      aspectRatio: '1/1.4',
                      background: 'var(--gf-bg-dark)',
                      border,
                      borderRadius: 4,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--gf-text-dim)',
                      fontSize: 10,
                      padding: 4,
                      textAlign: 'center',
                    }}
                  >
                    {card.cardName}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const GREEN = '#16a34a';

/** The goldfish-palette modal buttons, with a green confirm (as ReserveEnhancementModal). */
function btnStyle(variant: 'primary' | 'ghost', disabled: boolean): React.CSSProperties {
  const base: React.CSSProperties = {
    padding: '8px 16px',
    borderRadius: 6,
    fontSize: 13,
    fontFamily: 'var(--font-cinzel), Georgia, serif',
    cursor: disabled ? 'not-allowed' : 'pointer',
    transition: 'background 0.1s ease, border 0.1s ease',
  };
  if (variant === 'primary') {
    return {
      ...base,
      border: `1px solid ${GREEN}`,
      background: disabled ? 'transparent' : GREEN,
      color: disabled ? 'var(--gf-text-dim)' : '#fff',
      opacity: disabled ? 0.6 : 1,
    };
  }
  return {
    ...base,
    border: '1px solid var(--gf-border)',
    background: 'transparent',
    color: 'var(--gf-text-dim)',
    opacity: disabled ? 0.5 : 1,
  };
}
