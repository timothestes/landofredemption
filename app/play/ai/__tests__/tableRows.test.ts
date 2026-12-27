import { describe, expect, it } from 'vitest';
import { quickMove } from '@/lib/battleRules/ai';
import { numbersOf } from '@/lib/battleRules/engine';
import { createGame, playGame } from '@/lib/battleRules/game';
import { cardRows, condense, retell } from '../tableRows';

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
  it('hold every card once', () => {
    const s = createGame({ seed: 1 });
    const rows = cardRows(s, new Map(), 0);
    expect(new Set(rows.map((r) => r.id)).size).toBe(s.cards.length);
  });

  it('add up to the numbers the rules fight with', () => {
    for (let seed = 1; seed <= 15; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let s = createGame({ seed }); s.decision; s = playGame(s, quickMove(s, random, 0.3))) {
        for (const side of [0, 1] as const) {
          const rows = cardRows(s, new Map(), 0).filter((r) => r.zone === 'battle' && s.cards[Number(r.id) - 1].side === side);
          const sum = (key: 'strength' | 'toughness') => rows.reduce((n, r) => n + Number(r[key]), 0);
          expect({ strength: sum('strength'), toughness: sum('toughness') }).toEqual(numbersOf(s, side));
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
