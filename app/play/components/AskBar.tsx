'use client';

import { X } from 'lucide-react';
import { PICK_COLOR } from '@/app/shared/components/GameCardNode';
import { answersOnTable, type Ask } from '../lib/asks';

interface AskBarProps {
  ask: Ask;
  /** Screen position, in the canvas container's px, of the bar's top middle. */
  x: number;
  y: number;
  maxWidth: number;
  isTouch: boolean;
  onAnswer: (note: string) => void;
  /** Its toss was negated: back where it was played from. */
  onPutBack: () => void;
  onDismiss: () => void;
}

/**
 * One question at a time (see asks.ts), in a line. A card is
 * chosen on the table itself, where those that fit are lit: never from a list
 * of names, however few there are. It does not block the table: a player who
 * does not answer just plays on.
 */
export function AskBar({ ask, x, y, maxWidth, isTouch, onAnswer, onPutBack, onDismiss }: AskBarProps) {
  const button = `shrink-0 max-w-[180px] truncate rounded border border-[#c4955a]/60 bg-[#2a1f12] px-2.5 font-medium text-[#f0dcc0] hover:bg-[#3d2d1a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c4955a]`;
  const height = isTouch ? 34 : 26;
  return (
    <div
      role="group"
      aria-label={ask.text}
      data-testid="ask-bar"
      className="absolute flex w-max flex-wrap items-center justify-center gap-1.5 rounded-md border border-[#c4955a]/50 bg-[rgba(20,14,8,0.95)] px-2 py-1 text-[12px] text-[#e8d5a3] shadow-lg motion-safe:animate-in motion-safe:fade-in"
      style={{ left: x, top: y, transform: 'translateX(-50%)', maxWidth, zIndex: 45 }}
    >
      <span className="pr-0.5">{ask.text}{ask.toss && ' which character?'}</span>
      {answersOnTable(ask).length > 0 && <span style={{ color: PICK_COLOR }}>{isTouch ? 'Tap' : 'Click'} one</span>}
      {ask.answers?.map(({ label, note }) => (
        <button key={note} type="button" className={button} style={{ height }} onClick={() => onAnswer(note)}>{label}</button>
      ))}
      {ask.putBack && <button type="button" className={button} style={{ height }} onClick={onPutBack}>Put it back</button>}
      <button type="button" aria-label="Not now" title="Not now" className="flex shrink-0 items-center justify-center rounded text-[#e8d5a3]/70 hover:text-[#e8d5a3]" style={{ height, width: height }} onClick={onDismiss}>
        <X size={14} />
      </button>
    </div>
  );
}
