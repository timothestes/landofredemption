import { describe, expect, it } from 'vitest';
import { placeLines, wrapInto, type Box } from '../battleLines';

const measure = (text: string) => text.length * 6;
const size = { measure, extra: 40, rowHeight: 14, padding: 8 };
const LINE = 'The Annunciation negates all but good nativity cards';
const area: Box = { x: 500, y: 20, width: 460, height: 120 };
const clear = (a: Box, b: Box) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

it('is as wide as its longest row', () => {
  const { rows, width } = wrapInto(LINE, 2, measure);
  expect(rows).toEqual(['The Annunciation negates', 'all but good nativity cards']);
  expect(width).toBe(measure(rows[1]));
});

describe('placeLines', () => {
  it('is one row in the outer corner when nothing is there', () => {
    const [mine] = placeLines([LINE], area, [], false, size);
    expect(mine).toMatchObject({ rows: [LINE], y: 20 });
    expect(mine.x + mine.width).toBe(960);
    expect(placeLines(['A negates B'], area, [], true, size)[0].x).toBe(500);
  });

  it('keeps off the cards, and off each other', () => {
    const cards = [{ x: 560, y: 24, width: 62, height: 86 }, { x: 706, y: 24, width: 62, height: 86 }];
    const lines = placeLines([LINE, '“Accusers” negates OT humans'], area, cards, false, size);
    for (const line of lines) for (const card of cards) expect(clear(line, card)).toBe(true);
    expect(clear(lines[0], lines[1])).toBe(true);
    expect(lines[0]).toMatchObject({ y: 20, rows: { length: 3 } });
  });

  it('covers as little as it can when the side is full', () => {
    const [line] = placeLines([LINE], area, [{ ...area, width: 400 }], false, size);
    expect(line.x + line.width).toBe(960);
    expect(line.rows).toHaveLength(3);
  });
});
