import { describe, expect, it } from 'vitest';
import { lessonPaintOrder } from '../lessonPaintOrder';

const card = (id: number, zoneIndex: number, cardType: string, isFlipped = false) =>
  ({ id: BigInt(id), zoneIndex: BigInt(zoneIndex), cardType, isFlipped });
const order = (cards: ReturnType<typeof card>[], asked: string[] = []) =>
  lessonPaintOrder(cards, new Set(asked)).map((c) => Number(c.id));

describe('the order a lesson draws the learner\'s Territory in', () => {
  it('is the table\'s own', () => {
    expect(order([card(1, 5, 'Hero'), card(2, 3, 'Fortress'), card(3, 4, 'Artifact')])).toEqual([2, 3, 1]);
  });

  it('puts the cards asked for over the rest, in the order they lay', () => {
    expect(order([card(1, 0, 'Hero'), card(2, 1, 'Hero'), card(3, 2, 'Hero')], ['1', '2'])).toEqual([3, 1, 2]);
  });

  it('puts the active Artifact over the ones under it, also when it was turned up from the bottom', () => {
    const fleece = card(1, 4, 'Artifact');
    const ark = card(2, 5, 'Artifact', true);
    expect(order([card(3, 0, 'Hero'), fleece, ark])).toEqual([3, 2, 1]);
    // A face-down one that is asked for still goes last.
    expect(order([card(1, 4, 'Artifact', true), card(2, 5, 'Artifact')], ['1'])).toEqual([2, 1]);
  });
});
