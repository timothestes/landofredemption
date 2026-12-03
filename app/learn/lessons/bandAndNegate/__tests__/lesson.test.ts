import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { getLessonSetup } from '@/app/play/lesson/lessonHost';
import { planSpeech } from '../../../components/baboonyTimMotion';
import { scriptAt } from '../../../runner/lessonRunner';
import { readingTimeMs } from '../../../runner/opponentPacing';
import { LINE_ICONS, type Bubble, type CardRef, type LessonTarget, type Step } from '../../types';
import generated from '../../beginnings.generated.json';
import { ALL_LESSON_CARDS, toDeckData } from '../../cards';
import { LESSONS } from '../../registry';
import { bandAndNegateLesson as lesson } from '../lesson';

const decks = lesson.seats.map((s) => s.deck);
// This lesson's own cards: the ones in its two decks, once each. What holds
// for every teaching card is in lessons/__tests__/cards.test.ts.
const cards = [...new Set(decks.flat())];

function bubblesOf(step: Step): Bubble[] {
  if (step.kind === 'say') return step.bubbles;
  return step.kind !== 'branch' && step.kind !== 'rewind' && step.bubble ? [step.bubble] : [];
}

/** Every line the learner can be shown. */
function linesOf(step: Step): string[] {
  const lines = bubblesOf(step).map((b) => b.text);
  if (step.kind === 'do') lines.push(...step.notThatOne, ...(step.notThisCard ?? []).map((n) => n.line));
  if (step.kind === 'complete') lines.push(...step.learned, ...(step.note ? [step.note] : []));
  return lines;
}

function refsOf(step: Step): CardRef[] {
  const refs: CardRef[] = [];
  const target = (t: LessonTarget | undefined) => {
    if (t && t.kind === 'card') refs.push(t.card);
    if (t && t.kind === 'cards') refs.push(...t.cards);
  };
  bubblesOf(step).forEach((b) => {
    target(b.pointAt);
    if (b.preview) refs.push(b.preview);
  });
  refs.push(...(step.leavesBattleByAbility ?? []));
  if (step.kind === 'do') {
    for (const m of step.allow.moves ?? []) refs.push(m.card);
    for (const n of step.notThisCard ?? []) refs.push(n.card);
    for (const e of step.expect.flatMap((x) => (x.type === 'anyOf' ? x.of : [x]))) {
      if (e.type === 'cardInZone' || e.type === 'cardInBattle') refs.push(e.card);
    }
  }
  if (step.kind === 'opponent') {
    for (const a of step.actions) {
      if (a.type === 'playToTerritory' || a.type === 'discard' || a.type === 'moveCard' || a.type === 'setNote' || a.type === 'arrange') refs.push(a.card);
      if (a.type === 'equip') refs.push(a.weapon, a.on);
      if (a.type === 'attack') refs.push(a.hero);
      if (a.type === 'block') refs.push(a.character);
      if (a.type === 'playEnhancement') refs.push(a.card, a.on);
      if (a.type === 'chooseSoul') refs.push(a.soul);
    }
  }
  return refs;
}

