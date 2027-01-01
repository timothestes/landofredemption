import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { LESSON_ABILITY_CARDS, PRINTED_NAMESAKES } from '@/app/learn/lessons/lessonAbilityCards';
import { getLessonSetup } from '@/app/play/lesson/lessonHost';
import { planSpeech } from '../../../components/baboonyTimMotion';
import { scriptAt } from '../../../runner/lessonRunner';
import { readingTimeMs } from '../../../runner/opponentPacing';
import { SOUL_TOKEN_NAME, baseName } from '../../../runner/repeatedNames';
import { LINE_ICONS, type Bubble, type CardRef, type LessonTarget, type Step } from '../../types';
import { ALL_LESSON_CARDS, toDeckData } from '../../cards';
import { LESSONS } from '../../registry';
import { lostSoulsLesson as lesson } from '../lesson';

const decks = lesson.seats.map((s) => s.deck);
// This lesson's own cards: the ones in its two decks, once each.
const cards = [...new Set(decks.flat())];
const card = (name: string) => cards.find((x) => x.name === name)!;
const ability = (name: string) => card(name).ability;
const soul = (nickname: string) => cards.find((c) => c.type === 'Lost Soul' && c.name.includes(`"${nickname}"`))!.name;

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

const text = (id: string) => bubblesOf(lesson.steps.find((s) => s.id === id)!).map((b) => b.text).join(' ');
const ids = lesson.steps.map((s) => s.id);
const step = (id: string) => lesson.steps.find((s) => s.id === id)!;

function refsOf(s: Step): CardRef[] {
  const refs: CardRef[] = [];
  const target = (t: LessonTarget | undefined) => {
    if (t && t.kind === 'card') refs.push(t.card);
    if (t && t.kind === 'cards') refs.push(...t.cards);
  };
  bubblesOf(s).forEach((b) => {
    target(b.pointAt);
    if (b.preview) refs.push(b.preview);
  });
  refs.push(...(s.leavesBattleByAbility ?? []));
  if (s.kind === 'do') {
    for (const m of s.allow.moves ?? []) refs.push(m.card);
    for (const m of s.allow.menu ?? []) refs.push(m.card);
    refs.push(...(s.allow.souls ?? []));
    for (const n of s.notThisCard ?? []) refs.push(n.card);
    for (const e of s.expect.flatMap((x) => (x.type === 'anyOf' ? x.of : [x]))) {
      if (e.type === 'cardInZone' || e.type === 'cardInBattle' || e.type === 'note') refs.push(e.card);
    }
  }
  if (s.kind === 'opponent') {
    for (const a of s.actions) {
      if (a.type === 'playToTerritory' || a.type === 'discard' || a.type === 'moveCard' || a.type === 'setNote' || a.type === 'underdeck' || a.type === 'soulFromDeck') refs.push(a.card);
      if (a.type === 'equip') refs.push(a.weapon, a.on);
      if (a.type === 'attack') refs.push(a.hero);
      if (a.type === 'block') refs.push(a.character);
      if (a.type === 'playEnhancement') refs.push(a.card, a.on);
      if (a.type === 'chooseSoul') refs.push(a.soul);
      if (a.type === 'fromDeck') refs.push(...a.cards);
    }
  }
  return refs;
}

/** A Lost Soul token, named as a step names one: the plain name, then "#2", "#3". */
const isToken = (ref: CardRef) => baseName(ref.name) === SOUL_TOKEN_NAME;

