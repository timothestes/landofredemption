import { describe, expect, it } from 'vitest';
import { quickMove } from '@/lib/battleRules/ai';
import { defOf, isCharacter, isProtectedFromHeroes, standing } from '@/lib/battleRules/engine';
import { createGame } from '@/lib/battleRules/game';
import { STARTER_CARDS } from '@/lib/battleRules/cards';
import { askFor, attackers, furtherLabel, menuLabel, questionFor, stepAfter, whyNot, type Question } from '../choices';
import { advanceTable, settle } from '../offers';

/** Every question put to the person over a few whole games. */
function questions(seeds: number) {
  const found: { question: Question; state: ReturnType<typeof createGame> }[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    let a = seed;
    const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
    let table = settle(createGame({ seed, decks: seed % 2 ? ['K', 'L'] : ['L', 'K'] }), 0);
    while (table.state.decision) {
      const question = questionFor(table, 0);
      if (question && !question.waiting) found.push({ question, state: table.state });
      table = advanceTable(table, quickMove(table.state, random, 0.3), 0);
    }
  }
  return found;
}

const asked = questions(30);

describe('what the person is asked', () => {
  it('never lists cards as buttons: a card is picked by clicking it', () => {
    const names = STARTER_CARDS.map((c) => c.name);
    for (const { question, state } of asked) {
      const asking = question.source === undefined ? undefined : state.cards[question.source].name;
      const buttons = stepAfter(question.choices, []).ready.map((c) => c.label);
      expect(buttons.length, buttons.join(' / ')).toBeLessThanOrEqual(3);
      // The card asking may name itself; any other card has to be clicked.
      for (const label of buttons) expect(names.filter((n) => n !== asking && label.includes(n)), label).toEqual([]);
    }
  });

  it('always says which card is asking and what it does, and lets you turn down what is optional', () => {
    for (const { question, state } of asked) {
      const { kind } = state.decision!;
      if (kind !== 'choice' && kind !== 'specialInitiative') continue;
      if (state.decision!.prompt === 'Your cards act one at a time.') {
        expect(question.ask || askFor(state, question.choices, [])).toBe('Choose whose ability happens first.');
        continue;
      }
      expect(question.source, state.decision!.prompt).toBeDefined();
      expect(defOf(state.cards[question.source!]).text).toContain(question.about);
      // A negate comes first and is not optional, whatever the rest of the card says.
      const optional = kind === 'specialInitiative' || question.choices.some((c) => /^(Look at|Draw)/.test(c.label));
      if (optional) expect(stepAfter(question.choices, []).ready.map((c) => c.label)).toContainEqual(expect.stringMatching(/nothing|Do not/));
    }
  });

  it('has a true reason for every card in hand that cannot be used', () => {
    for (const { question, state: s } of asked) {
      const usable = new Set([...question.choices, ...question.quiet].map((c) => c.cards[0]));
      for (const c of s.cards.filter((x) => x.owner === 0 && x.zone === 'hand' && !usable.has(x.id))) {
        const why = whyNot(s, 0, c.id);
        expect(why, `${c.name} during ${s.decision!.kind}`).toBeTruthy();
        const brigades = why!.match(/no (?:free )?(.+) (?:character|warrior)/)?.[1].split(' or ');
        if (!brigades) continue;
        const zone = why!.includes('in battle') ? 'battle' : 'territory';
        const fits = s.cards.filter((x) => x.zone === zone && x.side === 0 && isCharacter(x) && defOf(x).brigades.some((b) => brigades.includes(b)));
        if (!why!.includes('free')) expect(fits.map((x) => x.name), `${why} ${c.name} ${s.decision!.kind} ${s.game.stage}`).toEqual([]);
      }
      // A card in battle, or one of the computer's, is only clicked to read it, unless it is out of an ability's reach.
      for (const c of s.cards.filter((x) => (x.zone === 'battle' || x.owner === 1) && !usable.has(x.id))) {
        const why = whyNot(s, 0, c.id);
        if (why) expect([why, isProtectedFromHeroes(s, c)]).toEqual([`${c.name} is protected from a Hero alone`, true]);
      }
    }
  });

  it('counts only Heroes as attackers, though Evil Characters can be put down then too', () => {
    const turns = asked.filter(({ question }) => question.ask === 'Attack with a Hero, or put cards down first.');
    let evil = 0;
    for (const { question, state } of turns) {
      const ids = attackers(state, question.choices);
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) expect(defOf(state.cards[id]).kind).toBe('hero');
      if (question.choices.some((c) => c.cards.length > 0 && defOf(state.cards[c.cards[0]]).kind === 'evilCharacter')) evil++;
    }
    expect(evil).toBeGreaterThan(0);
  });

  it('warns about a card that would hit a protected character, and only then', () => {
    let warned = 0;
    for (const { question, state } of asked.filter((a) => a.state.decision!.kind === 'initiative')) {
      for (const c of question.choices) {
        const wasted = c.cards.length > 0 && c.play().state.log.slice(state.log.length).some((l) => l.includes('is protected from'));
        if (wasted) expect(c.warn).toBeDefined();
        // A card that takes away one card may still find another, outside the battle.
        if (c.warn) expect(state.cards.some((x) => x.zone === 'battle' && isProtectedFromHeroes(state, x))).toBe(true);
        if (wasted) warned++;
      }
    }
    expect(warned).toBeGreaterThan(0);
  });

  it('says when a battle both sides would lose still costs or rescues a Lost Soul', () => {
    const seen = new Set<string>();
    for (const { question, state } of asked.filter((x) => x.state.decision!.kind === 'initiative')) {
      const { attackerBeaten, defenderBeaten } = standing(state);
      if (!attackerBeaten || !defenderBeaten) continue;
      const souls = state.cards.some((c) => c.zone === 'bondage' && c.owner !== state.active);
      const says = !souls ? 'Both sides would lose, and the computer' : `Both sides would lose, but ${state.active === 0 ? 'you still rescue' : 'the computer still rescues'} a Lost Soul`;
      expect(question.about!.startsWith(says)).toBe(true);
      seen.add(says);
    }
    expect([...seen].filter((x) => x.includes('Lost Soul'))).toHaveLength(2);
  });

  it('names the Enhancement it would take when none can be played', () => {
    let held = 0;
    for (const { question, state: s } of asked) {
      const said = question.ask.match(/^You have no (good|evil) (.+) Enhancement to play/);
      const none = s.decision!.kind === 'initiative' && !question.choices.some((c) => c.cards.length > 0 && defOf(s.cards[c.cards[0]]).kind === 'enhancement');
      expect(!!said, question.ask).toBe(none);
      if (!said) continue;
      const enhancements = s.cards.filter((c) => c.owner === 0 && c.zone === 'hand' && defOf(c).kind === 'enhancement').map(defOf);
      if (enhancements.length > 0) held++;
      for (const e of enhancements) expect((said[1] === 'good' ? e.goodUse : e.evilUse) && e.brigades.some((b) => said[2].split(' or ').includes(b))).toBe(false);
    }
    expect(held).toBeGreaterThan(0);
  });

  it('says so when an attack cannot cost a Lost Soul', () => {
    const blocks = asked.filter(({ state }) => state.decision!.kind === 'block');
    const free = blocks.filter(({ question }) => question.ask.startsWith('You have no Lost Soul to lose now'));
    expect(free.length).toBeGreaterThan(0);
    for (const b of blocks) expect(free.includes(b)).toBe(!b.state.cards.some((c) => c.zone === 'bondage' && c.owner === 0));
  });

  it('leaves only a few things to do with the cards picked', () => {
    for (const { question } of asked) {
      for (const c of question.choices) {
        for (let i = 1; i <= c.cards.length; i++) {
          const { ready } = stepAfter(question.choices, c.cards.slice(0, i));
          expect(ready.length, ready.map((r) => r.label).join(' / ')).toBeLessThanOrEqual(3);
        }
      }
    }
  });

  it('can reach every choice, and always says what to pick next', () => {
    for (const { question, state } of asked) {
      for (const c of question.choices) {
        for (let i = 0; i < c.cards.length; i++) {
          expect(stepAfter(question.choices, c.cards.slice(0, i)).cards).toContain(c.cards[i]);
          // A Dominant that can be played meanwhile is not what is asked.
          if (defOf(state.cards[c.cards[0]]).kind !== 'dominant') expect(askFor(state, question.choices, c.cards.slice(0, i))).toMatch(/^Choose .+\.$/);
        }
        expect(stepAfter(question.choices, c.cards).ready).toContain(c);
      }
    }
  }, 30000);

  it('gives up a card for one from the deck in two picks', () => {
    const swap = asked.find(({ question }) => question.choices.some((c) => c.label.startsWith('Exchange ') && c.cards.length === 2))!;
    const { choices } = swap.question;
    const first = stepAfter(choices, []).cards;
    expect(first.every((id) => swap.state.cards[id].zone === 'hand')).toBe(true);
    expect(stepAfter(choices, [first[0]]).cards.every((id) => swap.state.cards[id].zone === 'deck')).toBe(true);
  });

  it('words a card menu without repeating the card', () => {
    const words = new Set<string>();
    for (const { question, state } of asked) {
      for (const c of question.choices) {
        if (c.cards.length === 0) continue;
        words.add(menuLabel(state, c.label, c.cards.at(-1)!).replace(/^Exchange .+ for/, 'Exchange … for').replace(/(underdeck) .+/, '$1 …'));
        if (c.cards.length > 1) words.add(menuLabel(state, furtherLabel(state, question.choices, c.cards.slice(0, 1)), c.cards[0]));
      }
    }
    expect([...words].sort()).toMatchInlineSnapshot(`
      [
        "Activate",
        "Add to battle",
        "Attack",
        "Band into battle",
        "Block",
        "Bounce",
        "Discard",
        "Discard Egyptian Spear to discard this",
        "Discard Goliath's Spear to discard this",
        "Discard to add…",
        "Equip Egyptian Chariots to this",
        "Equip Egyptian Spear to this",
        "Equip Goliath's Spear to this",
        "Equip Philistine Chariots to this",
        "Equip to…",
        "Exchange for this",
        "Exchange it for…",
        "Exchange … for this",
        "Give up",
        "Negate",
        "Negate and discard",
        "Play",
        "Play from the computer’s deck",
        "Play from your deck",
        "Play in territory",
        "Play to negate Burning Incense",
        "Play to negate Consecration of Priests",
        "Play to negate Counsel for the King",
        "Play to negate Covenant with David",
        "Play to negate Covenant with Moses",
        "Play to negate David's Music",
        "Play to negate David's Victory",
        "Play to negate Egyptian Spear",
        "Play to negate Goliath's Spear",
        "Play to negate Moses kills Egyptian",
        "Play to negate Quaking with Fear",
        "Play to negate Slain by Levites",
        "Play to negate Swept into the Sea",
        "Play to negate Taunting the Lord",
        "Play to negate Thrown into the Nile",
        "Put face down in the Artifact pile",
        "Put in territory",
        "Reactivate",
        "Take",
        "Take from Reserve",
        "Take from deck",
        "Topdeck from Reserve",
        "Topdeck from deck",
        "Topdeck from hand",
        "Underdeck",
        "Underdeck Goliath's Curse to underdeck …",
        "Underdeck Pharaoh's Curse to underdeck …",
        "Underdeck from Reserve",
        "Underdeck from hand",
        "Underdeck from hand instead",
        "Underdeck from the discard pile",
        "Underdeck to draw 1",
        "Use this ability first",
        "Withdraw",
      ]
    `);
  });
});

