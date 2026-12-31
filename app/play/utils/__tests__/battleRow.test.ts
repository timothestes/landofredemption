import { describe, expect, it } from 'vitest';
import { battleSpots, halfOf, layOutBattle, type BattleDrop, type BattleHalf, type BattleRowCard } from '../battleRow';

// A 1440 x 900 window: a 935 px wide battle, 62 px cards.
const DESK = { midX: 467, middle: 82, halfWidth: 459, cardWidth: 62 };
const PHONE = { midX: 358, middle: 76, halfWidth: 350, cardWidth: 56 };

/** Plays cards one by one, each dropped where told, like the table does. */
function table(area = DESK) {
  let cards: BattleRowCard[] = [];
  let next = 1;
  const drop = (id: string, owner: BattleHalf, kind: BattleRowCard['kind'], centerX: number) => {
    const card: BattleDrop['card'] = { id, owner, kind, zoneIndex: next++ };
    const spot = battleSpots([{ card, centerX }], cards, area)[id];
    cards = [...cards.filter((c) => c.id !== id), { ...card, posX: spot.x, posY: spot.y }];
  };
  return {
    drop,
    leave: (id: string) => { cards = cards.filter((c) => c.id !== id); },
    /** Where a card is drawn: its middle. */
    at: (id: string) => layOutBattle(cards, area).x.get(id)! + area.cardWidth / 2,
    row: (half: BattleHalf) => {
      const { order, x } = layOutBattle(cards, area);
      const mine = order.filter((id) => halfOf(cards.find((c) => c.id === id)!) === half);
      return { ids: mine, x: mine.map((id) => x.get(id)!) };
    },
    cards: () => cards,
  };
}

