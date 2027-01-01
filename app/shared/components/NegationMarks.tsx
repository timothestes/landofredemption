'use client';

import { Circle, Group, Path, Rect } from 'react-konva';

// How a card that is negated, or that negates others, looks on the table: a
// negated card is dimmed and has a small "no" sign, and the card that does it
// has a small lightning bolt. Drawn in the card's own frame by GameCardNode.
// Below them, the locks of a restrict: a light one on the card that restricts
// somebody, a dark one on what the player at this screen can't play or search,
// and an open one on the character it leaves free.

const INK = '#ffd9cf';
const EDGE = '#e8a090';
const DARK = 'rgba(24, 8, 6, 0.95)';
const STEEL = '#cfd9e6';
const IRON = '#10141c';
const FREE = '#8fd6a4';
// Bluer than the lock, to stand out from a card's white border.
const STEEL_EDGE = '#8db8ea';

export interface NegationMarksProps {
  cardWidth: number;
  cardHeight: number;
  /** Takes the card's own turn back out, so the marks are upright for the viewer. */
  turn: number;
  /** This card is negated. `stamped`: a stamp says so already. */
  negated: boolean;
  stamped: boolean;
  /** This card is negating others now. */
  source: boolean;
  /** It has not stopped a card yet, but may: it waits for the next one, or the table is not sure. */
  waits: boolean;
}

/** lucide "ban" and "zap", each in a 24 by 24 box. */
const BAN = 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M6.3 6.3L17.7 17.7';
const BOLT = 'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z';

export function NegationMarks({ cardWidth, cardHeight, turn, negated, stamped, source, waits }: NegationMarksProps) {
  const r = Math.max(7, cardWidth * 0.13);
  // Half-way down: a battle on a phone hides the top of the cards in a Territory, and the Land of Bondage their lower part.
  // A negated card does nothing, so it is never a source too.
  const chip = negated ? !stamped && 'negated' : source ? 'source' : waits && 'waits';
  return (
    <Group listening={false}>
      {negated && (
        <Rect name="negated" width={cardWidth} height={cardHeight} fill="rgba(20, 18, 20, 0.44)" cornerRadius={4} perfectDrawEnabled={false} />
      )}
      {chip && (
        <Group name={`${chip}-chip`} x={r + 2} y={cardHeight * 0.6} rotation={turn}>
          <Circle radius={r} fill={chip === 'source' ? EDGE : DARK} stroke={chip === 'source' ? '#2a0c08' : EDGE} strokeWidth={chip === 'waits' ? 1.75 : 1.25} perfectDrawEnabled={false} />
          <Path
            data={chip === 'negated' ? BAN : BOLT}
            fill={chip === 'source' ? '#2a0c08' : undefined}
            offsetX={12}
            offsetY={12}
            scaleX={r / 16}
            scaleY={r / 16}
            stroke={chip === 'source' ? '#2a0c08' : chip === 'waits' ? EDGE : INK}
            strokeWidth={2.75}
            perfectDrawEnabled={false}
          />
        </Group>
      )}
    </Group>
  );
}

/** Around a card that negates the one being pointed at, or is negated by it. */
export function NegationLink({ cardWidth, cardHeight }: Pick<NegationMarksProps, 'cardWidth' | 'cardHeight'>) {
  return <Link name="negation-link" color={EDGE} cardWidth={cardWidth} cardHeight={cardHeight} />;
}

/** Around a card that restricts, or what it locks, while the other is pointed at. */
export function RestrictLink({ cardWidth, cardHeight }: Pick<NegationMarksProps, 'cardWidth' | 'cardHeight'>) {
  return <Link name="restrict-link" color={STEEL_EDGE} cardWidth={cardWidth} cardHeight={cardHeight} />;
}

function Link({ name, color, cardWidth, cardHeight }: { name: string; color: string; cardWidth: number; cardHeight: number }) {
  return (
    <Rect name={name} x={1.5} y={1.5} width={cardWidth - 3} height={cardHeight - 3} cornerRadius={4} stroke={color} strokeWidth={3} listening={false} perfectDrawEnabled={false} />
  );
}

/** A padlock: its body and its shackle, in a 24 by 24 box. */
const LOCK_BODY = 'M6.5 11h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z';
const LOCK_SHACKLE = 'M8 11V7.5a4 4 0 0 1 8 0V11';
const OPEN_SHACKLE = 'M8 11V6.5a4 4 0 0 1 7.8-1.2';

function Lock({ name, x, y, r, turn, light, open = false }: { name: string; x: number; y: number; r: number; turn: number; light: boolean; open?: boolean }) {
  const ink = light ? IRON : STEEL;
  const inBox = { offsetX: 12, offsetY: 12.5, scaleX: r / 16, scaleY: r / 16, stroke: ink, strokeWidth: 2.6, perfectDrawEnabled: false };
  return (
    <Group name={name} x={x} y={y} rotation={turn}>
      <Circle radius={r} fill={open ? FREE : light ? STEEL : 'rgba(14, 18, 26, 0.94)'} stroke={ink} strokeWidth={1.25} perfectDrawEnabled={false} />
      <Path data={LOCK_BODY} fill={ink} {...inBox} />
      <Path data={open ? OPEN_SHACKLE : LOCK_SHACKLE} {...inBox} />
    </Group>
  );
}

/** On a card that restricts a player now: under the place of the bolt, since a card can do both. */
export function RestrictMark({ cardWidth, cardHeight, turn }: Pick<NegationMarksProps, 'cardWidth' | 'cardHeight' | 'turn'>) {
  const r = Math.max(7, cardWidth * 0.13);
  return (
    <Group listening={false}>
      <Lock name="restrict-source" x={r + 2} y={Math.min(cardHeight * 0.6 + r * 2 + 3, cardHeight - r - 2)} r={r} turn={turn} light />
    </Group>
  );
}

/** On a character a restrict leaves free (the lone priest of Glory of the Lord): an open lock, across from a closed one. */
export function SparedMark({ cardWidth, cardHeight, turn }: Pick<NegationMarksProps, 'cardWidth' | 'cardHeight' | 'turn'>) {
  const r = Math.max(7, cardWidth * 0.13);
  return (
    <Group listening={false}>
      <Lock name="restrict-spared" x={cardWidth - r - 2} y={cardHeight * 0.6} r={r} turn={turn} light open />
    </Group>
  );
}

/** Over a card in hand that can't be played, or a pile that can't be searched. */
export function LockedOver({ cardWidth, cardHeight, turn = 0 }: { cardWidth: number; cardHeight: number; turn?: number }) {
  return (
    <Group listening={false}>
      <Rect width={cardWidth} height={cardHeight} fill="rgba(12, 14, 20, 0.5)" cornerRadius={4} perfectDrawEnabled={false} />
      <Lock name="restrict-lock" x={cardWidth / 2} y={cardHeight * 0.42} r={Math.max(9, cardWidth * 0.2)} turn={turn} light={false} />
    </Group>
  );
}