describe('Lost Souls lesson: its cards', () => {
  it('are teaching cards, each with its own name', () => {
    for (const c of cards) expect(ALL_LESSON_CARDS, c.name).toContain(c);
    expect(new Set(cards.map((c) => c.name)).size).toBe(cards.length);
  });

  // The card data is generated from the Forge, so an edit there can change a
  // number or a word under a line BaboonyTim says.
  it('still have the numbers he compares', () => {
    const numbers = (name: string) => `${card(name).strength}/${card(name).toughness}`;
    expect(numbers('Samuel')).toBe('4/4');
    expect(numbers('Philistine Archer')).toBe('3/5');
    expect(numbers('Honey from a Lion')).toBe('2/2');
    expect(numbers('Caleb')).toBe('8/8');
    expect(numbers("Pharaoh's Butler")).toBe('1/2');
    expect(numbers('Gideon')).toBe('6/6');
    expect(numbers("Gideon's 300")).toBe('3/3');
    expect(numbers('Sold into Egypt')).toBe('/');
    expect(numbers('Philistine Charioteers')).toBe('6/8');
    expect(numbers('No Blacksmiths in Israel')).toBe('4/2');
    expect(numbers('Displeased Philistines')).toBe('1/5');
    expect(numbers('Strength')).toBe('4/4');
    expect(numbers('The Sword of Gideon')).toBe('2/2');
    expect(numbers('Pharaoh, Hard Hearted')).toBe('6/6');
    expect(numbers('Jawbone of a Donkey')).toBe('3/2');
    expect(numbers("Samson's Strength")).toBe('3/1');
    expect(card('Honey from a Lion').brigade).toBe(card('Samuel').brigade);
    expect(card('Sold into Egypt').brigade).toBe(card("Pharaoh's Butler").brigade);
    expect(card('Sold into Egypt').brigade).toBe('Pale Green');
    expect(card('Sold into Egypt').type).toBe('EE');
  });

  it('still say the words he reads out', () => {
    expect(ability('Samuel')).toBe('Play a lost soul from opponent’s deck.');
    expect(ability("Gideon's 300")).toBe('May band to Gideon.');
    expect(ability('Sold into Egypt')).toBe('Capture your hero to protect Lost Souls from rescue until end of turn.');
    expect(ability('Harvest Time')).toBe('Create three Lost Soul tokens in each player’s Land of Bondage.');
    expect(ability('Son of God')).toBe('Negate and rescue a Lost Soul.');
    expect(ability(soul('Not by Might'))).toBe('Protect this Lost Soul from rescue by Heroes with strength 7 or more.');
    expect(ability(soul('Hungry'))).toBe('If put in play, you may draw 1.');
    expect(ability(soul('Alone'))).toBe('Protect this Lost Soul from rescue by a lone Hero.');
    expect(ability(soul('Hardened'))).toBe('Protect this Lost Soul from rescue by Dominants. Cannot be negated.');
    expect(ability('The Sword of Gideon')).toBe('Negate an Evil Enhancement.');
    expect(ability('Displeased Philistines')).toBe('Interrupt the battle. Bounce 2 heroes.');
    expect(ability('Pharaoh, Hard Hearted')).toBe('Protected from lone heroes.');
    expect(ability('Jawbone of a Donkey')).toBe('Negate an evil card.');
    for (const name of ['Harvest Time', 'Son of God']) {
      expect(card(name).type, name).toBe('Dominant');
      expect(card(name).alignment, name).toBe('Good');
    }
    // The battles he explains by the numbers alone.
    for (const name of ['Honey from a Lion', 'Caleb', "Pharaoh's Butler", 'Gideon', 'Joshua', 'Servants of Achish', 'Philistine Governors', 'No Blacksmiths in Israel', 'Strength', "Samson's Strength"]) {
      expect(ability(name), name).toBe('');
    }
  });

  it("have no right-click abilities registered under their names, but Samuel's search", () => {
    for (const c of cards) {
      if (LESSON_ABILITY_CARDS.includes(c.name) || PRINTED_NAMESAKES.includes(c.name)) continue;
      expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
    }
    expect(getAbilitiesForCard('Samuel').map((a) => a.type)).toEqual(['search_opponent_deck']);
  });
});

