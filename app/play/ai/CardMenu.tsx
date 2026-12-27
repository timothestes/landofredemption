'use client';

// What a card can do now, on the online table's own card menu.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { anchorContextMenu } from '@/app/shared/components/contextMenuPosition';
import { ITEM_STYLE, SEPARATOR_STYLE } from '@/app/shared/components/SubMenuActionRow';
import { getCardImageUrl, CARD_IMAGE_ASPECT_RATIO } from '@/app/shared/utils/cardImageUrl';

export interface MenuItem { label: string; /** Why it would be a waste. */ warn?: string; onClick: () => void }

interface CardMenuProps {
  card: { name: string; img: string };
  /** Where the card is on screen: the menu opens beside it. */
  at: { left: number; top: number; width: number; height: number };
  /** Open over the card, not beside it: a card in hand has others next to it. */
  above: boolean;
  items: MenuItem[];
  isTouch: boolean;
  onRead: () => void;
  onClose: () => void;
}

export function CardMenu({ card, at, above, items, isTouch, onRead, onClose }: CardMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setPos(anchorContextMenu(
      above ? at.left : at.left + at.width + 6,
      above ? at.top - el.offsetHeight - 6 : at.top,
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    ));
  }, [at.left, at.top, at.width, above]);

  useEffect(() => {
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    // Before a window of cards hears it: Escape closes the menu first.
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('touchstart', outside);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('touchstart', outside);
      document.removeEventListener('keydown', key, true);
    };
  }, [onClose]);

  const item = { ...ITEM_STYLE, ...(isTouch ? { minHeight: 44, fontSize: 14 } : {}) };
  const hover = {
    onMouseEnter: (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'var(--gf-hover)'; },
    onMouseLeave: (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'transparent'; },
  };
  return (
    <div
      ref={ref}
      data-context-menu
      data-modal-keep-open
      data-ai-menu
      onContextMenu={(e) => e.preventDefault()}
      style={{
        position: 'fixed',
        left: pos?.left ?? 0,
        top: pos?.top ?? 0,
        visibility: pos ? 'visible' : 'hidden',
        zIndex: 900,
        maxWidth: 'min(340px, calc(100vw - 16px))',
        background: 'var(--gf-bg)',
        border: '1px solid var(--gf-border)',
        borderRadius: 6,
        padding: '4px 0',
        boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
      }}
    >
      <button type="button" style={{ ...item, fontWeight: 700 }} onClick={onRead} aria-label={`Read ${card.name}`} {...hover}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getCardImageUrl(card.img)} alt="" style={{ width: isTouch ? 64 : 28, aspectRatio: CARD_IMAGE_ASPECT_RATIO, borderRadius: 3, flexShrink: 0 }} />
        <span>
          {card.name}
          <span style={{ display: 'block', color: 'var(--gf-text-dim)', fontSize: 10, fontWeight: 400 }}>{isTouch ? 'Tap' : 'Click'} to read</span>
        </span>
      </button>
      <div style={SEPARATOR_STYLE} />
      {items.map((i) => (
        <button key={i.label} type="button" style={item} onClick={i.onClick} {...hover}>
          <span>
            {i.label}
            {i.warn && <span style={{ display: 'block', color: 'var(--gf-accent)', fontSize: 12 }}>{i.warn}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
