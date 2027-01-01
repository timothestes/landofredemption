'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameCard } from '@/app/shared/types/gameCard';
import { getCardImageUrl, CARD_IMAGE_ASPECT_RATIO } from '@/app/shared/utils/cardImageUrl';
import { overBoard } from '@/app/shared/layout/boardArea';
import { abilityLabel, type CardAbility } from '@/lib/cards/cardAbilities';

export interface ResurrectHeroesPage {
  ownerId: string;
  playerName: string;
  cards: GameCard[];
  /** Drag-out handlers (same infra the zone-browse modals use). When provided,
   *  cards on this page can be dragged onto the canvas; a plain click still
   *  toggles selection. The didDragRef lets us tell a click from a drag. */
  onStartDrag?: (card: GameCard, imageUrl: string, e: React.PointerEvent) => void;
  onStartMultiDrag?: (cards: { card: GameCard; imageUrl: string }[], e: React.PointerEvent) => void;
  didDragRef?: React.MutableRefObject<boolean>;
}

interface ResurrectHeroesModalProps {
  /** One page per player present, source card's owner first. */
  pages: ResurrectHeroesPage[];
  /** Gives the title and how many cards may be picked. */
  ability: Extract<CardAbility, { type: 'resurrect_heroes' }>;
  onConfirm: (selectedInstanceIds: string[]) => void;
  onCancel: () => void;
  /** True while a card from this modal is being dragged onto the canvas.
   *  Mirrors ZoneBrowseModal — the modal fades + goes pointer-through during
   *  the drag and (unless "Leave open") closes when it ends. */
  isDragActive?: boolean;
}

/**
 * Interactive picker for the `resurrect_heroes` ability. Shows one tab per
 * player; each tab lists the cards in their discard pile that fit. Selection
 * is a single set spanning all tabs (switching tabs preserves picks). On
 * confirm the selected cards return to their own owner's Territory. Cards can
 * also be dragged out onto the canvas (when the page supplies drag handlers),
 * unless using the ability spends its card, which a drag would not do.
 */