it('says what letting a lost battle end costs, and it comes true', () => {
  const said = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    let table = settle(createGame({ seed }), 0);
    while (table.state.decision) {
      const { state: s } = table;
      const q = questionFor(table, 0);
      if (s.decision!.kind === 'initiative' && q && !q.waiting && q.about!.startsWith('You’re losing')) {
        const after = q.choices.at(-1)!.play().state;
        const lost = s.cards.filter((c) => c.owner === 0 && c.zone === 'battle' && isCharacter(c) && after.cards[c.id].zone === 'discard');
        if (lost.length === 1) expect(q.ask).toContain(`lose ${lost[0].name}`);
        said.add(q.ask.replace(/no (good|evil) .+ Enhancement/, 'no Enhancement').replace(/lose (?!your|a Lost Soul).*?( and a Lost Soul)?\.$/, 'lose X$1.'));
      }
      table = advanceTable(table, quickMove(s, () => 0.5, 0), 0);
    }
  }
  expect([...said].sort()).toMatchInlineSnapshot(`
    [
      "Play an Enhancement, or lose X and a Lost Soul.",
      "Play an Enhancement, or lose X.",
      "Play an Enhancement, or lose your 2 characters and a Lost Soul.",
      "You have no Enhancement to play, so you lose X and a Lost Soul.",
      "You have no Enhancement to play, so you lose X.",
      "You have no Enhancement to play, so you lose your 2 characters and a Lost Soul.",
      "You have no Enhancement to play, so you lose your 2 characters.",
    ]
  `);
}, 30000);