describe('Lost Souls lesson: the decks', () => {
  it('name each card once per seat', () => {
    for (const deck of decks) expect(new Set(deck.map((c) => c.name)).size).toBe(deck.length);
  });

  it('hold the Lost Souls the game needs', () => {
    expect(decks[0].filter((c) => c.type === 'Lost Soul').map((c) => c.name)).toEqual([soul('Not by Might'), soul('Prisoner'), soul('Hungry')]);
    expect(decks[1].filter((c) => c.type === 'Lost Soul').map((c) => c.name)).toEqual([soul('Alone'), soul('Hardened'), soul('Lost Boy')]);
  });

  it('deal a full hand of eight to both seats, and no Lost Soul to the opponent', () => {
    expect(lesson.seats.map((s) => s.handSize)).toEqual([8, 8]);
    expect(decks[1].slice(0, 8).some((c) => c.type === 'Lost Soul')).toBe(false);
  });

  it('turn into the deck JSON the game server deals from, in dealt order', () => {
    lesson.seats.forEach((seat) => {
      const rows = JSON.parse(toDeckData(seat.deck));
      expect(rows.map((r: { cardName: string }) => r.cardName)).toEqual(seat.deck.map((c) => c.name));
      for (const row of rows) expect(row.cardSet).toBe('Lesson');
    });
  });

  it('is registered fifth, and fits the caps create_lesson_game puts on a visitor\'s game', () => {
    expect(LESSONS.map((e) => e.lesson.id).slice(0, 5)).toEqual(['first-battle', 'band-and-negate', 'interrupt-and-prevent', 'dominants', 'lost-souls']);
    const setup = getLessonSetup(lesson.id)!;
    expect(setup.lessonId.length).toBeLessThanOrEqual(40);
    for (const data of [setup.deckDataLearner, setup.deckDataOpponent]) {
      expect(JSON.parse(data).length).toBeLessThanOrEqual(40);
      expect(new TextEncoder().encode(data).length).toBeLessThanOrEqual(40 * 1024);
    }
    expect(setup.firstSeat).toBe(lesson.learnerSeat);
  });

  it('never run out: every draw the script makes is a full one, with cards to spare', () => {
    const end = scriptAt(lesson, lesson.steps.length);
    expect(end.decks[0].length).toBeGreaterThan(0);
    expect(end.decks[1].length).toBeGreaterThan(0);
  });

  // Samuel's search, from his card menu (Tim, 2026-11-30: "introduce searching
  // decks with right click abilities to get a lost soul out"): a Lost Soul
  // from deep in their deck, not one about to be drawn.
  it("search their deck for Lost Boy from Samuel's card menu, and the script's deck follows", () => {
    const search = { card: { seat: 1, name: soul('Lost Boy') }, to: { zone: 'land-of-bondage', seat: 1 } };
    const menus = lesson.steps.flatMap((s) => (s.kind === 'do' ? (s.allow.menu ?? []).map((m) => [s.id, m.card.name, m.from.zone, m.item, m.search]) : []));
    expect(menus).toEqual([
      ['samuel-ability', 'Samuel', 'battle', 'ability', search],
      ['find-soul', 'Samuel', 'battle', 'ability', search],
      ['negate-pharaoh', 'Pharaoh, Hard Hearted', 'battle', 'negated', undefined],
    ]);
    // No step carries the search out for the learner any more.
    expect(lesson.steps.some((s) => s.kind === 'opponent' && s.actions.some((a) => a.type === 'soulFromDeck'))).toBe(false);
    const i = ids.indexOf('samuel-ability');
    const before = scriptAt(lesson, i).decks[1];
    expect(before.map((c) => c.name).indexOf(soul('Lost Boy'))).toBeGreaterThanOrEqual(8);
    expect(scriptAt(lesson, ids.indexOf('search-rule')).decks[1].map((c) => c.name)).not.toContain(soul('Lost Boy'));
    // The window shows their deck's Lost Souls, the ones Samuel's filter takes:
    // Lost Boy, Alone and Hardened, so the step answers each.
    expect(before.filter((c) => c.type === 'Lost Soul').map((c) => c.name).sort())
      .toEqual([soul('Alone'), soul('Hardened'), soul('Lost Boy')].sort());
    const [samuels] = getAbilitiesForCard('Samuel');
    expect(samuels).toMatchObject({ type: 'search_opponent_deck', match: [{ types: ['Lost Soul'] }], to: 'land-of-bondage' });
    // After a search the script's deck is put back without a word: on a say step.
    expect(step(ids[ids.indexOf('find-soul') + 1]).kind).toBe('say');
  });

  // Hungry is drawn among the three and replaced; its own draw takes the card after.
  it('put Hungry before the third card of the turn 3 draw, and the card its ability draws after it', () => {
    const turn3 = ids.indexOf('turn-3');
    const deck = scriptAt(lesson, ids.indexOf('opp-ends-2')).decks[0].map((c) => c.name);
    expect(deck.slice(0, 5)).toEqual(['Jephthah, the Rash', 'Sold into Egypt', soul('Hungry'), 'Strength', 'The Sword of Gideon']);
    expect(scriptAt(lesson, turn3).decks[0][0].name).toBe('The Sword of Gideon');
    const draw = step('hungry-draw');
    if (draw.kind !== 'do') throw new Error('a do step');
    expect(draw.draws).toBe(1);
    expect(draw.expect).toEqual([{ type: 'cardInZone', card: { seat: 0, name: 'The Sword of Gideon' }, zone: 'hand', seat: 0 }]);
  });
});