export function ResurrectHeroesModal({ pages, ability, onConfirm, onCancel, isDragActive }: ResurrectHeroesModalProps) {
  // The first pile with a card to pick.
  const [activeTab, setActiveTab] = useState(() => Math.max(0, pages.findIndex((p) => p.cards.length > 0)));
  const { limit, perPlayer } = ability;
  const canDrag = !ability.spend;
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [leaveOpen, setLeaveOpen] = useState(false);
  const pointerDownCardRef = useRef<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Refs so the drag-end effect only re-runs on the isDragActive transition,
  // not when these callbacks/flags change identity between renders.
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const leaveOpenRef = useRef(leaveOpen);
  leaveOpenRef.current = leaveOpen;

  // Close once a drag completes (isDragActive true → false), unless "Leave
  // open" is checked — matching the zone-browse modals. Also reset the shared
  // didDrag refs so a later outside-click isn't mistaken for a drag.
  const prevDragActive = useRef(false);
  useEffect(() => {
    if (prevDragActive.current && !isDragActive) {
      pages.forEach((p) => { if (p.didDragRef) p.didDragRef.current = false; });
      if (!leaveOpenRef.current) onCancelRef.current();
    }
    prevDragActive.current = !!isDragActive;
  }, [isDragActive, pages]);

  // Esc closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  // Every card id currently present across all pages (drag-out can remove some).
  const allIds = useMemo(
    () => pages.flatMap((p) => p.cards.map((h) => h.instanceId)),
    [pages],
  );
  const allIdSet = useMemo(() => new Set(allIds), [allIds]);

  // Only count/commit selections that still exist (a dragged-out card vanishes).
  const validSelected = useMemo(
    () => [...selected].filter((id) => allIdSet.has(id)),
    [selected, allIdSet],
  );
  const countsByTab = useMemo(
    () => pages.map((p) => p.cards.filter((h) => selected.has(h.instanceId)).length),
    [pages, selected],
  );

  const page = pages[activeTab];
  const totalSelected = validSelected.length;

  const toggle = (instanceId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.delete(instanceId)) return next;
      const counted = (perPlayer ? page.cards.map((c) => c.instanceId) : allIds).filter((id) => next.has(id));
      if (limit !== undefined && counted.length >= limit) {
        if (limit > 1) return prev;
        // One card: picking another changes the pick.
        counted.forEach((id) => next.delete(id));
      }
      next.add(instanceId);
      return next;
    });
  };

  const handlePointerDown = (card: GameCard, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    pointerDownCardRef.current = card.instanceId;
    if (page?.didDragRef) page.didDragRef.current = false;

    // Multi-drag when the pressed card is part of a multi-selection on THIS page.
    const selectedOnPage = page?.cards.filter((h) => selected.has(h.instanceId)) ?? [];
    if (!canDrag) return;
    if (selected.has(card.instanceId) && selectedOnPage.length > 1 && page?.onStartMultiDrag) {
      page.onStartMultiDrag(
        selectedOnPage.map((c) => ({ card: c, imageUrl: getCardImageUrl(c.cardImgFile) })),
        e,
      );
    } else if (page?.onStartDrag) {
      page.onStartDrag(card, getCardImageUrl(card.cardImgFile), e);
    }
  };

  const handlePointerUp = (card: GameCard) => {
    // Only a click (no drag) on the same card toggles selection.
    if (pointerDownCardRef.current !== card.instanceId) return;
    pointerDownCardRef.current = null;
    if (page?.didDragRef?.current) {
      page.didDragRef.current = false;
      return;
    }
    toggle(card.instanceId);
  };

  return (
    <div
      // Full-area backdrop. Catches outside clicks directly (robust against
      // canvas event handling). Goes pointer-through while dragging so the drop
      // reaches the board below.
      data-blocking-prompt
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}
      style={{
        ...overBoard(),
        zIndex: 900,
        pointerEvents: isDragActive ? 'none' : 'auto',
      }}
    >
      <div
        ref={contentRef}
        style={{
          background: 'var(--gf-bg)',
          border: '1px solid var(--gf-border)',
          borderRadius: 8,
          padding: '18px 22px',
          width: 'min(680px, 90vw)',
          maxHeight: '80vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 8px 32px rgba(0,0,0,0.7)',
          // While dragging a card out, fade and go pointer-through so the board
          // (and the drop target) is visible — matches ZoneBrowseModal.
          opacity: isDragActive ? 0.15 : 1,
          pointerEvents: isDragActive ? 'none' : 'auto',
          transition: 'opacity 0.2s ease',
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div
          style={{
            fontSize: 16,
            color: 'var(--gf-text-bright)',
            fontFamily: 'var(--font-cinzel), Georgia, serif',
            marginBottom: 14,
          }}
        >
          {abilityLabel(ability).replace('…', '')}
        </div>

        {/* Player tabs */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
          {pages.map((p, i) => {
            const isActive = i === activeTab;
            const count = countsByTab[i];
            return (
              <button
                key={p.ownerId}
                onClick={() => setActiveTab(i)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: isActive ? '1px solid var(--gf-accent)' : '1px solid var(--gf-border)',
                  background: isActive ? 'var(--gf-hover)' : 'transparent',
                  color: 'var(--gf-text-bright)',
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {p.playerName}
                {count > 0 && (
                  <span
                    style={{
                      fontSize: 11,
                      background: 'var(--gf-accent)',
                      color: 'var(--gf-bg-dark)',
                      borderRadius: 999,
                      padding: '1px 7px',
                      fontWeight: 600,
                    }}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Card grid for the active tab */}
        <div style={{ overflowY: 'auto', flex: 1, marginBottom: 16 }}>
          {!page || page.cards.length === 0 ? (
            <div
              style={{
                padding: '32px 0',
                textAlign: 'center',
                color: 'var(--gf-text-dim)',
                fontSize: 13,
              }}
            >
              Nothing to resurrect in this discard pile.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
                gap: 10,
              }}
            >
              {page.cards.map((card) => {
                const imageUrl = getCardImageUrl(card.cardImgFile);
                const isSelected = selected.has(card.instanceId);
                return (
                  <div
                    key={card.instanceId}
                    onPointerDown={(e) => handlePointerDown(card, e)}
                    onPointerUp={() => handlePointerUp(card)}
                    title={card.cardName}
                    style={{ position: 'relative', cursor: canDrag ? 'grab' : 'pointer', touchAction: 'none' }}
                  >
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt={card.cardName}
                        draggable={false}
                        style={{
                          width: '100%',
                          // Reserve the card's height before the image loads.
                          aspectRatio: CARD_IMAGE_ASPECT_RATIO,
                          objectFit: 'contain',
                          borderRadius: 4,
                          border: isSelected ? '2px solid var(--gf-accent)' : '1px solid var(--gf-border)',
                          boxShadow: isSelected ? '0 0 8px rgba(var(--gf-accent-rgb), 0.5)' : 'none',
                          opacity: isSelected ? 1 : 0.85,
                          transition: 'border 0.1s ease, opacity 0.1s ease',
                          pointerEvents: 'none',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '100%',
                          aspectRatio: '1/1.4',
                          background: 'var(--gf-bg-dark)',
                          border: isSelected ? '2px solid var(--gf-accent)' : '1px solid var(--gf-border)',
                          borderRadius: 4,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--gf-text-dim)',
                          fontSize: 10,
                          padding: 4,
                          textAlign: 'center',
                          pointerEvents: 'none',
                        }}
                      >
                        {card.cardName}
                      </div>
                    )}
                    {isSelected && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          width: 20,
                          height: 20,
                          borderRadius: 999,
                          background: 'var(--gf-accent)',
                          color: 'var(--gf-bg-dark)',
                          fontSize: 13,
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.6)',
                          pointerEvents: 'none',
                        }}
                      >
                        ✓
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            {limit === undefined && (
              <button
                onClick={() => onConfirm(allIds)}
                disabled={allIds.length === 0}
                title="Resurrect every card listed"
                style={btnStyle('secondary', allIds.length === 0)}
                onMouseEnter={(e) => { if (allIds.length > 0) e.currentTarget.style.background = 'var(--gf-hover)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              >
                Resurrect All{allIds.length > 0 ? ` (${allIds.length})` : ''}
              </button>
            )}
            {canDrag && (limit !== 1 || perPlayer) && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  color: 'var(--gf-text-dim)',
                  fontSize: 11,
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
                title="Keep this picker open after dragging a card out"
              >
                <span
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 3,
                    border: leaveOpen ? '1.5px solid var(--gf-accent)' : '1.5px solid var(--gf-border)',
                    background: leaveOpen ? 'var(--gf-hover-strong)' : 'transparent',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    transition: 'border-color 0.15s, background 0.15s',
                  }}
                >
                  {leaveOpen && (
                    <svg width="12" height="12" viewBox="0 0 10 10" fill="none">
                      <path d="M2 5L4.5 7.5L8 3" stroke="var(--gf-text-bright)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <input
                  type="checkbox"
                  checked={leaveOpen}
                  onChange={(e) => setLeaveOpen(e.target.checked)}
                  className="sr-only"
                />
                Leave open
              </label>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={onCancel}
              style={btnStyle('ghost', false)}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--gf-hover)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              Cancel
            </button>
            <button
              onClick={() => onConfirm(validSelected)}
              disabled={totalSelected === 0}
              style={btnStyle('primary', totalSelected === 0)}
              onMouseEnter={(e) => { if (totalSelected > 0) e.currentTarget.style.background = 'var(--gf-accent)'; }}
              onMouseLeave={(e) => { if (totalSelected > 0) e.currentTarget.style.background = 'var(--gf-accent)'; }}
            >
              Resurrect{totalSelected > 0 ? ` (${totalSelected})` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Three button variants, all in the goldfish parchment palette. */
function btnStyle(variant: 'primary' | 'secondary' | 'ghost', disabled: boolean): React.CSSProperties {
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
      border: '1px solid var(--gf-accent)',
      background: disabled ? 'transparent' : 'var(--gf-accent)',
      color: disabled ? 'var(--gf-text-dim)' : 'var(--gf-bg-dark)',
      opacity: disabled ? 0.6 : 1,
    };
  }
  // secondary + ghost share the bordered-pill look; ghost is a touch quieter.
  return {
    ...base,
    border: '1px solid var(--gf-border)',
    background: 'transparent',
    color: variant === 'ghost' ? 'var(--gf-text-dim)' : 'var(--gf-text-bright)',
    opacity: disabled ? 0.5 : 1,
  };
}
