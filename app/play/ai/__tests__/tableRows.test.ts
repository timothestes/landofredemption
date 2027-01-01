import { describe, expect, it } from 'vitest';
import { easyMove, quickMove } from '@/lib/battleRules/ai';
import { numbersOf } from '@/lib/battleRules/engine';
import { createGame, playGame } from '@/lib/battleRules/game';
import { sideTotals } from '@/app/play/lib/battleMath';
import { cardRows, negatedNote, condense, holdFor, playerId, newsOf, retell, rowId, SCORED } from '../tableRows';

describe('the log, told to the person', () => {
  const s = createGame({ seed: 1, decks: ['K', 'L'] });
  const [me, them] = s.names;
  it.each([
    [`${me} draws Lost Soul "Fat" [I Samuel 2:29], puts it in play and draws again.`, 'You draw Lost Soul "Fat" [I Samuel 2:29], put it in play and draw again.'],
    [`Pharaoh, Ramses II lets ${me.replace(/^The/, 'the')} look at a hand.`, 'Pharaoh, Ramses II lets you look at the computer’s hand.'],
    [`${me} draws 3 for the turn.`, 'You draw 3 for the turn.'],
    [`${them} attacks with Hannah.`, 'The computer attacks with Hannah.'],
    [`Moshe puts a Lost Soul in play from ${me.replace(/^The/, 'the')}’s deck.`, 'Moshe puts a Lost Soul in play from your deck.'],
    [`Moshe puts a Lost Soul in play from ${them.replace(/^The/, 'the')}’s deck.`, 'Moshe puts a Lost Soul in play from the computer’s deck.'],
    [`Turn 3: ${me}.`, 'Turn 3: your turn.'],
    [`Turn 4: ${them}.`, 'Turn 4: the computer’s turn.'],
    [`Displeased lets ${me.replace(/^The/, 'the')} look at opponent’s hand.`, 'Displeased lets you look at the computer’s hand.'],
    [`Displeased lets ${them.replace(/^The/, 'the')} look at opponent’s hand.`, 'Displeased lets the computer look at your hand.'],
  ])('%s', (line, told) => expect(retell(line, s.names, 0)).toBe(told));
});

describe('the rows of the table', () => {
  it('show a card the computer took for ten seconds, until it moves again', () => {
    const s = createGame({ seed: 1 });
    const c = s.cards.find((x) => x.owner === 1 && x.zone === 'hand')!;
    const row = (movedAt: number) => cardRows(s, new Map(), undefined, null, false, new Map([[c.id, { at: 5000, movedAt }]])).find((r) => r.id === rowId(c.id))!;
    expect(row(c.movedAt).revealExpiresAt?.toDate().getTime()).toBe(15000);
    expect(row(c.movedAt - 1).revealExpiresAt).toBeUndefined();
  });

  it('hold every card once', () => {
    const s = createGame({ seed: 1 });
    const rows = cardRows(s, new Map());
    expect(new Set(rows.map((r) => r.id)).size).toBe(s.cards.length);
  });

  it('lay a card that waits for a second pick on top of what it was dropped on', () => {
    const s = createGame({ seed: 1 });
    const card = s.cards.find((c) => c.owner === 0 && c.zone === 'hand')!;
    const rows = cardRows(s, new Map(), undefined, { card: card.id, zone: 'battle', posX: '0.6', posY: '0.1' });
    const held = rows.find((r) => r.id === rowId(card.id))!;
    expect(held.zone).toBe('battle');
    expect(rows.every((r) => r === held || r.zoneIndex < held.zoneIndex)).toBe(true);
  });

  it('lie apart in battle while one must be picked, weapons too', () => {
    for (let seed = 1; seed <= 15; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let s = createGame({ seed }); s.decision; s = playGame(s, quickMove(s, random, 0.3))) {
        for (const side of [0, 1] as const) {
          const rows = cardRows(s, new Map(), { w: 0.07, h: 0.65 }, null, true).filter((r) => r.zone === 'battle' && s.cards[Number(r.id) - 1].side === side);
          // A borrowed Hero is placed from its owner's end.
          const xs = rows.map((r) => (s.cards[Number(r.id) - 1].owner === side ? Number(r.posX) : 1 - 0.07 - Number(r.posX))).sort((x, y) => x - y);
          expect(rows.every((r) => r.equippedToInstanceId === 0n)).toBe(true);
          // Six cards lie clear of each other; more overlap evenly, half of each still in view.
          for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(xs.length <= 6 ? 0.07 : 0.03);
          if (xs.length) expect(xs.at(-1)! + 0.07).toBeLessThanOrEqual(1);
        }
      }
    }
  }, 30000);

  it('name what negates a card, unless that is negated itself', () => {
    const s = createGame({ seed: 1 });
    Object.assign(s.cards[0], { negated: true, negatedBy: [1, 2] });
    expect(negatedNote(s, 0)).toBe(`Negated by ${s.cards[1].name} and ${s.cards[2].name}`);
    s.cards[2].negated = true;
    expect(negatedNote(s, 0)).toBe(`Negated by ${s.cards[1].name}`);
  });

  it('add up to the numbers the rules fight with', () => {
    for (let seed = 1; seed <= 15; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let s = createGame({ seed }); s.decision; s = playGame(s, quickMove(s, random, 0.3))) {
        for (const side of [0, 1] as const) {
          for (const apart of [false, true]) {
            // The table tells whose side a card is on from where it lies.
            const rows = cardRows(s, new Map(), { w: 0.07, h: 0.65 }, null, apart).filter((r) => r.zone === 'battle');
            const { str, tgh } = sideTotals(rows.map((r) => ({
              ...r, ownerSeat: r.ownerId === playerId(0) ? '0' : '1', dbX: r.posX ? Number(r.posX) : 0, cardRelW: 0.07,
            })), `${side}`);
            expect({ strength: str, toughness: tgh }).toEqual(numbersOf(s, side));
          }
        }
      }
    }
  }, 30000);
});

