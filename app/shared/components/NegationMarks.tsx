'use client';

import { Circle, Group, Path, Rect } from 'react-konva';

// How a card that is negated, or that negates others, looks on the table: a
// negated card is dimmed and has a small "no" sign, and the card that does it
// has a small shield. Drawn in the card's own frame by GameCardNode.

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
  /** The card being pointed at negates this one, or is negated by it. */
  linked: boolean;
}

/** lucide "ban" and "shield", each in a 24 by 24 box. */
const BAN = 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M6.3 6.3L17.7 17.7';
const SHIELD = 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z';

export function NegationMarks({ cardWidth, cardHeight, turn, negated, stamped, source, linked }: NegationMarksProps) {
  const r = Math.max(7, cardWidth * 0.13);
  // Half-way down: a battle on a phone hides the top of the cards in a Territory, and the Land of Bondage their lower part.
  // A negated card does nothing, so it is never a source too.
  const chip = negated ? !stamped && 'negated' : source && 'source';
  return (
    <Group listening={false}>
      {negated && (
        <Rect name="negated" width={cardWidth} height={cardHeight} fill="rgba(20, 18, 20, 0.44)" cornerRadius={4} perfectDrawEnabled={false} />
      )}
      {linked && (
        <Rect name="negation-link" x={1.5} y={1.5} width={cardWidth - 3} height={cardHeight - 3} cornerRadius={4} stroke={EDGE} strokeWidth={3} perfectDrawEnabled={false} />
      )}
      {chip && (
        <Group name={`${chip}-chip`} x={cardWidth - r - 2} y={cardHeight * 0.6} rotation={turn}>
          <Circle radius={r} fill={chip === 'source' ? EDGE : DARK} stroke={chip === 'source' ? '#2a0c08' : EDGE} strokeWidth={1.25} perfectDrawEnabled={false} />
          <Path
            data={chip === 'source' ? SHIELD : BAN}
            offsetX={12}
            offsetY={12}
            scaleX={r / 16}
            scaleY={r / 16}
            stroke={chip === 'source' ? '#2a0c08' : INK}
            strokeWidth={2.75}
            perfectDrawEnabled={false}
          />
        </Group>
      )}
    </Group>
  );
}
