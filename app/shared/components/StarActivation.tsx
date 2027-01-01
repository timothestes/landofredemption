'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useCardPreview } from '@/app/goldfish/state/CardPreviewContext';
import { ModalCardHoverPreview, useModalCardHover } from '@/app/shared/components/ModalCardHoverPreview';
import { overBoard } from '@/app/shared/layout/boardArea';
import type { GameCard } from '@/app/shared/types/gameCard';
import { CARD_IMAGE_ASPECT_RATIO, getCardImageUrl } from '@/app/shared/utils/cardImageUrl';
import { abilityLabel, getEffectiveAbilities } from '@/lib/cards/cardAbilities';
import { hasGoodStar, starPiles, starText, type StarPile } from '@/lib/cards/starCards';

const OPEN: Record<StarPile, string> = { deck: 'Search deck', reserve: 'Open Reserve', discard: 'Open discard pile' };

/** "Limit twice per game." */
const USES_PER_GAME = 2;

const CINZEL = 'var(--font-cinzel), Georgia, serif';

const PANEL: React.CSSProperties = {
  pointerEvents: 'auto',
  background: 'rgba(var(--gf-bg-dark-rgb), 0.97)',
  border: '1px solid rgba(var(--gf-border-rgb), 0.4)',
  borderRadius: 8,
  boxShadow: '0 4px 24px rgba(0, 0, 0, 0.5)',
  color: 'var(--gf-text-bright)',
};

const button = (primary: boolean, disabled = false): React.CSSProperties => ({
  minHeight: 34,
  padding: '6px 14px',
  borderRadius: 6,
  fontSize: 13,
  fontFamily: CINZEL,
  whiteSpace: 'nowrap',
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.5 : 1,
  border: `1px solid ${primary ? 'var(--gf-accent)' : 'var(--gf-border)'}`,
  background: primary && !disabled ? 'var(--gf-accent)' : 'transparent',
  color: primary && !disabled ? 'var(--gf-bg-dark)' : 'var(--gf-text-bright)',
});

function useHover() {
  const { setPreviewCard, isLoupeVisible } = useCardPreview();
  return useModalCardHover(300, { setPreviewCard, isLoupeVisible, keepPreviewOnLeave: true });
}

/**
 * Star of Bethlehem: "You may reveal discard pile and up to X cards from hand:
 * Activate up to X good * abilities on those cards and/or cards you control."
 * First the cards are picked, then their stars are used one by one.
 */
export function StarActivation({ zones, limit, uses, onActivate, onExecute, onOpen, onClose }: {
  /** This player's cards. */
  zones: Record<string, GameCard[]>;
  limit: number;
  /** How often this player has done this in this game ("Limit twice per game"). */
  uses: number;
  /** The cards are chosen: show them. */
  onActivate: (ids: string[]) => void;
  onExecute: (instanceId: string, abilityIndex: number) => void;
  /** Opens the window of one of the player's piles. */
  onOpen: (pile: StarPile) => void;
  /** `used`: every star has been used, so the Dominant is done. */
  onClose: (used: boolean) => void;
}) {
  const [picked, setPicked] = useState<GameCard[] | null>(null);
  const [step, setStep] = useState(0);
  if (picked) {
    return (
      <StarSteps
        cards={picked}
        step={step}
        onExecute={onExecute}
        onOpen={onOpen}
        onNext={() => (step + 1 < picked.length ? setStep(step + 1) : onClose(true))}
      />
    );
  }
  const stars = (...from: string[]) => from.flatMap((zone) => zones[zone] ?? []).filter((c) => !c.isFlipped && hasGoodStar(c));
  return (
    <StarPicker
      groups={[
        { label: 'Hand', cards: stars('hand') },
        { label: 'In play', cards: stars('territory', 'battle') },
        { label: 'Discard pile', cards: stars('discard') },
      ]}
      limit={limit}
      uses={uses}
      onConfirm={(cards) => {
        onActivate(cards.map((c) => c.instanceId));
        setPicked(cards);
      }}
      onCancel={() => onClose(false)}
    />
  );
}