it('tells a run of drawn Lost Souls as one piece of news', () => {
  const soul = (n: number) => `The computer draws Lost Soul "A" [Exodus ${n}:1], puts it in play and draws again.`;
  expect(condense([soul(1), soul(2), soul(3), 'You draw 3 for the turn.', soul(4)]))
    .toEqual(['The computer draws 3 Lost Souls and puts them in play.', 'You draw 3 for the turn.', soul(4)]);
});

it('tells the cards one card removes in one line', () => {
  expect(condense([
    'Burning Incense shuffles Abusive Taskmaster into deck.', 'Burning Incense shuffles Egyptian Archer into deck.', 'Burning Incense shuffles Pharaoh, Ramses II into deck.',
    'Quaking with Fear discards David.', 'You win the battle.',
  ])).toEqual([
    'Burning Incense shuffles Abusive Taskmaster, Egyptian Archer and Pharaoh, Ramses II into deck.',
    'Quaking with Fear discards David.', 'You win the battle.',
  ]);
});

it('tells cards going back to the same place in one line', () => {
  expect(condense(['Swept into the Sea goes back to battle.', 'Burning Bush goes back to battle.', 'Evade goes back to hand.', 'The 2 cards drawn with Evade go back to hand.']))
    .toEqual(['Swept into the Sea and Burning Bush go back to battle.', 'Evade goes back to hand.', 'The 2 cards drawn with Evade go back to hand.']);
});

it('tells a card that is played and what it negates in one line', () => {
  expect(condense(['You play Ruthless.', 'Ruthless negates Swept into the Sea.', 'Ruthless discards Swept into the Sea.']))
    .toEqual(['You play Ruthless, which negates Swept into the Sea.', 'Ruthless discards Swept into the Sea.']);
});

it('says when a Hero the computer brings in is the person’s own', () => {
  const { names } = createGame({ seed: 1 });
  const tell = (line: string, borrowed: string[]) => newsOf([line], 0, names, 0, borrowed)[0];
  expect(tell('Loyalty to David brings in Moses, the Deliverer, Miriam.', ['Moses, the Deliverer']))
    .toBe('Loyalty to David brings in Moses, the Deliverer from your territory, Miriam.');
  expect(tell('Loyalty to David brings in Miriam.', [])).toBe('Loyalty to David brings in Miriam.');
});

it('gives a card put down less time than a play', () => {
  expect(holdFor(['Turn 4: the computer’s turn.', 'The computer draws 3 for the turn.'])).toBe(1000);
  expect(holdFor(['The computer puts Goliath, Fear Bringer in territory.'])).toBe(1000);
  expect(holdFor(['The computer plays Ruthless, which negates Evade.'])).toBe(2100);
});

describe('Son of God', () => {
  const names = createGame({ seed: 1 }).names;
  const soul = 'Lost Soul "Dread" [Exodus 15:16]';
  const log = (who: string) => [`${who} plays Son of God.`, `Son of God negates ${soul}.`, `${soul} is rescued.`];

  it('is told in one line, and by whom, also when the Lost Soul was chosen in a move of its own', () => {
    expect(newsOf(log(names[1]), 0, names, 0)).toEqual([SCORED]);
    expect(newsOf(log(names[1]), 1, names, 0)).toEqual([SCORED]);
    expect(newsOf(log(names[0]), 1, names, 0)).toEqual(['You play Son of God and rescue a Lost Soul.']);
  });

  it('is kept for its own turn on Easy', () => {
    let kept = 0;
    let played = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let s = createGame({ seed }); s.decision;) {
        const { player, options } = s.decision;
        const i = player === 1 ? easyMove(s, random) : quickMove(s, random, 0.3);
        if (player === 1 && options.some((o) => o.label === 'Play Son of God')) {
          if (options[i].label === 'Play Son of God') {
            expect(s.active).toBe(1);
            played++;
          } else if (s.active === 0) kept++;
        }
        s = playGame(s, i);
      }
    }
    expect(played).toBeGreaterThan(0);
    expect(kept).toBeGreaterThan(0);
  }, 30000);
});