describe('the battle row', () => {
  it('puts each Enhancement beside the character it was dropped on', () => {
    const t = table();
    t.drop('David', 'my', 'character', 700);
    t.drop('Jonathan', 'my', 'character', 800);
    t.drop('first', 'my', 'enhancement', t.at('David') + 5);
    t.drop('second', 'my', 'enhancement', t.at('Jonathan'));
    t.drop('third', 'my', 'enhancement', t.at('first'));
    expect(t.row('my').ids).toEqual(['David', 'first', 'third', 'Jonathan', 'second']);
  });

  it('mirrors the two sides', () => {
    const t = table();
    for (const [half, x] of [['my', 700], ['opponent', 200]] as const) {
      t.drop(`${half} character`, half, 'character', x);
      t.drop(`${half} enhancement`, half, 'enhancement', x);
    }
    const mine = t.row('my').x;
    const theirs = t.row('opponent').x;
    mine.forEach((x, i) => expect(x - DESK.midX).toBeCloseTo(DESK.midX - theirs[i] - DESK.cardWidth));
  });

  it('never hands an Enhancement to another character when its own leaves', () => {
    const t = table();
    t.drop('David', 'my', 'character', 700);
    t.drop('Jonathan', 'my', 'character', 800);
    t.drop('on David', 'my', 'enhancement', t.at('David'));
    t.leave('David');
    t.drop('Abishai', 'my', 'character', 700);
    t.drop('on Jonathan', 'my', 'enhancement', t.at('Jonathan'));
    expect(t.row('my').ids).toEqual(['Jonathan', 'on Jonathan', 'Abishai', 'on David']);
  });

  it('keeps who is with whom with five characters and seven Enhancements', () => {
    const t = table();
    for (let c = 0; c < 5; c++) t.drop(`c${c}`, 'my', 'character', 700);
    for (let e = 0; e < 7; e++) t.drop(`e${e}`, 'my', 'enhancement', t.at(`c${e % 3}`));
    expect(t.row('my').ids).toEqual(['c0', 'e0', 'e3', 'e6', 'c1', 'e1', 'e4', 'c2', 'e2', 'e5', 'c3', 'c4']);
  });

  it('gives the buttons in the middle to neither side', () => {
    const t = table();
    t.drop('mine', 'my', 'character', DESK.midX - 40);
    t.drop('theirs', 'opponent', 'character', DESK.midX + 40);
    expect(t.row('my').ids).toEqual(['mine']);
    expect(t.row('opponent').ids).toEqual(['theirs']);
    // Already in the battle, it takes a drop clear of the middle to change sides.
    t.drop('mine', 'my', 'character', DESK.midX - 70);
    expect(t.row('my').ids).toEqual(['mine']);
    t.drop('mine', 'my', 'character', 200);
    expect(t.row('opponent').ids).toEqual(['theirs', 'mine']);
  });

  it('puts my Enhancement on a borrowed character on my side', () => {
    const t = table();
    t.drop('borrowed', 'opponent', 'character', 700);
    t.drop('mine', 'my', 'enhancement', 700);
    expect(t.row('my').ids).toEqual(['borrowed', 'mine']);
  });

  it('leaves a card where it is when it is dropped back by its own character', () => {
    const t = table();
    t.drop('David', 'my', 'character', 700);
    t.drop('Jonathan', 'my', 'character', 800);
    t.drop('e', 'my', 'enhancement', t.at('David'));
    const was = t.cards().find((c) => c.id === 'e')!;
    t.drop('e', 'my', 'enhancement', t.at('e') + 10);
    expect(t.cards().find((c) => c.id === 'e')).toMatchObject({ posX: was.posX, posY: was.posY });
    t.drop('e', 'my', 'enhancement', t.at('Jonathan') + 10);
    expect(t.row('my').ids).toEqual(['David', 'Jonathan', 'e']);
  });

  it.each([['desktop', DESK], ['phone', PHONE]] as const)('fits up to 14 cards on a side: %s', (_, area) => {
    const t = table(area);
    for (let n = 1; n <= 14; n++) {
      const character = n <= 2 || n % 4 === 0;
      t.drop(`k${n}`, 'my', character ? 'character' : 'enhancement', character ? area.midX + 200 : t.at('k1'));
      const { ids, x } = t.row('my');
      expect(x[0]).toBeGreaterThanOrEqual(area.midX + area.middle - 0.01);
      expect(x[x.length - 1] + area.cardWidth).toBeLessThanOrEqual(area.midX + area.halfWidth + 0.01);
      const steps = x.slice(1).map((at, i) => at - x[i]);
      // Never less than the icon box with the numbers.
      for (const step of steps) expect(step).toBeGreaterThanOrEqual(area.cardWidth * 0.219);
      // The newest card is whole.
      const newest = ids.indexOf(`k${n}`);
      if (newest < ids.length - 1) expect(steps[newest]).toBeGreaterThanOrEqual(area.cardWidth);
    }
  });

  it('covers nothing in an ordinary battle on a computer', () => {
    const t = table();
    t.drop('David', 'my', 'character', 700);
    t.drop('Jonathan', 'my', 'character', 800);
    for (const id of ['a', 'b', 'c']) t.drop(id, 'my', 'enhancement', t.at('David'));
    const { x } = t.row('my');
    for (let i = 1; i < x.length; i++) expect(x[i] - x[i - 1]).toBeGreaterThanOrEqual(DESK.cardWidth);
  });

  it('keeps face-down cards apart at the outer end', () => {
    const t = table();
    t.drop('hidden', 'my', 'other', 700);
    t.drop('David', 'my', 'character', 700);
    expect(t.row('my').ids).toEqual(['David', 'hidden']);
  });

  it('reads an Enhancement dropped loosely on a character by a player with Auto Organize off', () => {
    const cards: BattleRowCard[] = [
      { id: 'a', owner: 'my', kind: 'character', zoneIndex: 1, posX: 0.6, posY: 0.2 },
      { id: 'b', owner: 'my', kind: 'character', zoneIndex: 2, posX: 0.8, posY: 0.2 },
      { id: 'on a', owner: 'my', kind: 'enhancement', zoneIndex: 3, posX: 0.63, posY: 0.3 },
      { id: 'on neither', owner: 'my', kind: 'enhancement', zoneIndex: 4, posX: 0.7, posY: 0.3 },
    ];
    expect(layOutBattle(cards, DESK).order).toEqual(['a', 'on a', 'b', 'on neither']);
  });
});