describe('Lost Souls lesson: the steps', () => {
  it('have unique ids and end on the completion screen', () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(lesson.steps.filter((s) => s.kind === 'complete')).toHaveLength(1);
    expect(lesson.steps[lesson.steps.length - 1].kind).toBe('complete');
  });

  it('refer only to cards in that seat\'s deck, or to the Lost Soul tokens', () => {
    for (const s of lesson.steps) {
      for (const ref of refsOf(s)) {
        const known = decks[ref.seat].some((c) => c.name === ref.name) || isToken(ref);
        expect(known, `${s.id}: ${ref.name} (seat ${ref.seat})`).toBe(true);
      }
    }
  });

  // Heavily scripted: one card, one control, or one card menu in every step.
  // The tokens are one card: which of two identical tokens is no choice.
  it('allow exactly one thing in every do step, and expect something', () => {
    for (const s of lesson.steps) {
      // An optional step offers a choice of cards, or Next.
      if (s.kind !== 'do' || s.optional) continue;
      const things = new Set([
        ...(s.allow.moves ?? []).map((m) => `card ${m.card.seat}:${baseName(m.card.name)}`),
        ...(s.allow.menu ?? []).map((m) => `menu ${m.card.seat}:${m.card.name}`),
        ...(s.allow.controls ?? []),
      ]);
      expect(things.size, s.id).toBe(1);
      expect(s.expect.length, s.id).toBeGreaterThan(0);
    }
  });

  it('give every do step two or three "not that one" lines', () => {
    for (const s of lesson.steps) {
      if (s.kind !== 'do') continue;
      expect(s.notThatOne.length, s.id).toBeGreaterThanOrEqual(2);
      expect(s.notThatOne.length, s.id).toBeLessThanOrEqual(3);
    }
  });

  it('end a turn at most once per step, and only on the right seat\'s turn', () => {
    lesson.steps.forEach((s, i) => {
      const script = scriptAt(lesson, i);
      if (s.kind === 'opponent') {
        expect(s.actions.filter((a) => a.type === 'endTurn').length, s.id).toBeLessThanOrEqual(1);
        if (s.actions.some((a) => a.type === 'endTurn' || a.type === 'attack')) {
          expect(script.turnSeat, s.id).not.toBe(lesson.learnerSeat);
        }
      }
      if (s.kind === 'do' && (s.allow.controls ?? []).includes('end-turn')) {
        expect(script.turnSeat, s.id).toBe(lesson.learnerSeat);
      }
    });
  });

  // A step that acts out a card (Samuel's search, Harvest Time's tokens, a
  // Dominant discarded once played, a battle with no soul to give) decides
  // nothing: the "thinking" sign has nothing to say.
  it('mark as an ability\'s effect exactly the steps where the opponent decides nothing', () => {
    const effects = lesson.steps.filter((s) => s.kind === 'opponent' && s.abilityEffect).map((s) => s.id);
    expect(effects).toEqual(['opp-has-soul', 'bounce-negated-3', 'no-rescue-4', 'harvest-tokens', 'son-of-god-discarded']);
    for (const s of lesson.steps) {
      if (s.kind !== 'opponent' || !s.abilityEffect) continue;
      for (const a of s.actions) expect(['moveCard', 'soulFromDeck', 'soulTokens', 'concedeBattle', 'setNote', 'equip'], s.id).toContain(a.type);
    }
  });

  it('change turns in three beats: the opponent ends, then the cards the learner drew are ringed', () => {
    const ends = lesson.steps.flatMap((s, i) => (s.kind === 'opponent' && s.actions.some((a) => a.type === 'endTurn') ? [i] : []));
    expect(ends.map((i) => lesson.steps[i].id)).toEqual(['opp-ends-2', 'opp-ends-4']);
    for (const i of ends) {
      const end = lesson.steps[i];
      if (end.kind !== 'opponent') throw new Error('an opponent step');
      expect(end.actions, end.id).toEqual([{ type: 'endTurn' }]);
      expect(end.bubble?.text, end.id).toMatch(/end their turn/);
      expect(end.waitForNext, end.id).toBe('before');
      const next = lesson.steps[i + 1];
      if (next.kind !== 'say') throw new Error(`${next.id} is BaboonyTim speaking`);
      const first = next.bubbles[0];
      expect(first.text, next.id).toMatch(/^Your turn/);
      const drawn = scriptAt(lesson, i).decks[0].filter((c) => c.type !== 'Lost Soul').slice(0, 3).map((c) => c.name);
      expect(first.pointAt, next.id).toEqual({ kind: 'cards', cards: drawn.map((name) => ({ seat: 0, name })) });
    }
  });

  it('wait for Next after the opponent puts cards in its territory, and nowhere else but a turn\'s end', () => {
    const waits = lesson.steps.flatMap((s) => (s.kind === 'opponent' && s.waitForNext ? [[s.id, s.waitForNext]] : []));
    expect(waits).toEqual([['opp-prepares-2', 'after'], ['opp-ends-2', 'before'], ['opp-prepares-4', 'after'], ['opp-ends-4', 'before']]);
    for (const s of lesson.steps) {
      if (s.kind !== 'opponent') continue;
      expect(s.waitForNext === 'after', s.id).toBe(s.actions.some((a) => a.type === 'playToTerritory'));
    }
  });

  it('have a banner of their own only where the numbers alone would mislead, and take no character out of a battle by an ability', () => {
    expect(lesson.steps.filter((s) => s.banner !== undefined).map((s) => [s.id, s.banner])).toEqual([
      ['opp-bounces-3', 'Special Initiative: You'],
      ['one-chance-3', 'Special Initiative: You'],
      ['play-sword-3', 'Special Initiative: You'],
      ['opp-blocks-5', 'Protected from lone heroes'],
      ['read-pharaoh', 'Protected from lone heroes'],
      ['play-jawbone', 'Protected from lone heroes'],
      ['negate-pharaoh', 'Jawbone: you choose'],
    ]);
    expect(lesson.steps.filter((s) => s.leavesBattleByAbility).map((s) => s.id)).toEqual([]);
  });

  it('end on a short list of what was covered', () => {
    const done = lesson.steps[lesson.steps.length - 1];
    if (done.kind !== 'complete') throw new Error('the last step is the end screen');
    expect(done.learned.length).toBeGreaterThanOrEqual(3);
    expect(done.learned.length).toBeLessThanOrEqual(5);
    expect(`You learned: ${done.learned.join(' · ')}`.length).toBeLessThanOrEqual(80);
    expect(done.note).toBeUndefined();
  });

  // The defender chooses the soul it gives up, and a protected soul cannot go.
  it('let the learner give up Prisoner and not Not by Might, with a line for trying', () => {
    const give = step('give-soul');
    if (give.kind !== 'do') throw new Error('a do step');
    expect(give.allow).toEqual({ controls: ['soul-chooser'], souls: [{ seat: 0, name: soul('Prisoner') }] });
    expect(give.notThisCard).toEqual([{ card: { seat: 0, name: soul('Not by Might') }, line: "Caleb's strength 8 is 7 or more, so he can't take Not by Might. Give up Prisoner." }]);
    expect(give.expect).toEqual([{ type: 'cardInZone', card: { seat: 0, name: soul('Prisoner') }, zone: 'land-of-redemption', seat: 1 }]);
  });

  // Sold into Egypt: a pale green blocker first, the enhancement on him, then
  // the capture from the territory, then the battle ends with no soul.
  it('capture your smallest Hero in play to your own Land of Bondage, and end the battle with no rescue', () => {
    expect(ids.slice(ids.indexOf('opp-attacks-4'), ids.indexOf('opp-ends-4'))).toEqual([
      'opp-attacks-4', 'your-souls-4', 'read-sold', 'not-beat-4', 'block-4', 'play-sold', 'read-capture', 'capture', 'captured', 'discard-butler', 'no-rescue-4',
    ]);
    // Tim's words, 2026-11-30, said before the block.
    expect(text('not-beat-4')).toBe("Sometimes, we don't have to beat the opposing Heroes in battle when we can protect Lost Souls from rescue.");
    const capture = step('capture');
    if (capture.kind !== 'do') throw new Error('a do step');
    expect(capture.allow.moves).toEqual([
      { card: { seat: 0, name: "Gideon's 300" }, from: { zone: 'territory', seat: 0 }, to: { zone: 'land-of-bondage', seat: 0 } },
    ]);
    const end = step('no-rescue-4');
    if (end.kind !== 'opponent') throw new Error('an opponent step');
    expect(end.actions).toEqual([{ type: 'concedeBattle', as: 'attacker' }]);
    expect(text('no-rescue-4')).toMatch(/He can't rescue anybody/);
  });

  // Every lesson ends with Son of God (the site owner, 2026-11-27).
  it('end the game with Son of God taking a token, never Hardened', () => {
    expect(ids.slice(ids.indexOf('soul-5'))).toEqual(['soul-5', 'any-phase', 'play-son-of-god', 'take-soul-4', 'son-of-god-discarded', 'outro', 'done']);
    const take = step('take-soul-4');
    if (take.kind !== 'do') throw new Error('a do step');
    expect(take.expect).toEqual([{ type: 'souls', seat: 0, count: 4 }]);
    for (const m of take.allow.moves ?? []) expect(isToken(m.card), m.card.name).toBe(true);
    expect(take.notThisCard).toEqual([{ card: { seat: 1, name: soul('Hardened') }, line: "Hardened can't be negated, so Son of God can't take it. Take one of their tokens." }]);
    expect(text('soul-1')).toMatch(/One rescued, three to go/);
    expect(text('soul-3')).toMatch(/Two rescued, two to go/);
    expect(text('soul-5')).toMatch(/Three rescued, one to go/);
    expect(text('done')).toBe('Four Lost Souls rescued. You won again!');
  });
});