/** The cards are clicked in the order they will be used. */
function StarPicker({ groups, limit, uses, onConfirm, onCancel }: {
  groups: { label: string; cards: GameCard[] }[];
  limit: number;
  uses: number;
  onConfirm: (cards: GameCard[]) => void;
  onCancel: () => void;
}) {
  const [picks, setPicks] = useState<string[]>([]);
  const { hover, onCardMouseEnter, onCardMouseLeave } = useHover();
  const shown = groups.filter((g) => g.cards.length > 0);
  const all = shown.flatMap((g) => g.cards);
  // A card may leave while the window is open.
  const picked = picks.flatMap((id) => all.find((c) => c.instanceId === id) ?? []);
  const full = picked.length >= limit;
  // Asked, never blocked: a use may have been taken back by hand.
  const spent = uses >= USES_PER_GAME;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div
      data-blocking-prompt
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}
      style={{ ...overBoard(), zIndex: 900, pointerEvents: 'auto' }}
    >
      <div
        role="dialog"
        aria-label="Activate stars"
        data-testid="star-picker"
        onContextMenu={(e) => e.preventDefault()}
        style={{ ...PANEL, padding: '16px 20px', width: 'min(640px, 94vw)', maxHeight: '80vh', display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '2px 12px' }}>
          <div style={{ fontSize: 16, fontFamily: CINZEL }}>Activate up to {limit} star{limit === 1 ? '' : 's'}</div>
          <div data-testid="star-uses" style={{ fontSize: 12, color: spent ? 'var(--gf-text-bright)' : 'var(--gf-text-dim)' }}>
            {spent ? `Limit reached: used ${uses} times this game` : `Use ${uses + 1} of ${USES_PER_GAME} this game`}
          </div>
        </div>
        <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {shown.length === 0 && <div style={{ fontSize: 13, color: 'var(--gf-text-dim)' }}>You have no good star cards.</div>}
          {shown.map(({ label, cards }) => (
            <div key={label}>
              <div style={{ fontSize: 12, marginBottom: 6, color: 'var(--gf-text-dim)' }}>{label}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 10 }}>
                {cards.map((card) => {
                  const order = picked.indexOf(card) + 1;
                  const disabled = full && !order;
                  return (
                    <button
                      key={card.instanceId}
                      type="button"
                      aria-label={card.cardName}
                      aria-pressed={order > 0}
                      disabled={disabled}
                      onClick={() => setPicks(order ? picks.filter((id) => id !== card.instanceId) : [...picks, card.instanceId])}
                      onMouseEnter={(e) => onCardMouseEnter(card.cardImgFile, card.cardName, e, card.instanceId)}
                      onMouseLeave={onCardMouseLeave}
                      style={{ position: 'relative', display: 'flex', flexDirection: 'column', textAlign: 'left', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1 }}
                    >
                      <img
                        src={getCardImageUrl(card.cardImgFile)}
                        alt=""
                        draggable={false}
                        style={{ width: '100%', aspectRatio: CARD_IMAGE_ASPECT_RATIO, objectFit: 'contain', borderRadius: 4, outline: order ? '3px solid var(--gf-accent)' : 'none', outlineOffset: -1 }}
                      />
                      <span style={{ fontSize: 11, lineHeight: 1.3, marginTop: 4, color: 'rgba(var(--gf-text-bright-rgb), 0.85)' }}>{starText(card.specialAbility)}</span>
                      {order > 0 && (
                        <span style={{ position: 'absolute', top: 5, right: 5, width: 24, height: 24, borderRadius: 999, background: 'var(--gf-accent)', color: 'var(--gf-bg-dark)', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 4px rgba(0,0,0,0.6)' }}>
                          {order}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" style={button(false)} onClick={onCancel}>Cancel</button>
          <button type="button" style={button(true, picked.length === 0)} disabled={picked.length === 0} onClick={() => onConfirm(picked)}>
            {spent ? 'Activate Anyway' : `Activate${picked.length > 0 ? ` ${picked.length}` : ''}`}
          </button>
        </div>
      </div>
      <ModalCardHoverPreview hover={hover} />
    </div>
  );
}

/** The picked stars, one at a time. The table stays free, since most stars are carried out on it. */
function StarSteps({ cards, step, onExecute, onOpen, onNext }: {
  cards: GameCard[];
  step: number;
  onExecute: (instanceId: string, abilityIndex: number) => void;
  onOpen: (pile: StarPile) => void;
  onNext: () => void;
}) {
  const { hover, onCardMouseEnter, onCardMouseLeave } = useHover();
  const card = cards[step];
  // The entries that can be used from hand are the star's; the others are what the card does in play.
  const abilities = getEffectiveAbilities(card)
    .map((ability, index) => ({ ability, index }))
    .filter(({ ability }) => ability.sourceZones?.includes('hand'));
  const bar = useRef<HTMLDivElement>(null);
  // Notices go under it (noticeTop). Its height follows its text.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const publish = () => root.style.setProperty('--star-bar-bottom', `${bar.current!.getBoundingClientRect().bottom}px`);
    const resized = new ResizeObserver(publish);
    resized.observe(bar.current!);
    return () => {
      resized.disconnect();
      root.style.removeProperty('--star-bar-bottom');
    };
  }, []);
  return (
    <div style={{ ...overBoard('top'), zIndex: 450 }}>
      <div
        ref={bar}
        role="status"
        data-testid="star-steps"
        // Under the turn bar, which lies over the board on a phone and in practice mode.
        style={{ ...PANEL, marginTop: 'calc(58px - var(--board-top, 0px) + env(safe-area-inset-top, 0px))', padding: 10, maxWidth: 'min(560px, 94vw)', display: 'flex', alignItems: 'center', gap: 12 }}
      >
        <img
          src={getCardImageUrl(card.cardImgFile)}
          alt={card.cardName}
          draggable={false}
          onMouseEnter={(e) => onCardMouseEnter(card.cardImgFile, card.cardName, e)}
          onMouseLeave={onCardMouseLeave}
          style={{ height: 84, aspectRatio: CARD_IMAGE_ASPECT_RATIO, borderRadius: 3, flexShrink: 0 }}
        />
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 14, lineHeight: 1.35, fontFamily: 'Georgia, serif' }}>{starText(card.specialAbility)}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            {abilities.map(({ ability, index }) => (
              <button key={index} type="button" style={button(false)} onClick={() => onExecute(card.instanceId, index)}>{abilityLabel(ability)}</button>
            ))}
            {abilities.length === 0 && starPiles(starText(card.specialAbility)).map((pile) => (
              <button key={pile} type="button" style={button(false)} onClick={() => onOpen(pile)}>{OPEN[pile]}</button>
            ))}
            <button type="button" style={button(true)} onClick={onNext}>{step + 1 < cards.length ? 'Next star' : 'Done'}</button>
            {cards.length > 1 && (
              <span style={{ fontSize: 12, color: 'var(--gf-text-dim)' }}>{step + 1} of {cards.length}</span>
            )}
          </div>
        </div>
      </div>
      <ModalCardHoverPreview hover={hover} />
    </div>
  );
}
