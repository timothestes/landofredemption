import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { getLessonSetup } from '@/app/play/lesson/lessonHost';
import { planSpeech } from '../../../components/baboonyTimMotion';
import { scriptAt } from '../../../runner/lessonRunner';
import { readingTimeMs } from '../../../runner/opponentPacing';
import type { Bubble, CardRef, LessonTarget, Step } from '../../types';
import { ALL_LESSON_CARDS, toDeckData } from '../../cards';
import { LESSONS } from '../../registry';
import { bandAndNegateLesson as lesson } from '../lesson';

const decks = lesson.seats.map((s) => s.deck);
// This lesson's own cards: the ones in its two decks, once each. What holds
// for every teaching card is in lessons/__tests__/cards.test.ts.
const cards = [...new Set(decks.flat())];

function bubblesOf(step: Step): Bubble[] {
  if (step.kind === 'say') return step.bubbles;
  return step.bubble ? [step.bubble] : [];
}

/** Every line the learner can be shown. */
function linesOf(step: Step): string[] {
  const lines = bubblesOf(step).map((b) => b.text);
  if (step.kind === 'do') lines.push(...step.notThatOne);
  if (step.kind === 'complete') lines.push(...step.learned, step.note);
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
    for (const e of step.expect) if (e.type === 'cardInZone' || e.type === 'cardInBattle') refs.push(e.card);
  }
  if (step.kind === 'opponent') {
    for (const a of step.actions) {
      if (a.type === 'playToTerritory' || a.type === 'discard' || a.type === 'moveCard' || a.type === 'setNote' || a.type === 'arrange') refs.push(a.card);
      if (a.type === 'attack') refs.push(a.hero);
      if (a.type === 'block') refs.push(a.character);
      if (a.type === 'playEnhancement') refs.push(a.card, a.on);
      if (a.type === 'chooseSoul') refs.push(a.soul);
    }
  }
  return refs;
}