// Tim's review of 2026-11-30 (docs/superpowers/specs/2026-11-30-learn-lessons-4-5-review.md).
describe("Lost Souls lesson: Tim's review", () => {
  const lostBoy = { seat: 1, name: soul('Lost Boy') } as const;

  it("open Samuel's menu as he enters battle, with the gesture hint, then ring Lost Boy in their deck's window", () => {
    expect(ids.slice(ids.indexOf('attack-1'), ids.indexOf('attack-1') + 4)).toEqual(['attack-1', 'samuel-ability', 'find-soul', 'search-rule']);
    const open = step('samuel-ability');
    if (open.kind !== 'do') throw new Error('a do step');
    expect(open.bubble.hint).toBe('card-menu');
    expect(open.bubble.pointAt).toEqual({ kind: 'card', card: { seat: 0, name: 'Samuel' } });
    // Opened (the look is approved), or, with the dev fast-forward, Lost Boy already placed.
    expect(open.expect).toEqual([{
      type: 'anyOf',
      of: [
        { type: 'request', zone: 'deck', from: 0, state: 'approved' },
        { type: 'cardInZone', card: lostBoy, zone: 'land-of-bondage', seat: 1 },
      ],
    }]);
    const find = step('find-soul');
    if (find.kind !== 'do') throw new Error('a do step');
    expect(find.bubble.pointAt).toEqual({ kind: 'windowCard', card: lostBoy });
    expect(find.expect).toEqual([
      { type: 'cardInZone', card: lostBoy, zone: 'land-of-bondage', seat: 1 },
      { type: 'request', zone: 'deck', from: 0, state: 'none' },
    ]);
    // Each other soul in the window has its own true answer, and the whole instruction.
    expect(find.notThisCard).toEqual([
      { card: { seat: 1, name: soul('Alone') }, line: 'Alone is protected from a lone Hero, and Samuel attacks alone. Pick Lost Boy, then choose Play to their Land of Bondage.' },
      { card: { seat: 1, name: soul('Hardened') }, line: 'Hardened would do too, but this lesson saves it for later. Pick Lost Boy, then choose Play to their Land of Bondage.' },
    ]);
  });

  it('ring the souls in the chooser, and Prisoner where it is picked', () => {
    const read = step('read-not-by-might');
    if (read.kind !== 'say') throw new Error('a say step');
    expect(read.bubbles.map((b) => b.pointAt)).toEqual([
      { kind: 'control', control: 'soul-chooser' },
      { kind: 'windowCard', card: { seat: 0, name: soul('Not by Might') } },
      { kind: 'windowCard', card: { seat: 0, name: soul('Prisoner') } },
    ]);
    const give = step('give-soul');
    if (give.kind !== 'do') throw new Error('a do step');
    expect(give.bubble.pointAt).toEqual({ kind: 'windowCard', card: { seat: 0, name: soul('Prisoner') } });
  });

  it('end turn 3 without telling the learner what they hold', () => {
    expect(text('end-turn-3')).toBe("That's everything for this turn. Choose End Turn.");
  });

  // Tim: "remind them that we can play heroes and evil characters in discard?
  // Let this step be optional and tell them why they might want to do it".
  it('offer characters into territory in the Discard Phase, as a choice, with the reason', () => {
    expect(ids.slice(ids.indexOf('soul-3'), ids.indexOf('soul-3') + 5)).toEqual(['soul-3', 'keep-sword-3', 'discard-phase-3', 'characters-down-3', 'end-turn-3']);
    const say = step('discard-phase-3');
    expect(say.phase).toBe('discard');
    expect(text('discard-phase-3')).toBe(
      'This is your Discard Phase. You can put Heroes and Evil Characters from your hand into your territory. ' +
      'You can end your turn with at most eight cards in hand. Putting characters in your territory brings that number down.',
    );
    const down = step('characters-down-3');
    if (down.kind !== 'do') throw new Error('a do step');
    expect(down.optional).toBe(true);
    expect(text('characters-down-3')).toBe("You have six cards, so you don't have to. Put Jephthah or Eli in your territory, or choose Next to keep them.");
    expect((down.allow.moves ?? []).map((m) => [m.card.name, m.from.zone, m.to.zone])).toEqual([
      ['Jephthah, the Rash', 'hand', 'territory'],
      ['Eli', 'hand', 'territory'],
    ]);
    expect(down.bubble.preview).toEqual({ seat: 0, name: 'Eli' });
    expect(down.notThisCard).toEqual([
      { card: { seat: 0, name: "Pharaoh's Butler" }, line: "Keep Pharaoh's Butler in your hand, where they can't see him coming. Choose Jephthah or Eli, or Next." },
      { card: { seat: 0, name: 'Hannah, Mother of Samuel' }, line: 'Keep Hannah in your hand this time. Choose Jephthah or Eli, or Next.' },
    ]);
  });

  // Lesson 1 says a brigade is the colour of the top-left box (#773).
  it('say once where a brigade is shown, at the first brigade match', () => {
    const numbers = step('numbers-1');
    if (numbers.kind !== 'say') throw new Error('a say step');
    const last = numbers.bubbles.at(-1)!;
    expect(last.text).toBe("Look at the box in each card's top-left corner. Honey from a Lion and Samuel are both gold.");
    expect(last.pointAt).toEqual({ kind: 'card', card: { seat: 0, name: 'Samuel' } });
    expect(last.preview).toEqual({ seat: 0, name: 'Honey from a Lion' });
    expect(text('read-sold')).toContain("Pharaoh's Butler's box is pale green too.");
  });

  it('use the Son of God that negates', () => {
    const sog = decks[0].find((c) => c.name === 'Son of God')!;
    expect(sog.key).toBe('son-of-god-negate');
    expect(sog.ability).toBe('Negate and rescue a Lost Soul.');
  });

  it("give the opponent White Heroes, and no enhancement on turn 4", () => {
    for (const c of decks[1].filter((x) => x.type === 'Hero' || x.type === 'GE')) expect(c.brigade, c.name).toBe('White');
    // Their two enhancements are both played on turn 3.
    expect(decks[1].filter((c) => c.type === 'GE' || c.type === 'EE').map((c) => c.name)).toEqual(['No Blacksmiths in Israel', 'Displeased Philistines']);
  });
});