describe('band-and-negate lesson: its cards', () => {
  it('are 48 teaching cards, each with its own name', () => {
    expect(cards).toHaveLength(48);
    for (const c of cards) expect(ALL_LESSON_CARDS, c.name).toContain(c);
    expect(new Set(cards.map((c) => c.name)).size).toBe(cards.length);
  });

  // The card data is generated, so an edit in the Forge can change a number
  // under a line Tim says. These are the numbers and colours his lines quote
  // or add up.
  it('still have the numbers and brigades Tim reads out', () => {
    const numbers = (name: string) => {
      const c = cards.find((x) => x.name === name)!;
      return `${c.strength}/${c.toughness}`;
    };
    expect(numbers('Samson')).toBe('10/10');
    expect(numbers('Deborah the Judge')).toBe('4/4');
    expect(numbers('Goliath')).toBe('12/12');
    expect(numbers('Abishai')).toBe('8/8');
    expect(numbers('Egyptian Archer')).toBe('3/5');
    expect(numbers('Egyptian Charioteers')).toBe('6/8');
    expect(numbers('The Twelve-Fingered Giant')).toBe('6/12');
    expect(numbers('Strength')).toBe('4/4');
    expect(numbers('Asahel')).toBe('4/5');
    expect(numbers("Pharaoh's Horsemen")).toBe('7/6');
    expect(numbers('Philistine Archer')).toBe('3/5');
    expect(numbers('Philistine Charioteers')).toBe('6/8');
    expect(numbers("Ehud's Dagger")).toBe('2/0');
    expect(numbers('Philistine Governors')).toBe('2/4');
    expect(numbers('Sword')).toBe('3/4');
    expect(numbers('The Sword of Gideon')).toBe('2/2');
    const brigade = (name: string) => cards.find((x) => x.name === name)!.brigade;
    expect(brigade('Samson')).toMatch(/gold/i);
    for (const name of ['Deborah the Judge', 'Strength', "Ehud's Dagger", 'The Sword of Gideon']) {
      expect(brigade(name), name).toBe(brigade('Samson'));
    }
    expect(brigade('Egyptian Archer')).toBe(brigade('Egyptian Charioteers'));
    expect(brigade('Philistine Archer')).toBe(brigade('Philistine Charioteers'));
    expect(brigade('Philistine Governors')).toMatch(/black/i);
    // Sword is played on the Governors: one of its two brigades is theirs.
    expect(brigade('Sword').split('/')).toContain(brigade('Philistine Governors'));
  });

  // The same goes for the special abilities he reads out or leans on.
  it('still have the special abilities Tim reads out', () => {
    const ability = (name: string) => cards.find((x) => x.name === name)!.ability;
    const identifier = (name: string) => cards.find((x) => x.name === name)!.identifier;
    expect(ability('Deborah the Judge')).toBe('May band to a Judge.');
    expect(identifier('Samson')).toMatch(/Judge/);
    expect(ability('Egyptian Archer')).toBe('May band to an Egyptian.');
    expect(identifier('Egyptian Charioteers')).toMatch(/Egyptian/);
    expect(ability('Egyptian Charioteers')).toBe('While an Evil Weapon is in battle, protect this character from harm.');
    expect(ability('The Twelve-Fingered Giant')).toBe('Negate band abilities.');
    expect(ability("Pharaoh's Horsemen")).toBe('Draw 2 cards.');
    expect(ability('Philistine Archer')).toBe('May band to a Philistine.');
    expect(identifier('Philistine Charioteers')).toMatch(/Philistine/);
    expect(ability('Philistine Charioteers')).toBe('While an evil weapon is in battle, protect this character from harm.');
    expect(ability("Ehud's Dagger")).toBe('Discard an evil character.');
    expect(ability('Sword')).toBe('Discard a card.');
    expect(ability('The Sword of Gideon')).toBe('Negate an Evil Enhancement.');
    expect(ability('Son of God')).toBe('Rescue a Lost Soul.');
    // The opponent's Dominant, read out on turn 4.
    expect(ability('Angel of the Lord')).toBe('Discard an Evil Character.');
    expect(cards.find((x) => x.name === 'Angel of the Lord')!.type).toBe('Dominant');
    expect(cards.find((x) => x.name === 'Son of God')!.type).toBe('Dominant');
    // The cards whose battles he explains by numbers alone.
    for (const name of ['Samson', 'Goliath', 'Abishai', 'Asahel', 'Strength', 'Philistine Governors', 'Gideon']) {
      expect(ability(name), name).toBe('');
    }
  });

  // What he says about weapons rests on the class printed on the cards (the
  // small shield under the corner box). A lesson card does not carry its
  // class, so this reads the generated file the cards are made from.
  it('still have the classes his lines about weapons rest on', () => {
    const classOf = (name: string) => generated.find((row) => row.name === name)!.class;
    // Samson keeps the Dagger: a warrior, and a weapon.
    expect(classOf('Samson')).toBe('Warrior');
    expect(classOf("Ehud's Dagger")).toBe('Weapon');
    // "The Sword of Gideon was discarded": a second weapon.
    expect(classOf('The Sword of Gideon')).toBe('Weapon');
    // "They play Sword, an evil weapon."
    expect(classOf('Sword')).toBe('Weapon');
    expect(cards.find((x) => x.name === 'Sword')!.type).toBe('EE');
    // The Governors could not keep it: they are not warriors.
    expect(classOf('Philistine Governors')).toBe('');
    // The Dagger's words name no place, so its target may be anywhere in play.
    expect(cards.find((x) => x.name === "Ehud's Dagger")!.ability).not.toMatch(/battle|territory|hand|deck/i);
  });

  it('have no right-click abilities registered under their names', () => {
    for (const c of cards) expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
  });

  // Cards whose wording would confuse this lesson (lesson 2 handoff).
  it('leave out the cards kept for later lessons', () => {
    for (const name of ['Barak', 'Shamgar', 'Tola', 'Samuel', "Goliath's Armor", 'Sling']) {
      expect(cards.map((c) => c.name), name).not.toContain(name);
    }
  });
});

describe('band-and-negate lesson: the decks', () => {
  it('name each card once per seat', () => {
    for (const deck of decks) expect(new Set(deck.map((c) => c.name)).size).toBe(deck.length);
  });

  it('hold the Lost Souls the game needs', () => {
    expect(decks[0].filter((c) => c.type === 'Lost Soul')).toHaveLength(3);
    expect(decks[1].filter((c) => c.type === 'Lost Soul')).toHaveLength(5);
  });

  it('deal a full hand of eight to both seats', () => {
    expect(lesson.seats.map((s) => s.handSize)).toEqual([8, 8]);
  });

  it('give neither side an enhancement of the other alignment', () => {
    expect(decks[0].filter((c) => c.type === 'EE')).toEqual([]);
    expect(decks[1].filter((c) => c.type === 'GE')).toEqual([]);
  });

  it('turn into the deck JSON the game server deals from, in dealt order', () => {
    lesson.seats.forEach((seat) => {
      const rows = JSON.parse(toDeckData(seat.deck));
      expect(rows.map((r: { cardName: string }) => r.cardName)).toEqual(seat.deck.map((c) => c.name));
      for (const row of rows) {
        expect(row.isReserve).toBe(false);
        expect(row.cardSet).toBe('Lesson');
      }
    });
  });

  it('is registered second, and fits the caps create_lesson_game puts on a visitor\'s game', () => {
    expect(LESSONS.map((e) => e.lesson.id).slice(0, 2)).toEqual(['first-battle', 'band-and-negate']);
    expect(lesson.learnerSeat).toBe(0);
    const setup = getLessonSetup(lesson.id)!;
    expect(setup.lessonId).toBe('band-and-negate');
    expect(setup.lessonId.length).toBeLessThanOrEqual(40);
    for (const data of [setup.deckDataLearner, setup.deckDataOpponent]) {
      expect(JSON.parse(data).length).toBeLessThanOrEqual(40);
      expect(new TextEncoder().encode(data).length).toBeLessThanOrEqual(40 * 1024);
    }
    expect(setup.handSizeLearner).toBeLessThanOrEqual(16);
    expect(setup.handSizeOpponent).toBeLessThanOrEqual(16);
    expect(setup.firstSeat).toBe(lesson.learnerSeat);
  });

  it('never run out: every draw the script makes is a full one, with cards to spare', () => {
    const end = scriptAt(lesson, lesson.steps.length);
    expect(end.decks[0].length).toBeGreaterThan(0);
    expect(end.decks[1].length).toBeGreaterThan(0);
  });
});