describe('band-and-negate lesson: its cards', () => {
  it('are 47 teaching cards, each with its own name', () => {
    expect(cards).toHaveLength(47);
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
    expect(numbers('Asahel')).toBe('4/4');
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
    expect(ability('Egyptian Charioteers')).toBe('If an Evil Weapon is in battle, protect this character from harm.');
    expect(ability('The Twelve-Fingered Giant')).toBe('Negate band abilities.');
    expect(ability("Pharaoh's Horsemen")).toBe('Draw 2 cards.');
    expect(ability('Philistine Archer')).toBe('May band to a Philistine.');
    expect(identifier('Philistine Charioteers')).toMatch(/Philistine/);
    expect(ability('Philistine Charioteers')).toBe('If an evil weapon is in battle, protect this character from harm.');
    expect(ability("Ehud's Dagger")).toBe('Discard an evil character.');
    expect(ability('Sword')).toBe('Discard a card.');
    expect(ability('The Sword of Gideon')).toBe('Negate an Evil Enhancement.');
    // The cards whose battles he explains by numbers alone.
    for (const name of ['Samson', 'Goliath', 'Abishai', 'Asahel', 'Strength', 'Philistine Governors', 'Gideon']) {
      expect(ability(name), name).toBe('');
    }
  });

  it('have no right-click abilities registered under their names', () => {
    for (const c of cards) expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
  });

  // Cards whose wording would confuse this lesson (lesson 2 handoff).
  it('leave out the cards kept for later lessons', () => {
    for (const name of ['Barak', 'Shamgar', 'Tola', 'Samuel', "Goliath's Armor", 'Sling', 'Son of God']) {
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
    expect(LESSONS.map((e) => e.lesson.id)).toEqual(['first-battle', 'band-and-negate']);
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

  // Heavily scripted: one card or one control, never a choice between two.
  it('allow exactly one thing in every do step, and expect something', () => {
    for (const step of lesson.steps) {
      if (step.kind !== 'do') continue;
      const movable = new Set((step.allow.moves ?? []).map((m) => `${m.card.seat}:${m.card.name}`));
      expect(movable.size + (step.allow.controls ?? []).length, step.id).toBe(1);
      expect(step.expect.length, step.id).toBeGreaterThan(0);
    }
  });

  // The one step with two destinations: either discard pile, for one card.
  it('let the Dagger\'s target be put on either discard pile, and nowhere else', () => {
    const step = lesson.steps.find((s) => s.id === 'discard-target')!;
    if (step.kind !== 'do') throw new Error('discard-target is a do step');
    expect(step.allow.moves!.map((m) => [m.card.name, m.from, m.to])).toEqual([
      ['Philistine Charioteers', { zone: 'battle', seat: 1 }, { zone: 'discard', seat: 1 }],
      ['Philistine Charioteers', { zone: 'battle', seat: 1 }, { zone: 'discard', seat: 0 }],
    ]);
    expect(step.expect).toEqual([{ type: 'cardInZone', card: { seat: 1, name: 'Philistine Charioteers' }, zone: 'discard', seat: 1 }]);
    for (const other of lesson.steps) {
      if (other.kind !== 'do' || other.id === step.id) continue;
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

  // A step that acts out an ability only stamps, moves or tidies cards: the
  // opponent decides nothing in it, so the "thinking" sign has nothing to say.
  it('mark as an ability\'s effect exactly the steps that only stamp or move cards', () => {
    const effects = lesson.steps.filter((s) => s.kind === 'opponent' && s.abilityEffect).map((s) => s.id);
    expect(effects).toEqual(['band-undone', 'after-stalemate', 'negated']);
    for (const step of lesson.steps) {
      if (step.kind !== 'opponent') continue;
      const onlyEffects =
        step.actions.some((a) => a.type === 'setNote' || a.type === 'moveCard') &&
        step.actions.every((a) => a.type === 'setNote' || a.type === 'moveCard' || a.type === 'arrange');
      expect(!!step.abilityEffect, step.id).toBe(onlyEffects);
    }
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
  });

  // The script keeps both territories in rows, so no card comes home on top of another.
  it('slide every character that came home from the hand to a place of its own', () => {
    const arranged = lesson.steps.flatMap((s) =>
      s.kind === 'opponent' ? s.actions.flatMap((a) => (a.type === 'arrange' ? [[`${a.card.seat}:${a.card.name}`, a.at.x, a.at.y] as const] : [])) : [],
    );
    expect(arranged.map(([card]) => card)).toEqual([
      '0:Deborah the Judge', '0:Samson', '0:Egyptian Archer', '0:Egyptian Charioteers',
      '1:The Twelve-Fingered Giant', "0:Pharaoh's Horsemen", '0:Gideon',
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

  // The end screen: one line of what was covered, and one line of what is to come.
  it('end on a short list of what was covered and a line about the next lesson, which does not exist yet', () => {
    const done = lesson.steps[lesson.steps.length - 1];
    if (done.kind !== 'complete') throw new Error('the last step is the end screen');
    expect(done.learned.length).toBeGreaterThanOrEqual(3);
    expect(done.learned.length).toBeLessThanOrEqual(5);
    // "You learned: " and the dots between: one line of the end screen at either size.
    expect(`You learned: ${done.learned.join(' · ')}`.length).toBeLessThanOrEqual(80);
    expect(done.note).toContain('prevent and interrupt');
    // The end screen's own button says "Next lesson" when there is one to start.
    expect(done.note).not.toMatch(/^Next lesson/);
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

  // The banner over the battle: the table's own line everywhere but the three
  // places a rule other than the numbers decides who may play.
  it('give their own banner line to the seven steps that need one, short enough for a phone', () => {
    const banners = lesson.steps.filter((s) => s.banner !== undefined).map((s) => [s.id, s.banner]);
    expect(banners).toEqual([
      ['opp-passes', 'Initiative: You (they passed)'],
      ['end-stalemate', 'Initiative: You (they passed)'],
      ['choose-target', "Ehud's Dagger: you choose"],
      ['discard-target', "Ehud's Dagger: you choose"],
      ['opp-plays-sword', 'Initiative: You (one chance)'],
      ['one-chance', 'Initiative: You (one chance)'],
      ['play-negate', 'Initiative: You (one chance)'],
    ]);
    for (const [id, banner] of banners) expect(banner!.length, id).toBeLessThanOrEqual(30);
  });

  it('name the two characters an ability takes out of a battle', () => {
    expect(lesson.steps.filter((s) => s.leavesBattleByAbility).map((s) => [s.id, s.leavesBattleByAbility!.map((r) => r.name)])).toEqual([
      ['band-undone', ['Samson']],
      ['discard-target', ['Philistine Charioteers']],
    ]);
  });
});

describe('band-and-negate lesson: Tim\'s lines', () => {
  const steps = [...lesson.steps, { id: 'stopped', kind: 'say', bubbles: [lesson.stopped] } as Step];

  it('are one or two short sentences', () => {
    for (const step of steps) {
      for (const line of linesOf(step)) {
        const sentences = line.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim() !== '');
        expect(sentences.length, `${step.id}: ${line}`).toBeLessThanOrEqual(2);
        expect(line.length, `${step.id}: ${line}`).toBeLessThanOrEqual(125);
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
        ? [step.bubble, ...step.notThatOne.map((text) => ({ ...step.bubble, text }))]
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
      'numbers-band', 'opp-loses-1', 'play-strength', 'stalemate', 'opp-passes',
      'their-band', 'win-2', 'opp-blocks-last', 'negate-stays',
    ]);
    for (const step of lesson.steps) {
      for (const line of linesOf(step)) expect(line, step.id).not.toMatch(/may play next|called initiative|is called/);
    }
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
    expect(opening).toContain('the first to rescue three Lost Souls wins');
    expect(opening).toContain('Last time Samson did all the work');
    const outro = lesson.steps[lesson.steps.length - 2];
    if (outro.kind !== 'say') throw new Error('the lesson ends with Tim speaking');
    const last = outro.bubbles[outro.bubbles.length - 1].text;
    expect(last).toContain('prevent and interrupt');
    expect(last).toMatch(/Good game!$/);
  });
});