// Tim, 2026-12-28: "have people more comfortable with negates and using more
// negates overall", worked into this lesson instead of a new one.
describe('Lost Souls lesson: its two negates', () => {
  it('ask on turn 3 which enhancement to play and which to save, and answer the negate played too soon', () => {
    expect(ids.slice(ids.indexOf('band-total-3'), ids.indexOf('soul-3'))).toEqual([
      'band-total-3', 'opp-blocks-3', 'numbers-3', 'opp-boosts-3', 'numbers-boost-3', 'play-strength-3', 'numbers-strength-3',
      'opp-bounces-3', 'one-chance-3', 'play-sword-3', 'bounce-negated-3', 'why-save-3', 'win-3',
    ]);
    expect(text('numbers-boost-3')).toContain('Either one would win this battle right now!');
    const pick = step('play-strength-3');
    if (pick.kind !== 'do') throw new Error('a do step');
    expect(pick.bubble.text).not.toMatch(/Strength|Sword/);
    expect(pick.bubble.pointAt).toEqual({ kind: 'cards', cards: [{ seat: 0, name: 'Strength' }, { seat: 0, name: 'The Sword of Gideon' }] });
    expect(pick.notThisCard![0]).toMatchObject({ card: { name: 'The Sword of Gideon' }, line: expect.stringMatching(/no ability to negate. Save your negate/) });
  });

  it('ask on turn 5 which card gets past the protection, then which card to negate', () => {
    expect(ids.slice(ids.indexOf('attack-5'), ids.indexOf('soul-5'))).toEqual([
      'attack-5', 'opp-blocks-5', 'read-pharaoh', 'play-jawbone', 'negate-pharaoh', 'protection-gone', 'win-5',
    ]);
    const pick = step('play-jawbone');
    if (pick.kind !== 'do') throw new Error('a do step');
    expect(pick.notThisCard![0]).toMatchObject({ card: { name: "Samson's Strength" }, line: expect.stringMatching(/counts as zero too while Pharaoh is protected/) });
    const negate = step('negate-pharaoh');
    if (negate.kind !== 'do') throw new Error('a do step');
    expect(negate.bubble.text).not.toMatch(/Pharaoh/);
    expect(negate.notThisCard!.map((n) => n.card.name)).toEqual(['Servants of Achish', 'Philistine Governors']);
  });
});

