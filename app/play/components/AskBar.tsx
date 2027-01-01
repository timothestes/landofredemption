'use client';

import { PICK_COLOR } from '@/app/shared/components/GameCardNode';
import { answersOnTable, type Ask } from '../lib/asks';
import { shortName } from '../lib/lostSouls';

interface AskBarProps {
  ask: Ask;
  /** Screen position, in the canvas container's px, of the line's top middle, or of its top left corner (`corner`). */
  x: number;
  y: number;
  corner: boolean;
  height: number;
  fontSize: number;
  maxWidth: number;
  /** Draw the dark strip too: the line is not on the battle's header, which has one. */
  strip: boolean;
  isTouch: boolean;
  onAnswer: (note: string) => void;
  /** Its toss was negated: back where it was played from. */
  onPutBack: () => void;
  dismissLabel: string;
  onDismiss: () => void;
}

/** How wide the line is, about, in px. */
export const askWidth = (ask: Ask, fontSize: number) => ask.text.length * fontSize * 0.58 + 48;

/**
 * One question at a time (see asks.ts), in the battle's header, as in a game
 * against the computer. A card is chosen on the table itself, where those that
 * fit are lit in the colour of the words: never from a list of names, however
 * few there are. The card that asks has a gold edge. It does not block the
 * table: a player who does not answer just plays on.
 */
export function AskBar({ ask, x, y, corner, height, fontSize, maxWidth, strip, isTouch, onAnswer, onPutBack, dismissLabel, onDismiss }: AskBarProps) {
  const button = 'pointer-events-auto relative rounded border border-[#c4955a]/70 bg-[rgba(20,14,8,0.95)] px-3 text-[12px] font-medium text-[#f0dcc0] after:absolute after:-inset-x-1 after:-inset-y-2 hover:bg-[#3d2d1a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c4955a]';
  const answers = [...(ask.answers ?? []).map(({ label, note }) => ({ label, onClick: () => onAnswer(note) })), ...(ask.putBack ? [{ label: 'Put it back', onClick: onPutBack }] : [])];
  return (
    <div
      role="status"
      data-testid="ask-bar"
      className="pointer-events-none absolute flex w-max flex-col items-center motion-safe:animate-in motion-safe:fade-in"
      style={{ left: x, top: y, transform: corner ? undefined : 'translateX(-50%)', maxWidth, zIndex: 45 }}
    >
      <div className={`flex max-w-full items-center gap-3 whitespace-nowrap ${strip ? 'rounded-sm bg-[rgba(10,5,5,0.88)] px-3' : ''}`} style={{ height }}>
        <span className="min-w-0 truncate font-cinzel font-bold leading-[1.2] tracking-[0.04em]" style={{ fontSize, color: answersOnTable(ask).length > 0 ? PICK_COLOR : '#f0dcc0' }}>
          {!ask.putBack && <span className="sr-only">{shortName(ask.card.name)}: </span>}
          {ask.text}
        </span>
        <button
          type="button"
          className={`pointer-events-auto relative shrink-0 text-[11px] leading-none text-[#e8d5a3]/80 underline-offset-2 after:absolute after:-inset-x-3 hover:text-[#e8d5a3] hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#c4955a] ${isTouch ? 'after:-inset-y-3' : 'after:-inset-y-1'}`}
          onClick={onDismiss}
        >
          {dismissLabel}
        </button>
      </div>
      {answers.length > 0 && (
        <div className="mt-1 flex gap-3">
          {answers.map(({ label, onClick }) => <button key={label} type="button" className={button} style={{ height: isTouch ? 26 : 24 }} onClick={onClick}>{label}</button>)}
        </div>
      )}
    </div>
  );
}
