import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LessonHighlight, { mergeOverlapping, pileOrCell, ringTarget } from '../LessonHighlight';

const area = { left: 0, top: 0, width: 1000, height: 600 };
const joab = { left: 100, top: 400, width: 80, height: 110 };
const sibbechai = { left: 200, top: 400, width: 80, height: 110 };

const draw = (props: Parameters<typeof LessonHighlight>[0]) => renderToStaticMarkup(createElement(LessonHighlight, props));
const rings = (html: string) => html.match(/data-lesson-ring/g)?.length ?? 0;

describe('LessonHighlight', () => {
  it('rings each thing, with the table left bright, on the learner’s move', () => {
    const html = draw({ rects: [joab, sibbechai], dim: false, bounds: area });
    expect(rings(html)).toBe(2);
    expect(html).not.toContain('9999px');
  });

  it('dims the rest of the table round one ring on a line to read', () => {
    expect(draw({ rects: [joab], dim: true, bounds: area })).toContain('9999px');
  });

  it('leaves the table bright round one ring when told not to dim', () => {
    const html = draw({ rects: [joab], dim: false, bounds: area });
    expect(rings(html)).toBe(1);
    expect(html).not.toContain('9999px');
  });

  it('draws nothing with nothing to ring', () => {
    expect(draw({ rects: [], dim: true, bounds: area })).toBe('');
  });
});

describe('ringTarget', () => {
  it('points at a lone ring', () => {
    expect(ringTarget([joab])).toEqual({ target: joab, avoid: [] });
  });

  it('points at none of several rings, so he never picks one, and keeps off them all', () => {
    expect(ringTarget([joab, sibbechai])).toEqual({ target: null, avoid: [joab, sibbechai] });
  });

  it('points at nothing with no ring', () => {
    expect(ringTarget([])).toEqual({ target: null, avoid: [] });
  });
});

describe('mergeOverlapping', () => {
  // Two fanned cards in the hand overlap: one ring round both reads better
  // than two crossing rings (Tim, 12/03, the hint on turn 1).
  it('draws one ring round rings that overlap, and leaves the others alone', () => {
    const first = { left: 500, top: 600, width: 90, height: 120 };
    const second = { left: 570, top: 605, width: 90, height: 120 };
    const apart = { left: 100, top: 100, width: 80, height: 110 };
    expect(mergeOverlapping([first, second, apart])).toEqual([
      { left: 500, top: 600, width: 160, height: 125 },
      apart,
    ]);
  });

  it('merges a chain: the third overlaps only the second', () => {
    const a = { left: 0, top: 0, width: 50, height: 50 };
    const b = { left: 40, top: 0, width: 50, height: 50 };
    const c = { left: 80, top: 0, width: 50, height: 50 };
    expect(mergeOverlapping([a, b, c])).toEqual([{ left: 0, top: 0, width: 130, height: 50 }]);
  });

  it('keeps rings that only sit side by side', () => {
    expect(mergeOverlapping([joab, sibbechai])).toEqual([joab, sibbechai]);
  });
});

describe('pileOrCell', () => {
  const cell = { x: 1046, y: 541, width: 107, height: 111 };
  it('rings the pile card when it is drawn as a card (a desktop)', () => {
    const card = { x: 1070, y: 567, width: 58, height: 79 };
    expect(pileOrCell(card, cell)).toEqual(card);
  });
  it('rings the whole cell when the card is a small icon (a phone)', () => {
    expect(pileOrCell({ x: 815, y: 266, width: 14, height: 17 }, cell)).toEqual(cell);
  });
  it('falls back to whichever it has', () => {
    expect(pileOrCell(null, cell)).toEqual(cell);
    const icon = { x: 0, y: 0, width: 14, height: 17 };
    expect(pileOrCell(icon, null)).toEqual(icon);
    expect(pileOrCell(null, null)).toBeNull();
  });
});