describe('band-and-negate lesson: the steps', () => {
  it('have unique ids and end on the completion screen', () => {
    const ids = lesson.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(lesson.steps.filter((s) => s.kind === 'complete')).toHaveLength(1);
    expect(lesson.steps[lesson.steps.length - 1].kind).toBe('complete');
  });

  it('refer only to cards in that seat\'s deck', () => {
    for (const step of lesson.steps) {
      for (const ref of refsOf(step)) {
        expect(decks[ref.seat].some((c) => c.name === ref.name), `${step.id}: ${ref.name} (seat ${ref.seat})`).toBe(true);
      }
    }
  });

  // Heavily scripted: one card or one control, but for the one step where the
  // learner chooses which of two blockers the Dagger discards.
  it('allow exactly one thing in every do step but the one that is a choice, and expect something', () => {
    for (const step of lesson.steps) {
      if (step.kind !== 'do') continue;
      const movable = new Set((step.allow.moves ?? []).map((m) => `${m.card.seat}:${m.card.name}`));
      expect(movable.size + (step.allow.controls ?? []).length, step.id).toBe(step.id === 'discard-target' ? 2 : 1);
      expect(step.expect.length, step.id).toBeGreaterThan(0);
    }
  });

  // The site owner (2026-11-28): "give the player the option of which evil
  // character to discard. if they try to do the giant in the territory, remind
  // them that they should try to focus on winning the battle."
  it('let the learner choose which blocker the Dagger discards, with a line of its own for the Giant', () => {
    const step = lesson.steps.find((s) => s.id === 'discard-target')!;
    if (step.kind !== 'do') throw new Error('discard-target is a do step');
    expect(step.expect).toEqual([
      {
        type: 'anyOf',
        of: ['Philistine Charioteers', 'Philistine Archer'].map((name) => ({ type: 'cardInZone', card: { seat: 1, name }, zone: 'discard', seat: 1 })),
      },
    ]);
    // Either one may leave the battle because the Dagger says so.
    expect(step.leavesBattleByAbility!.map((r) => r.name)).toEqual(['Philistine Charioteers', 'Philistine Archer']);
    // The Giant is not offered: he is refused, with a reminder in place of the ordinary lines.
    expect(step.allow.moves!.map((m) => m.card.name)).not.toContain('The Twelve-Fingered Giant');
    expect(step.notThisCard).toEqual([
      { card: { seat: 1, name: 'The Twelve-Fingered Giant' }, line: expect.stringMatching(/^Leave the Giant for later and focus on winning this battle\./) },
    ]);
    // Like every "not that one" line, it says the whole instruction again.
    expect(step.notThisCard![0].line).toMatch(/Discard Philistine Archer or Philistine Charioteers\.$/);
    // Samson, 12 / 10 with the Dagger, wins whichever is left: his 12 beats
    // its toughness and its strength cannot beat his 10.
    for (const name of ['Philistine Archer', 'Philistine Charioteers']) {
      const left = cards.find((c) => c.name === name)!;
      expect(12 >= Number(left.toughness) && Number(left.strength) < 10, name).toBe(true);
    }
    // No line after it names the one that was chosen, or the one that was left.
    const ids = lesson.steps.map((s) => s.id);
    for (const later of lesson.steps.slice(ids.indexOf('discard-target') + 1, ids.indexOf('hand-limit'))) {
      for (const line of linesOf(later)) expect(line, later.id).not.toMatch(/Archer|Charioteers/);
    }
    // Whichever is left is discarded when the battle is won.
    const soul = lesson.steps.find((s) => s.id === 'soul-2')!;
    if (soul.kind !== 'opponent') throw new Error('soul-2 is an opponent step');
    expect(soul.actions).toEqual([
      { type: 'discard', card: { seat: 1, name: 'Philistine Charioteers' } },
      { type: 'discard', card: { seat: 1, name: 'Philistine Archer' } },
      { type: 'chooseSoul', soul: { seat: 1, name: 'Lost Soul "Lost Boy" [Ezekiel 34:12]' } },
    ]);
  });

  // The two steps with two destinations: either discard pile, for one card.
  // The first time the Dagger's target is in the battle; the second time
  // nobody has blocked yet, and it is in the opponent's territory.
  it('let each of the Dagger\'s targets be put on either discard pile, and nowhere else', () => {
    const targets: Array<[string, string[], string]> = [
      ['discard-target', ['Philistine Charioteers', 'Philistine Archer'], 'battle'],
      ['discard-again', ['The Twelve-Fingered Giant'], 'territory'],
    ];
    for (const [id, names, from] of targets) {
      const step = lesson.steps.find((s) => s.id === id)!;
      if (step.kind !== 'do') throw new Error(`${id} is a do step`);
      expect(step.allow.moves!.map((m) => [m.card.name, m.from, m.to]), id).toEqual(names.flatMap((name) => [
        [name, { zone: from, seat: 1 }, { zone: 'discard', seat: 1 }],
        [name, { zone: from, seat: 1 }, { zone: 'discard', seat: 0 }],
      ]));
    }
    const again = lesson.steps.find((s) => s.id === 'discard-again')!;
    if (again.kind !== 'do') throw new Error('discard-again is a do step');
    expect(again.expect).toEqual([{ type: 'cardInZone', card: { seat: 1, name: 'The Twelve-Fingered Giant' }, zone: 'discard', seat: 1 }]);
    for (const other of lesson.steps) {
      if (other.kind !== 'do' || targets.some(([id]) => id === other.id)) continue;
      expect((other.allow.moves ?? []).length, other.id).toBeLessThanOrEqual(1);
    }
  });

  it('give every do step two or three "not that one" lines', () => {
    for (const step of lesson.steps) {
      if (step.kind !== 'do') continue;
      expect(step.notThatOne.length, step.id).toBeGreaterThanOrEqual(2);
      expect(step.notThatOne.length, step.id).toBeLessThanOrEqual(3);
    }
  });

  it('end a turn at most once per step, and only on the right seat\'s turn', () => {
    lesson.steps.forEach((step, i) => {
      const script = scriptAt(lesson, i);
      if (step.kind === 'opponent') {
        expect(step.actions.filter((a) => a.type === 'endTurn').length, step.id).toBeLessThanOrEqual(1);
        if (step.actions.some((a) => a.type === 'endTurn' || a.type === 'attack' || a.type === 'playToTerritory')) {
          expect(script.turnSeat, step.id).not.toBe(lesson.learnerSeat);
        }
      }
      if (step.kind === 'do' && (step.allow.controls ?? []).includes('end-turn')) {
        expect(script.turnSeat, step.id).toBe(lesson.learnerSeat);
      }
    });
  });

  // A step that acts out an ability or a rule only stamps, moves, attaches or
  // tidies cards: the opponent decides nothing in it, so the "thinking" sign
  // has nothing to say.
  it('mark as an ability\'s effect exactly the steps that only stamp, move or attach cards', () => {
    const effects = lesson.steps.filter((s) => s.kind === 'opponent' && s.abilityEffect).map((s) => s.id);
    expect(effects).toEqual(['band-undone', 'after-stalemate', 'wield-weapon', 'negated']);
    for (const step of lesson.steps) {
      if (step.kind !== 'opponent') continue;
      const onlyEffects =
        step.actions.some((a) => a.type === 'setNote' || a.type === 'moveCard' || a.type === 'equip') &&
        step.actions.every((a) => a.type === 'setNote' || a.type === 'moveCard' || a.type === 'equip' || a.type === 'arrange');
      expect(!!step.abilityEffect, step.id).toBe(onlyEffects);
    }
  });

  // The Dagger is put on Samson as soon as it is played (the site owner,
  // 2026-11-28: left where it was dropped it "looks really weird"), which is
  // also well before the battle closes: a weapon attached then goes home with
  // its warrior, and one attached later would already be in the discard pile.
  it('put the weapon on its warrior once, as soon as it is played', () => {
    const equips = lesson.steps.flatMap((s) =>
      s.kind === 'opponent' ? s.actions.flatMap((a) => (a.type === 'equip' ? [[s.id, a.weapon.name, a.on.name]] : [])) : [],
    );
    expect(equips).toEqual([['wield-weapon', "Ehud's Dagger", 'Samson']]);
    const ids = lesson.steps.map((s) => s.id);
    expect(ids.slice(ids.indexOf('play-weapon'), ids.indexOf('choose-target') + 1)).toEqual(['play-weapon', 'wield-weapon', 'choose-target']);
    expect(ids.indexOf('wield-weapon')).toBeLessThan(ids.indexOf('win-2'));
  });

  // The site owner's review of the first lesson (2026-11-27): a turn change
  // is three beats. The opponent ends its turn in a step of its own, then "your
  // turn", with the three cards just drawn ringed.
  it('change turns in three beats: the opponent ends, then the cards the learner drew are ringed', () => {
    const ends = lesson.steps.flatMap((s, i) => (s.kind === 'opponent' && s.actions.some((a) => a.type === 'endTurn') ? [i] : []));
    expect(ends.map((i) => lesson.steps[i].id)).toEqual(['opp-ends-2', 'opp-ends-4', 'opp-ends-6']);
    for (const i of ends) {
      const end = lesson.steps[i];
      if (end.kind !== 'opponent') throw new Error('an opponent step');
      expect(end.actions, end.id).toEqual([{ type: 'endTurn' }]);
      expect(end.bubble?.text, end.id).toMatch(/end their turn/);
      // The line waits for Next, and Next is what ends their turn.
      expect(end.waitForNext, end.id).toBe('before');

      const next = lesson.steps[i + 1];
      if (next.kind !== 'say') throw new Error(`${next.id} is Tim speaking`);
      const first = next.bubbles[0];
      expect(first.text, next.id).toMatch(/^Your turn/);
      // Exactly the three cards the deck gives: the script's own count of the deck before and after.
      const drawn = scriptAt(lesson, i).decks[0].filter((c) => c.type !== 'Lost Soul').slice(0, 3).map((c) => c.name);
      expect(scriptAt(lesson, i + 1).decks[0].map((c) => c.name)).not.toEqual(expect.arrayContaining(drawn));
      expect(first.pointAt, next.id).toEqual({ kind: 'cards', cards: drawn.map((name) => ({ seat: 0, name })) });
    }
  });

  it('ask for the Horsemen\'s draw at the Draw button', () => {
    const step = lesson.steps.find((s) => s.id === 'use-ability')!;
    if (step.kind !== 'do') throw new Error('use-ability is a do step');
    expect(step.bubble.pointAt).toEqual({ kind: 'control', control: 'draw' });
    expect(step.allow).toEqual({ controls: ['draw'] });
    expect(step.draws).toBe(2);
    // The ring is on the Draw button, so no line sends the learner to the deck.
    for (const line of [step.bubble.text, ...step.notThatOne]) {
      expect(line).toMatch(/Choose Draw/);
      expect(line).not.toMatch(/deck/i);
    }
  });

  // The site owner's review (2026-11-27): the lesson stops when the opponent
  // has put characters in its territory, as it does before they end a turn.
  it('wait for Next after the opponent puts a card in its territory, and nowhere else but a turn\'s end', () => {
    const waits = lesson.steps.flatMap((s) => (s.kind === 'opponent' && s.waitForNext ? [[s.id, s.waitForNext]] : []));
    expect(waits).toEqual([
      ['opp-prepares', 'after'], ['opp-ends-2', 'before'], ['opp-plays-dominant', 'after'], ['opp-ends-4', 'before'],
      ['opp-waits', 'after'], ['opp-ends-6', 'before'],
    ]);
    for (const step of lesson.steps) {
      if (step.kind !== 'opponent') continue;
      const places = step.actions.some((a) => a.type === 'playToTerritory');
      expect(step.waitForNext === 'after', step.id).toBe(places);
      if (step.waitForNext === 'before') expect(step.bubble, step.id).toBeDefined();
    }
  });

  // Also from that review: the opponent's Evil Characters have a row of their
  // own, apart from its Heroes.
  it('set the opponent\'s Heroes and Evil Characters down in two rows', () => {
    const placed = lesson.steps.flatMap((s) =>
      s.kind === 'opponent'
        ? s.actions.flatMap((a) =>
            (a.type === 'playToTerritory' || a.type === 'arrange') && a.card.seat === 1 && a.at ? [{ name: a.card.name, ...a.at }] : [],
          )
        : [],
    );
    const typeOf = (name: string) => decks[1].find((c) => c.name === name)!.type;
    // Its Dominant is in play only for a moment, beside the Heroes and clear of every character.
    const dominant = placed.splice(placed.findIndex((p) => typeOf(p.name) === 'Dominant'), 1)[0];
    expect(dominant.name).toBe('Angel of the Lord');
    for (const p of placed) expect(Math.abs(p.x - dominant.x), p.name).toBeGreaterThan(0.0799);
    expect(placed.map((p) => [p.name, typeOf(p.name)])).toEqual([
      ['Joab', 'Hero'], ['Hushai', 'Hero'], ['The Twelve-Fingered Giant', 'Evil Character'], ['Philistine Governors', 'Evil Character'],
    ]);
    const rows = { Hero: new Set<number>(), 'Evil Character': new Set<number>() };
    for (const p of placed) rows[typeOf(p.name) as 'Hero' | 'Evil Character'].add(p.y);
    expect(rows.Hero.size).toBe(1);
    expect(rows['Evil Character'].size).toBe(1);
    expect([...rows.Hero][0]).not.toBe([...rows['Evil Character']][0]);
    // No two of them within a card's width across the territory, whichever
    // row they are in: a phone's territory is one card tall.
    for (const a of placed) {
      for (const b of placed) {
        // (0.42 - 0.34 comes to a hair under 0.08.)
        if (a !== b) expect(Math.abs(a.x - b.x), `${a.name} and ${b.name}`).toBeGreaterThan(0.0799);
      }
    }
  });

  // The script keeps both territories in rows, so no card comes home on top of another.
  it('slide every character that came home from the hand to a place of its own', () => {
    const arranged = lesson.steps.flatMap((s) =>
      s.kind === 'opponent' ? s.actions.flatMap((a) => (a.type === 'arrange' ? [[`${a.card.seat}:${a.card.name}`, a.at.x, a.at.y] as const] : [])) : [],
    );
    expect(arranged.map(([card]) => card)).toEqual([
      '0:Deborah the Judge', '0:Samson', '0:Egyptian Archer', '0:Egyptian Charioteers',
      '1:The Twelve-Fingered Giant', '0:Gideon',
    ]);
    // No two cards of one seat are sent within a card's width of each other
    // across the territory, whichever row they are in: a phone's territory is
    // one card tall, so there the rows lie in one line.
    for (const [card, x] of arranged) {
      for (const [other, ox] of arranged) {
        if (card === other || card[0] !== other[0]) continue;
        expect(Math.abs(x - ox), `${card} and ${other}`).toBeGreaterThanOrEqual(0.08);
      }
    }
  });

  // The end screen: one line of what was covered. What comes next is the end
  // screen's own: "Coming soon" while lesson 3 is not written, then "Next lesson".
  it('end on a short list of what was covered, with no note of its own about the next lesson', () => {
    const done = lesson.steps[lesson.steps.length - 1];
    if (done.kind !== 'complete') throw new Error('the last step is the end screen');
    expect(done.learned.length).toBeGreaterThanOrEqual(3);
    expect(done.learned.length).toBeLessThanOrEqual(5);
    // "You learned: " and the dots between: one line of the end screen at either size.
    expect(`You learned: ${done.learned.join(' · ')}`.length).toBeLessThanOrEqual(80);
    expect(done.note).toBeUndefined();
  });

  it('stamp "Negated" twice and take it off the card that stays in play', () => {
    const notes = lesson.steps.flatMap((s) =>
      s.kind === 'opponent' ? s.actions.flatMap((a) => (a.type === 'setNote' ? [[s.id, a.card.name, a.text]] : [])) : [],
    );
    expect(notes).toEqual([
      ['band-undone', 'Deborah the Judge', 'Negated'],
      ['after-stalemate', 'Deborah the Judge', ''],
      ['negated', 'Sword', 'Negated'],
    ]);
    for (const [, , text] of notes) expect(text.length).toBeLessThanOrEqual(40);
  });

  // The banner over the battle: the table's own line everywhere but the four
  // places something other than the numbers decides who may play.
  it('give their own banner line to the ten steps that need one, short enough for a phone', () => {
    const banners = lesson.steps.filter((s) => s.banner !== undefined).map((s) => [s.id, s.banner]);
    expect(banners).toEqual([
      ['opp-passes', 'Initiative: You (they passed)'],
      ['end-stalemate', 'Initiative: You (they passed)'],
      ['wield-weapon', "Ehud's Dagger: you choose"],
      ['choose-target', "Ehud's Dagger: you choose"],
      ['discard-target', "Ehud's Dagger: you choose"],
      ['weapon-again', "Ehud's Dagger: you choose"],
      ['discard-again', "Ehud's Dagger: you choose"],
      ['opp-plays-sword', 'Special Initiative: You'],
      ['one-chance', 'Special Initiative: You'],
      ['play-negate', 'Special Initiative: You'],
    ]);
    for (const [id, banner] of banners) expect(banner!.length, id).toBeLessThanOrEqual(30);
  });

  it('name the characters an ability takes out of a battle', () => {
    expect(lesson.steps.filter((s) => s.leavesBattleByAbility).map((s) => [s.id, s.leavesBattleByAbility!.map((r) => r.name)])).toEqual([
      ['band-undone', ['Samson']],
      ['dominant-discards', ["Pharaoh's Horsemen"]],
      // One of the two, as the learner chooses.
      ['discard-target', ['Philistine Charioteers', 'Philistine Archer']],
    ]);
  });
});

