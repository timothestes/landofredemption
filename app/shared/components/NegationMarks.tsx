'use client';

import { Circle, Group, Path, Rect } from 'react-konva';

// How a card that is negated, or that negates others, looks on the table: a
// negated card is dimmed and has a small "no" sign, and the card that does it
// has a small lightning bolt. Drawn in the card's own frame by GameCardNode.

const INK = '#ffd9cf';
const EDGE = '#e8a090';
const DARK = 'rgba(24, 8, 6, 0.95)';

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
  return (
    <Rect name="negation-link" x={1.5} y={1.5} width={cardWidth - 3} height={cardHeight - 3} cornerRadius={4} stroke={EDGE} strokeWidth={3} listening={false} perfectDrawEnabled={false} />
  );
}
