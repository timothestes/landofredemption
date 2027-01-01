'use client';

// The one thing this game adds to the online table: a panel just above the
// person's hand that says what just happened and what they can do about it.

import { ZoomIn } from 'lucide-react';
import WaitingSpinner from '@/app/learn/components/WaitingSpinner';
import type { Rect } from '@/app/learn/components/tutorBubblePlacement';
import { GameToastContainer } from '@/app/shared/components/GameToast';
import { getCardImageUrl, CARD_IMAGE_ASPECT_RATIO } from '@/app/shared/utils/cardImageUrl';
import { SCORED } from './tableRows';

export interface PanelButton { label: string; main?: boolean; /** Only a magnifier: the label is read out. */ zoom?: boolean; onClick: () => void }
const ONE_LINE = { overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' } as const;
const TWO_LINES = { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden' } as const;
interface NamedCard { name: string; img: string }

export interface PanelContentProps {
  compact: boolean;
  news: { lines: string[]; card?: NamedCard; ended?: boolean };
  /** How to play, until the person has made a move. */
  intro?: string;
  /** With `source`, the card whose ability is asking. */
  about?: { source?: string; card?: NamedCard; text?: string; next?: string };
  ask: string;
  /** The card just picked, in place of the news. */
  card?: NamedCard;
  /** A word in the question, explained. */
  word?: string;
  buttons: PanelButton[];
  /** What the computer is doing, while the person waits for it. */
  waiting?: string;
  /** Something to try while waiting. */
  hint?: string;
  /** The switch for passing on Dominants, when the person holds one worth asking about. */
  autoPass?: { on: boolean; set: (on: boolean) => void };
  onShowCard: (card: NamedCard) => void;
}

interface GamePanelProps extends PanelContentProps {
  /** The person's Land of Bondage, which the panel lies in. */
  row: Rect;
  place: { left: number; width: number };
}

/**
 * Where the panel lies in the person's Land of Bondage: centered on the hand,
 * left of the zone's label. It depends on the screen alone, so the hand and the
 * message never move the panel or change its width.
 */
export function panelPlace(row: Rect, center: number, compact: boolean): { left: number; width: number } {
  const [least, most] = compact ? [300, 400] : [440, 600];
  const right = row.left + row.width - (compact ? 60 : 118);
  const width = Math.max(least, Math.min(most, 2 * (right - center)));
  return { left: Math.min(center - width / 2, right - width), width };
}

interface Seen { row: Rect; /** The middle of the hand. */ center: number }

/**
 * Zoomed in on a phone, the row can be off the screen, or the panel with it:
 * then it lies along the foot of the screen, so its buttons are always there.
 * `whole` is how the table lies with all of it in view.
 */
export function panelInView(now: Seen, whole: Seen, compact: boolean, screen: { w: number; h: number }): { row: Rect; place: { left: number; width: number } } {
  const place = panelPlace(now.row, now.center, compact);
  const { row } = now;
  const inView = row.top >= 0 && row.top + row.height <= screen.h && place.left >= 0 && place.left + place.width <= screen.w;
  if (inView || Math.abs(row.width - whole.row.width) < 1) return { row, place };
  return { row: { ...whole.row, top: screen.h - whole.row.height }, place: panelPlace(whole.row, whole.center, compact) };
}

/** One slim row just over the hand. It is as tall as the row it lies in, and only a long question makes it grow upward. */
export function GamePanel({ row, place, ...content }: GamePanelProps) {
  const { compact } = content;
  return (
    <div
      role="status"
      data-modal-keep-open
      data-ai-panel
      style={{
        position: 'fixed',
        ...place,
        bottom: `calc(100dvh - ${row.top + row.height}px + 4px)`,
        minHeight: row.height - 8,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        zIndex: PANEL_Z,
        boxSizing: 'border-box',
        padding: compact ? '4px 6px' : '8px 10px',
        borderRadius: 8,
        background: 'rgba(var(--gf-bg-dark-rgb), 0.95)',
        border: '1px solid rgba(var(--gf-accent-rgb), 0.45)',
        boxShadow: '0 6px 24px rgba(0,0,0,0.5)',
      }}
    >
      {/* Messages stay clear of the battle and its totals: above the panel, or over it on a phone, where the battle is right above. */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: compact ? 0 : '100%', height: compact ? '100%' : 48, pointerEvents: 'none' }}>
        <GameToastContainer inParent />
      </div>
      <PanelContent {...content} />
    </div>
  );
}

/** Over the rings, under the windows and menus. */
export const PANEL_Z = 490;

/** The panel's words and buttons, also shown at the foot of a window of cards. */
export function PanelContent({ compact, news, intro, about, ask, card, word, buttons, waiting, hint, autoPass, onShowCard }: PanelContentProps) {
  const pictured = (about?.source ? about.card : undefined) ?? card ?? about?.card ?? news.card;
  const faint = 'rgba(var(--gf-text-bright-rgb), 0.7)';
  // A phone has room for the question, or for what just happened when nothing is asked: what was done, and what that led to.
  // How a battle ended is always told.
  // The question below them says the same.
  const told = news.lines.filter((l) => !/^Turn \d+: your| would leave you with no character in battle/.test(l));
  const shown = compact ? (ask || about?.text ? (news.ended && !about?.source ? told.slice(-2) : []) : intro ? news.lines.slice(-1) : news.ended || news.lines.length < 3 ? news.lines.slice(-2) : [news.lines[0], news.lines.at(-1)!]) : ask || about?.source ? told.slice(about?.source ? -1 : news.ended ? -5 : -2) : news.lines.slice(-4);
  // So is a Lost Soul the computer rescues without a battle: the score never changes unexplained.
  const lines = news.lines.includes(SCORED) && !shown.includes(SCORED) ? [SCORED, ...shown] : shown;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 8 : 12, color: 'var(--gf-text-bright)', fontSize: compact ? 12 : 14, lineHeight: 1.3 }}>
      {pictured && (
        <button
          type="button"
          onClick={() => onShowCard(pictured)}
          onMouseEnter={() => onShowCard(pictured)}
          aria-label={`Read ${pictured.name}`}
          style={{ flexShrink: 0, width: compact ? 28 : 46, padding: 0, border: 0, background: 'none', cursor: 'pointer' }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getCardImageUrl(pictured.img)} alt="" style={{ display: 'block', width: '100%', aspectRatio: CARD_IMAGE_ASPECT_RATIO, borderRadius: 3 }} />
        </button>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* On a phone, which card is asking matters more. */}
        {intro && !(compact && about?.source) && <p style={{ margin: 0, fontSize: 12, color: faint }}>{intro}</p>}
        {lines.map((line, i) => (
          <p key={i} style={{ margin: 0, ...(about?.source && TWO_LINES), fontSize: ask || about?.source ? 12 : undefined, color: ask || about?.source ? faint : undefined }}>{line}</p>
        ))}
        {waiting && (
          <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: faint }}>
            <WaitingSpinner size={11} color="var(--gf-accent)" /> {waiting}
          </p>
        )}
        {hint && <p style={{ margin: 0, fontSize: 12, color: faint }}>{hint}</p>}
        {about?.source && <p style={{ margin: 0, fontWeight: 700, color: 'var(--gf-accent)', ...(compact && ONE_LINE) }}>{about.source}</p>}
        {/* On a phone a long ability is cut short: the picture beside it opens the card. */}
        {about?.text && <p style={{ margin: 0, ...(compact && about.source && { ...TWO_LINES, fontSize: 11 }) }}>{about.text}</p>}
        {ask && <p style={{ margin: 0, fontWeight: 700 }}>{ask}</p>}
        {word && !compact && <p style={{ margin: 0, fontSize: 12, color: faint }}>{word}</p>}
        {about?.next && <p style={{ margin: 0, ...ONE_LINE, fontSize: compact ? 11 : 12, color: faint }}>{about.next}</p>}
        {autoPass && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, fontSize: 12, color: faint, cursor: 'pointer' }}>
            <input type="checkbox" checked={autoPass.on} onChange={(e) => autoPass.set(e.target.checked)} />
            {compact ? 'Stop asking about Dominants' : 'Don’t stop to ask about my Dominants'}
          </label>
        )}
      </div>
      {buttons.length > 0 && (
        <div style={{ display: 'flex', flexDirection: compact ? 'row' : 'column', flexShrink: 0, gap: 6, ...(compact ? { maxWidth: '50%' } : { width: 140, alignSelf: 'flex-end' }) }}>
          {buttons.map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={b.onClick}
              aria-label={b.zoom ? b.label : undefined}
              style={{
                minHeight: compact ? 40 : 34,
                padding: compact ? '2px 10px' : '4px 10px',
                borderRadius: 4,
                cursor: 'pointer',
                fontWeight: 600,
                color: b.main ? 'var(--gf-bg-dark)' : 'var(--gf-text-bright)',
                background: b.main ? 'var(--gf-accent)' : 'rgba(var(--gf-accent-rgb), 0.12)',
                border: '1px solid rgba(var(--gf-accent-rgb), 0.5)',
              }}
            >
              {b.zoom ? <ZoomIn size={20} aria-hidden /> : b.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