describe('band-and-negate lesson: Tim\'s lines', () => {
  const steps = [...lesson.steps, { id: 'stopped', kind: 'say', bubbles: [lesson.stopped] } as Step];

  // Lines the site owner wrote himself (2026-11-28), kept word for word. As
  // in the first lesson, such a line may run a little over the cap.
  const OWNERS_LINES = [
    "Let's run the banding chain out again since it worked so well last time. Put Deborah the Judge into battle, from your territory this time.",
    // 2026-11-28, after he played the merged build.
    `Last time Samson needed two good enhancements ${LINE_ICONS.goodEnhancement.char} to beat Goliath. With a friend he needs none. That's the power of banding.`,
    'Your opponent puts Philistine Governors in their territory and makes no rescue attempt for the turn. Their hand must be really weak!',
    "The Twelve-Fingered Giant gave us problems. Let's get rid of him once and for all. Use the discard ability of Ehud's Dagger to discard him.",
  ];

  it('are one or two short sentences', () => {
    const all = steps.flatMap(linesOf);
    for (const line of OWNERS_LINES) expect(all).toContain(line);
    for (const step of steps) {
      for (const line of linesOf(step)) {
        const sentences = line.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim() !== '');
        if (!OWNERS_LINES.includes(line)) expect(sentences.length, `${step.id}: ${line}`).toBeLessThanOrEqual(2);
        expect(line.length, `${step.id}: ${line}`).toBeLessThanOrEqual(OWNERS_LINES.includes(line) ? 140 : 125);
      }
    }
  });

  it('name the outcome, not the gesture', () => {
    for (const step of steps) {
      for (const line of linesOf(step)) {
        // "dragon" (the Evil Character icon) is not a gesture.
        expect(line, step.id).not.toMatch(/\b(drag(?!on)|drop|click|tap|press|swipe|hover)/i);
      }
    }
  });

  it('write his name as one word', () => {
    const all = steps.flatMap(linesOf);
    expect(all.some((line) => line.includes('BaboonyTim'))).toBe(true);
    for (const line of all) {
      expect(line.replace(/BaboonyTim/g, ''), line).not.toMatch(/baboony/i);
      expect(line, line).not.toMatch(/\bTim\b/);
    }
  });

  // The site owner's rule (2026-11-27): a line that refers to a card shows
  // that card in the preview beside the table.
  it('show a card in the preview whenever they name one', () => {
    const names = [...new Set(decks.flat().filter((c) => c.type !== 'Lost Soul').map((c) => c.name))];
    // The short names his lines use for some cards.
    const shortNames = ['Deborah', 'Charioteers', 'Archer', 'Horsemen', 'Governors', 'Giant', 'Dagger'];
    let naming = 0;
    for (const step of steps) {
      if (step.kind === 'complete') continue;
      const lines = step.kind === 'do'
        ? [step.bubble, ...[...step.notThatOne, ...(step.notThisCard ?? []).map((n) => n.line)].map((text) => ({ ...step.bubble, text }))]
        : bubblesOf(step);
      for (const b of lines) {
        if (![...names, ...shortNames].some((n) => b.text.includes(n))) continue;
        naming++;
        const shown = b.preview ?? (b.pointAt?.kind === 'card' ? b.pointAt.card : undefined);
        expect(shown, `${step.id}: ${b.text}`).toBeDefined();
      }
    }
    // Most of his lines name a card: the check above is not passing on nothing.
    expect(naming).toBeGreaterThan(80);
  });

  // Initiative was named in the first lesson. Here it is used, in every battle
  // where a player may play, and never introduced again.
  it('use the word initiative for who may play, without teaching it as new', () => {
    const said = lesson.steps.filter((s) => linesOf(s).some((line) => /initiative/i.test(line))).map((s) => s.id);
    expect(said).toEqual([
      'win-1', 'opp-loses-1', 'play-strength', 'stalemate', 'opp-passes',
      'their-band', 'win-2', 'opp-blocks-last', 'one-chance', 'win-3',
    ]);
    // The one new name is the site owner's (2026-11-28): Special Initiative.
    for (const step of lesson.steps) {
      for (const line of linesOf(step)) {
        expect(line, step.id).not.toMatch(/may play next|called initiative/);
        if (step.id !== 'one-chance') expect(line, step.id).not.toMatch(/is called/);
      }
    }
  });

  // The site owner's review (2026-11-27): a line about whose initiative it is
  // points at the banner over the battle, which says so; a line about the
  // numbers points at the totals. A step that asks for a card or a button
  // rings that instead.
  it('point at the banner over the battle when the line is about who has the initiative', () => {
    const atBanner = lesson.steps.flatMap((s) =>
      bubblesOf(s).flatMap((b) => (b.pointAt?.kind === 'battleBanner' ? [[s.id, b.text] as const] : [])),
    );
    expect(atBanner.map(([id]) => id)).toEqual(['stalemate', 'opp-passes', 'their-band', 'opp-blocks-last', 'one-chance', 'one-chance']);
    for (const [id, text] of atBanner) expect(text, id).toMatch(/initiative|one chance/i);
    // No line about the initiative is left pointing at the totals.
    for (const step of lesson.steps) {
      for (const b of bubblesOf(step)) {
        if (b.pointAt?.kind === 'battleTotals') expect(b.text, step.id).not.toMatch(/initiative/i);
      }
    }
  });

  // The site owner's review (2026-11-27): a strength "beats" a toughness (or
  // "cannot beat" it); nothing "reaches" anything.
  it('never have a number "reach" another', () => {
    for (const step of steps) {
      for (const line of linesOf(step)) expect(line, step.id).not.toMatch(/\breach/i);
    }
    const stalemate = lesson.steps.find((s) => s.id === 'stalemate')!;
    expect(bubblesOf(stalemate)[0].text).toBe("Deborah is 8 / 8 now. The Giant's 6 cannot beat her 8, and her 8 cannot beat his 12.");
  });

  // His words for three lines (2026-11-27).
  it('say the three lines the site owner worded', () => {
    const text = (id: string) => bubblesOf(lesson.steps.find((s) => s.id === id)!).map((b) => b.text).join(' ');
    // Goliath blocks only to be defeated.
    // And why (2026-11-28): the opponent holds no evil enhancement for him.
    expect(text('numbers-band')).toContain('This block does not make much sense');
    expect(text('numbers-band')).toMatch(/holds no evil enhancements/);
    // The Horsemen have not won yet when they block.
    expect(text('read-fast')).toContain('They have the potential to beat Asahel in battle and their ability draws you 2 cards.');
    expect(text('block-fast')).not.toMatch(/They win/);
    // Samson is sent, and any Hero could be.
    expect(text('turn-7')).toContain('So send Samson again, even though you could attack with any of your Heroes.');
    // Round two (2026-11-28).
    expect(text('play-strength')).toContain('Strength matches the brigade of Deborah: put it into battle with her.');
    expect(text('their-band')).toContain("He probably doesn't want to band to The Twelve-Fingered Giant, since that would undo his own band.");
    expect(text('their-band')).not.toMatch(/not in this battle/);
    for (const step of lesson.steps) {
      for (const line of linesOf(step)) expect(line, step.id).not.toMatch(/safe only while an Evil Weapon/);
    }
    // Round three (2026-11-28).
    expect(text('welcome')).toContain('Today, we are going to learn what band and negate do.');
    expect(text('opp-blocks-1')).not.toMatch(/as he was last time/);
    expect(text('attack-alone')).toBe('So instead of sending Deborah and Samson, just send Samson into battle.');
    expect(text('dominant-lesson')).toContain('Dominants like Angel of the Lord can be used to easily win battles without enhancements. They are very powerful cards.');
    expect(text('no-attack')).toBe('Sometimes it can be smart not to make a rescue attempt.');
    expect(text('one-chance')).toContain('When that happens, you get one chance to stop it. It is called "Special Initiative." It only happens when your last character is being removed from battle.');
    expect(text('outro')).toContain('Next lesson, we will learn about prevent and interrupt, two more crucial terms in Redemption. Good game!');
    // A band reaches a friend in the hand too: no line says only the territory.
    expect(text('read-bander')).toMatch(/from your hand or from your territory/);
    expect(text('place-friend')).not.toMatch(/where Deborah can call on him/);
    // A negate played in battle is over when the battle is.
    expect(text('negate-ends')).toMatch(/usually lasts only until that battle ends/);
  });

  // The site owner (2026-11-28): "when asahel attacks, can they play angel of
  // the lord dominant to discard our blocker? Seems like a good time to teach
  // them that trick."
  it('have the opponent play Angel of the Lord on turn 4, and the learner give up a soul', () => {
    const ids = lesson.steps.map((s) => s.id);
    expect(ids.slice(ids.indexOf('opp-attacks-2'), ids.indexOf('turn-5'))).toEqual([
      'opp-attacks-2', 'read-fast', 'block-fast', 'use-ability', 'numbers-fast',
      'opp-plays-dominant', 'dominant-discards', 'dominant-lesson', 'concede', 'give-soul', 'opp-ends-4',
    ]);
    const text = (id: string) => bubblesOf(lesson.steps.find((s) => s.id === id)!).map((b) => b.text).join(' ');
    // The card is read out, word for word, before it is used.
    expect(text('opp-plays-dominant')).toContain('under its picture it says: Discard an Evil Character.');
    // What the first lesson taught, now seen from the other side.
    expect(text('dominant-lesson')).toMatch(/a Dominant can be played at any time/);
    expect(text('dominant-lesson')).toMatch(/your opponent has Dominants too/);
    expect(text('dominant-lesson')).toMatch(/a Hero who is not blocked rescues a Lost Soul/);
    const actions = (id: string) => {
      const step = lesson.steps.find((s) => s.id === id)!;
      if (step.kind !== 'opponent') throw new Error(`${id} is an opponent step`);
      return step.actions;
    };
    expect(actions('opp-plays-dominant')).toEqual([{ type: 'playToTerritory', card: { seat: 1, name: 'Angel of the Lord' }, at: { x: 0.6, y: 0.3 } }]);
    // The Horsemen first, then the Dominant itself.
    expect(actions('dominant-discards')).toEqual([
      { type: 'discard', card: { seat: 0, name: "Pharaoh's Horsemen" } },
      { type: 'discard', card: { seat: 1, name: 'Angel of the Lord' } },
    ]);
    const give = lesson.steps.find((s) => s.id === 'give-soul')!;
    if (give.kind !== 'do') throw new Error('give-soul is a do step');
    expect(give.allow).toEqual({ controls: ['soul-chooser'] });
    expect(give.expect).toEqual([{ type: 'souls', seat: 1, count: 1 }]);
  });

  // The learner may play a card as soon as it is ringed, if the next step asks
  // for it. So only the last bubble before that step rings it, and whatever
  // has to be read first is in the bubbles before.
  //
  // `read-weapon` is the exception (the site owner, 2026-11-28): both its
  // lines are about Ehud's Dagger, so both ring it and not Samson.
  it('ring the card the next step asks for only in the last bubble before it', () => {
    lesson.steps.forEach((step, i) => {
      const next = lesson.steps[i + 1];
      if (step.kind !== 'say' || next?.kind !== 'do' || step.id === 'read-weapon') return;
      const wanted = (next.allow.moves ?? []).map((m) => `${m.card.seat}:${m.card.name}`);
      step.bubbles.slice(0, -1).forEach((b) => {
        const ringed = b.pointAt?.kind === 'card' ? [b.pointAt.card] : b.pointAt?.kind === 'cards' ? b.pointAt.cards : [];
        for (const ref of ringed) expect(wanted, `${step.id}: ${b.text}`).not.toContain(`${ref.seat}:${ref.name}`);
      });
    });
  });

  // Weapons (the site owner's review, 2026-11-27): the icons, a warrior
  // keeping one, the ability happening again, and where it may find a target.
  it('teach that a warrior keeps a weapon, and that its ability happens again when he next enters battle', () => {
    const text = (id: string) => bubblesOf(lesson.steps.find((s) => s.id === id)!).map((b) => b.text).join(' ');
    // The icons are drawn in the lines that teach them.
    const { weapon, warrior, goodEnhancement, evilEnhancement } = LINE_ICONS;
    expect(text('wield-weapon')).toContain(`Ehud's Dagger is a weapon ${weapon.char}, so Samson carries it`);
    expect(text('weapon-class')).toContain(`this icon ${weapon.char} marks a weapon`);
    expect(text('weapon-class')).toContain(`Samson has this icon ${warrior.char}, which makes him a warrior`);
    expect(text('weapon-class')).toMatch(/A warrior may keep one weapon when the battle ends/);
    expect(text('keep-weapon')).toMatch(/Samson took Ehud's Dagger home with him/);
    expect(text('keep-weapon')).toMatch(/When he next enters battle carrying it, its ability happens again/);
    // So are the enhancement icons, the first time each kind is named.
    const all = lesson.steps.flatMap(linesOf);
    expect(all.find((line) => line.includes(goodEnhancement.char))).toMatch(/two good enhancements/);
    expect(all.find((line) => line.includes(evilEnhancement.char))).toMatch(/holds no evil enhancements/);
    expect(text('opp-plays-sword')).toMatch(/Sword, an evil enhancement/);
    // Turn 7 shows it, reading the ability out again.
    expect(text('weapon-again')).toContain('its ability happens again: Discard an evil character.');
    expect(text('weapon-again')).toMatch(/any Evil Character in play: in battle or in a territory/);
    // The other two weapons are called weapons too.
    expect(text('opp-plays-sword')).toContain(`and a weapon ${weapon.char}`);
    // A warrior keeps one, and which one is the player's choice.
    expect(text('one-weapon')).toContain(`A warrior keeps one weapon ${weapon.char}, and you choose which.`);
    expect(text('one-weapon')).toContain("Here we keep Ehud's Dagger, so The Sword of Gideon is discarded.");
    // The second use comes before any block: nothing between Samson entering and the Giant's discard.
    const ids = lesson.steps.map((s) => s.id);
    expect(ids.slice(ids.indexOf('attack-last'), ids.indexOf('opp-blocks-last') + 1)).toEqual([
      'attack-last', 'weapon-again', 'discard-again', 'opp-blocks-last',
    ]);
  });

  // "Straight away" is how the first lesson used to tell it: the site owner's
  // review took it out. A block, then the numbers, then the initiative.
  it('never have a card played "straight away"', () => {
    for (const step of lesson.steps) {
      for (const line of linesOf(step)) expect(line, step.id).not.toMatch(/straight away/i);
      if (step.kind !== 'opponent') continue;
      const kinds = step.actions.map((a) => a.type);
      // No step both blocks and plays an enhancement.
      expect(kinds.includes('block') && kinds.includes('playEnhancement'), step.id).toBe(false);
    }
  });

  it('use a mood the mascot has frames for', () => {
    for (const step of steps) {
      for (const b of bubblesOf(step)) {
        expect(['happy', 'question', 'surprised', 'sad'], step.id).toContain(b.mood);
      }
    }
  });

  // An opponent step's line stays up for its reading time and then the script
  // moves on, so the line has to be typed out well inside that time.
  it('are typed out well before the script moves on', () => {
    for (const step of steps) {
      if (step.kind === 'complete') continue;
      for (const b of bubblesOf(step)) {
        expect(planSpeech(b.text).durationMs, b.text).toBeLessThanOrEqual(readingTimeMs(b.text) - 500);
      }
    }
  });

  it('say the target at the start, name a moment from the first lesson, and end on "Good game"', () => {
    const welcome = lesson.steps[0];
    if (welcome.kind !== 'say') throw new Error('the lesson opens with Tim speaking');
    const opening = welcome.bubbles.map((b) => b.text).join(' ');
    expect(opening).toContain('the first to rescue four Lost Souls wins');
    expect(opening).toContain('Last time Samson did all the work');
    const outro = lesson.steps[lesson.steps.length - 2];
    if (outro.kind !== 'say') throw new Error('the lesson ends with Tim speaking');
    const last = outro.bubbles[outro.bubbles.length - 1].text;
    expect(last).toContain('prevent and interrupt');
    expect(last).toMatch(/Good game!$/);
  });

  // The site owner's review (2026-11-27): a game to four, ended with Son of
  // God the way the first lesson ends, and a recap that is plain and true.
  it('end the game with Son of God, as the first lesson does', () => {
    const ids = lesson.steps.map((s) => s.id);
    expect(ids.slice(ids.indexOf('soul-3'))).toEqual([
      'soul-3', 'one-weapon', 'why-dominant', 'play-son-of-god', 'take-soul', 'discard-dominant', 'outro', 'done',
    ]);
    const text = (id: string) => bubblesOf(lesson.steps.find((s) => s.id === id)!).map((b) => b.text).join(' ');
    // Drawn on the last turn and held, before the battle.
    expect(text('turn-7')).toMatch(/You drew Son of God again! Hold it in your hand for the right moment/);
    expect(text('why-dominant')).toMatch(/Three souls rescued, and one to go/);
    // Its ability is read out before it is used.
    expect(text('why-dominant')).toContain('Under its picture it says: Rescue a Lost Soul.');
    expect(text('play-son-of-god')).toMatch(/Play Son of God: put it in your territory/);
    expect(text('take-soul')).toMatch(/Put their Lost Soul in your Land of Redemption/);
    expect(text('discard-dominant')).toMatch(/Put Son of God in your discard pile/);
    const take = lesson.steps.find((s) => s.id === 'take-soul')!;
    if (take.kind !== 'do') throw new Error('take-soul is a do step');
    expect(take.expect).toEqual([{ type: 'souls', seat: 0, count: 4 }]);
    // The count is said as it climbs, and the recap says what happened.
    expect(text('soul-1')).toMatch(/One rescued, three to go/);
    expect(text('soul-2')).toMatch(/Two rescued, two to go/);
    expect(text('outro')).toContain('You rescued three souls in battle, and the fourth with Son of God.');
    expect(text('done')).toBe('Four Lost Souls rescued. You won again!');
    for (const step of lesson.steps) {
      for (const line of linesOf(step)) expect(line, step.id).not.toMatch(/negated our band|rescue three|one to go!/);
    }
  });
});