describe('Lost Souls lesson: BaboonyTim\'s lines', () => {
  const steps = [...lesson.steps, { id: 'stopped', kind: 'say', bubbles: [lesson.stopped] } as Step];
  // A card's own words, read out, count as one sentence.
  const abilities = cards.map((c) => c.ability).filter((a) => a.includes('. '));

  // Lines the site owner dictated go in word for word, up to 145 characters
  // (the first is 141), as in the other lessons.
  const OWNERS_LINES = [
    // Tim, 2026-12-02.
    "Your Son of God says: Negate and rescue a Lost Soul. It could take Alone too, but I'd keep it for your winning soul or a more strategic time.",
    'That is the game! You brought souls out, kept yours safe, and found a way to rescue four of theirs.',
  ];

  it('are one or two short sentences', () => {
    const all = steps.flatMap(linesOf);
    for (const line of OWNERS_LINES) expect(all).toContain(line);
    for (const s of steps) {
      for (const line of linesOf(s)) {
        const spoken = abilities.reduce((l, a) => l.replace(a, 'X.'), line);
        const sentences = spoken.split(/[.!?]+(?:\s|$)/).filter((x) => x.trim() !== '');
        expect(sentences.length, `${s.id}: ${line}`).toBeLessThanOrEqual(2);
        expect(line.length, `${s.id}: ${line}`).toBeLessThanOrEqual(OWNERS_LINES.includes(line) ? 145 : 125);
      }
    }
  });

  // Phrases the site owner asked to be taken out of the lessons (2026-11-28),
  // and the plan's own: no ability is ever "used up".
  it('never say "so say so", "it will keep", "go with the battle", or that an ability is used up', () => {
    for (const line of steps.flatMap(linesOf)) {
      expect(line).not.toMatch(/so say so/i);
      expect(line).not.toMatch(/it will keep/i);
      expect(line).not.toMatch(/go with the battle/i);
      expect(line).not.toMatch(/used up|job is done|spent/i);
    }
  });

  it('name the outcome, not the gesture', () => {
    for (const s of steps) {
      for (const line of linesOf(s)) expect(line, s.id).not.toMatch(/\b(drag(?!on)|drop|click|tap|press|swipe|hover)/i);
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

  // Lost Souls with an ability are named by their nickname, and shown too.
  it('show a card in the preview whenever they name one', () => {
    const names = [...new Set(decks.flat().filter((c) => c.type !== 'Lost Soul').map((c) => c.name))];
    const shortNames = ['Butler', 'Archer', 'Not by Might', 'Hungry', 'Alone', 'Hardened', 'Prisoner', 'token'];
    let naming = 0;
    for (const s of steps) {
      if (s.kind === 'complete') continue;
      const lines = s.kind === 'do'
        ? [s.bubble, ...[...s.notThatOne, ...(s.notThisCard ?? []).map((n) => n.line)].map((t) => ({ ...s.bubble, text: t }))]
        : bubblesOf(s);
      for (const b of lines) {
        if (![...names, ...shortNames].some((n) => b.text.includes(n))) continue;
        naming++;
        const shown = b.preview ?? (b.pointAt?.kind === 'card' || b.pointAt?.kind === 'windowCard' ? b.pointAt.card : undefined);
        expect(shown, `${s.id}: ${b.text}`).toBeDefined();
      }
    }
    expect(naming).toBeGreaterThan(60);
  });

  it('point at the banner over the battle only when the line is about who has the initiative', () => {
    for (const s of lesson.steps) {
      for (const b of bubblesOf(s)) {
        if (b.pointAt?.kind === 'battleTotals') expect(b.text, s.id).not.toMatch(/initiative/i);
        if (b.pointAt?.kind === 'battleBanner') expect(b.text, s.id).toMatch(/initiative/i);
      }
    }
  });

  it('never have a number "reach" another, or a card played "straight away"', () => {
    for (const s of steps) {
      for (const line of linesOf(s)) {
        expect(line, s.id).not.toMatch(/\breach/i);
        expect(line, s.id).not.toMatch(/straight away/i);
      }
      if (s.kind !== 'opponent') continue;
      const kinds = s.actions.map((a) => a.type);
      expect(kinds.includes('block') && kinds.includes('playEnhancement'), s.id).toBe(false);
    }
  });

  // Both numbers in every comparison (the site owner, 2026-11-30).
  it('name both numbers whenever one beats, or cannot beat, the other', () => {
    for (const s of steps) {
      for (const line of linesOf(s)) {
        if (!/\bbeats?\b|cannot beat|cannot hold/.test(line)) continue;
        if (!/\d/.test(line)) continue;
        expect(line, s.id).toMatch(/strength \d+/);
        expect(line, s.id).toMatch(/toughness \d+/);
      }
    }
  });

  it('ring the card the next step asks for only in the last bubble before it', () => {
    lesson.steps.forEach((s, i) => {
      const next = lesson.steps[i + 1];
      if (s.kind !== 'say' || next?.kind !== 'do') return;
      const wanted = (next.allow.moves ?? []).map((m) => `${m.card.seat}:${m.card.name}`);
      s.bubbles.slice(0, -1).forEach((b) => {
        const ringed = b.pointAt?.kind === 'card' ? [b.pointAt.card] : b.pointAt?.kind === 'cards' ? b.pointAt.cards : [];
        for (const ref of ringed) expect(wanted, `${s.id}: ${b.text}`).not.toContain(`${ref.seat}:${ref.name}`);
      });
    });
  });

  it('use a mood the mascot has frames for, and are typed out well before the script moves on', () => {
    for (const s of steps) {
      for (const b of bubblesOf(s)) {
        expect(['happy', 'question', 'surprised', 'sad'], s.id).toContain(b.mood);
        if (s.kind !== 'complete') expect(planSpeech(b.text).durationMs, b.text).toBeLessThanOrEqual(readingTimeMs(b.text) - 500);
      }
    }
  });

  it('show the icon of each kind of card where it is first named', () => {
    expect(text('play-honey')).toContain(`a good enhancement ${LINE_ICONS.goodEnhancement.char}`);
    expect(text('read-sold')).toContain(`Sold into Egypt is an evil enhancement ${LINE_ICONS.evilEnhancement.char}`);
    expect(text('read-harvest')).toContain(`Harvest Time is a good Dominant ${LINE_ICONS.goodDominant.char}`);
  });

  // What the lesson is for (the course roadmap; the plan signed off for the
  // site owner on 2026-11-30).
  it('teach bringing souls out, protected souls, capture and tokens', () => {
    expect(text('empty')).toMatch(/Their Land of Bondage is empty. If you attacked now, there would be nobody to rescue/);
    expect(text('empty')).toContain('His special ability says: Play a lost soul from opponent’s deck.');
    // The search from his menu, and the shuffle it ends with (REG 11.1 p. 76).
    expect(text('samuel-ability')).toBe("His ability happens as he enters battle. Open his card menu and choose Play a Lost Soul from opponent's deck.");
    expect(text('find-soul')).toBe('Alone is protected from a lone Hero, and Samuel is alone. Pick Lost Boy, then choose Play to their Land of Bondage.');
    expect(text('search-rule')).toContain("Looking through a deck is called searching, and a deck is shuffled after it's searched. So their deck was just shuffled.");
    expect(text('search-rule')).toMatch(/Now there's a Lost Soul for Samuel to rescue/);
    // Tim, 2026-11-30.
    expect(text('numbers-1')).toContain("In a stalemate, nobody is rescued. It's your initiative because they played the last card.");
    expect(text('read-not-by-might')).toMatch(/you choose which Lost Soul to give up/);
    expect(text('read-not-by-might')).toMatch(/Caleb's strength is 8, so he can't take Not by Might/);
    // Hungry: replaced in the draw, its ability after the three (p. 103).
    expect(text('turn-3')).toMatch(/went to your Land of Bondage and was replaced/);
    expect(text('turn-3')).toMatch(/after the draw. It says: If put in play, you may draw 1/);
    expect(text('read-alone')).toMatch(/Two Heroes together can rescue it/);
    // Son of God could take Alone, and is kept (the reviewer's ask). Its words
    // are read here, where it is first named: this lesson's printing negates.
    expect(text('read-alone')).toContain("Your Son of God says: Negate and rescue a Lost Soul. It could take Alone too, but I'd keep it for your winning soul or a more strategic time.");
    expect(text('read-capture')).toMatch(/Capture is usually done to you/);
    expect(text('read-capture')).toMatch(/your smallest Hero in play/);
    expect(text('captured')).toMatch(/A captured person in your Land of Bondage counts as a Lost Soul/);
    expect(text('captured')).toMatch(/until the end of this turn, all your Lost Souls are protected/);
    expect(text('plan-5')).toContain("Son of God would normally negate Hardened's protection first, but Hardened can't be negated.");
    expect(text('read-harvest')).toMatch(/gives your opponent three more Lost Souls to rescue too. But you can win this turn/);
    expect(text('soul-5')).toMatch(/keep Hardened, because no Dominant can take it/);
  });

  it('say the target at the start, name the last lesson, and end on "Good game"', () => {
    const opening = text('welcome');
    expect(opening).toContain('the first person to rescue 4 Lost Souls wins');
    expect(opening).toContain('Last lesson taught about Dominants');
    expect(text('outro')).toMatch(/Good game!$/);
    expect(text('outro')).toMatch(/Protect/);
  });
});
