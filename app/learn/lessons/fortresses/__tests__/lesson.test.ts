import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { LESSON_ABILITY_CARDS } from '@/app/learn/lessons/lessonAbilityCards';
import { planSpeech } from '../../../components/baboonyTimMotion';
import { flattenExpectations } from '../../../runner/expectations';
import { cheersAt } from '../../../runner/lessonLines';
import { scriptAt, startProgress } from '../../../runner/lessonRunner';
import { readingTimeMs } from '../../../runner/opponentPacing';
import { reserveSearchMenus, SEARCH_RESERVE, seatCards } from '../../../runner/seatCards';
import { LINE_ICONS, type Bubble, type CardRef, type LessonTarget, type Step } from '../../types';
import generated from '../../beginnings.generated.json';
import { ALL_LESSON_CARDS, toDeckData } from '../../cards';
import { COURSE, LESSONS } from '../../registry';
import { fortressesLesson as lesson } from '../lesson';

const LEARNER = lesson.learnerSeat;
const OPPONENT = LEARNER === 0 ? 1 : 0;
const WEAPON = LINE_ICONS.weapon.char;
const WARRIOR = LINE_ICONS.warrior.char;

const decks = lesson.seats.map((s) => s.deck);
// Everything each seat brings: its deck, then its Reserve.
const brought = lesson.seats.map((s) => seatCards(s));
const cards = [...new Set(brought.flat())];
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
  if (step.kind === 'do') lines.push(...step.notThatOne, ...(step.notThisCard ?? []).map((n) => n.line), ...(step.phaseRefusal ? [step.phaseRefusal] : []));
  if (step.kind === 'complete') lines.push(...step.learned, ...(step.note ? [step.note] : []));
  return lines;
}

const ids = lesson.steps.map((s) => s.id);
const step = (id: string) => lesson.steps.find((s) => s.id === id)!;
const text = (id: string) => bubblesOf(step(id)).map((b) => b.text).join(' ');
const doStep = (id: string) => {
  const s = step(id);
  if (s.kind !== 'do') throw new Error(`${id} is a do step`);
  return s;
};
const own = (id: string, name: string, seat: 0 | 1 = LEARNER) => doStep(id).notThisCard?.find((n) => n.card.name === name && n.card.seat === seat)?.line;

function refsOf(s: Step): CardRef[] {
  const refs: CardRef[] = [];
  const target = (t: LessonTarget | undefined) => {
    if (t && (t.kind === 'card' || t.kind === 'windowCard')) refs.push(t.card);
    if (t && t.kind === 'cards') refs.push(...t.cards);
  };
  bubblesOf(s).forEach((b) => {
    target(b.pointAt);
    if (b.preview) refs.push(b.preview);
  });
  refs.push(...(s.leavesBattleByAbility ?? []));
  const expectations = s.kind === 'do' ? s.expect : s.kind === 'branch' ? s.routes.map((r) => r.when) : [];
  for (const e of expectations.flatMap(flattenExpectations)) {
    if (e.type === 'cardInZone' || e.type === 'cardInBattle' || e.type === 'note' || e.type === 'faceDown') refs.push(e.card);
  }
  if (s.kind === 'do') {
    for (const m of s.allow.moves ?? []) refs.push(m.card);
    for (const m of s.allow.menu ?? []) refs.push(m.card);
    refs.push(...(s.allow.souls ?? []));
    for (const n of s.notThisCard ?? []) {
      refs.push(n.card);
      if (n.preview) refs.push(n.preview);
    }
  }
  if (s.kind === 'opponent') {
    for (const a of s.actions) {
      if (a.type === 'playToTerritory' || a.type === 'discard' || a.type === 'moveCard' || a.type === 'setNote' || a.type === 'arrange' || a.type === 'underdeck' || a.type === 'soulFromDeck' || a.type === 'flip') refs.push(a.card);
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

function endsTurn(s: Step): boolean {
  if (s.kind === 'do') return (s.allow.controls ?? []).includes('end-turn');
  if (s.kind === 'opponent') return s.actions.some((a) => a.type === 'endTurn');
  return false;
}

/** The phases a `do` step waits for the learner to move the bar to. */
const phasesOf = (s: Step) => (s.kind === 'do' ? s.expect.flatMap(flattenExpectations).flatMap((e) => (e.type === 'phase' ? [e.phase] : [])) : []);

/** Everything a `do` step lets the learner do, once each: its cards, menus, controls and phase. */
function thingsOf(s: Step): string[] {
  if (s.kind !== 'do') return [];
  return [...new Set([
    ...(s.allow.moves ?? []).map((m) => `card ${m.card.seat}:${m.card.name}`),
    ...(s.allow.menu ?? []).map((m) => `menu ${m.card.seat}:${m.card.name}`),
    ...(s.allow.controls ?? []),
    ...phasesOf(s).map((p) => `phase ${p}`),
  ])];
}

const mine = (name: string): CardRef => ({ seat: LEARNER, name });
const theirs = (name: string): CardRef => ({ seat: OPPONENT, name });
const routeOf = (branch: string, id: string) => lesson.steps.filter((s) => s.route?.branch === branch && s.route.id === id).map((s) => s.id);

const HELP = 'Help for David';
const DEDICATED = 'Dedicated to the Lord';
const STAFF = "David's Staff";
const STONES = 'Five Smooth Stones';

describe('Fortresses lesson: its cards', () => {
  it('are teaching cards, each with its own name in its seat, Reserve included', () => {
    for (const c of cards) expect(ALL_LESSON_CARDS, c.name).toContain(c);
    for (const all of brought) expect(new Set(all.map((c) => c.name)).size).toBe(all.length);
  });

  // The card data is generated from the Forge, so an edit there can change a
  // number or a word under a line BaboonyTim says.
  it('still have the numbers he compares', () => {
    const numbers = (name: string) => `${card(name).strength}/${card(name).toughness}`;
    expect(numbers('Joab')).toBe('6/6');
    expect(numbers('Asahel')).toBe('4/5');
    expect(numbers('Hushai')).toBe('4/4');
    expect(numbers('Abishai')).toBe('8/8');
    expect(numbers(HELP)).toBe('3/3');
    expect(numbers(DEDICATED)).toBe('1/1');
    expect(numbers(STAFF)).toBe('2/2');
    expect(numbers(STONES)).toBe('2/0');
    expect(numbers('Prison Keepers')).toBe('6/12');
    expect(numbers('Herod Archelaus')).toBe('9/10');
    expect(numbers('Philistine Raiders')).toBe('7/6');
    expect(numbers('Philistine Governors')).toBe('2/4');
    expect(numbers('Moses')).toBe('10/10');
    expect(numbers('Goliath')).toBe('12/12');
    expect(numbers('Ishbibenob')).toBe('8/10');
    expect(numbers('Lahmi')).toBe('10/10');
    for (const name of ['Joab', 'Asahel', 'Hushai', 'Abishai']) expect(card(name), name).toMatchObject({ type: 'Hero', brigade: 'Purple' });
    for (const name of [HELP, DEDICATED, STAFF, STONES, 'Shields of Gold']) expect(card(name), name).toMatchObject({ type: 'GE', brigade: 'Purple' });
    for (const name of ['Storehouse', 'Philistine Outpost']) expect(card(name).type, name).toBe('Fortress');
    expect(card('Storehouse').alignment).toBe('Good');
    expect(card('Philistine Outpost').alignment).toBe('Evil');
    for (const name of ['Ark of the Covenant', 'Wool Fleece', 'Altar of Dagon']) expect(card(name).type, name).toBe('Artifact');
    for (const name of ['Philistine Raiders', 'Philistine Governors', 'Goliath', 'Ishbibenob', 'Lahmi', 'Servants of Achish']) {
      expect(card(name), name).toMatchObject({ type: 'Evil Character', brigade: 'Black' });
    }
    for (const name of ['Prison Keepers', 'Herod Archelaus']) expect(card(name), name).toMatchObject({ type: 'Evil Character', brigade: 'Gray' });
    for (const name of ['Son of God', 'New Jerusalem']) expect(card(name), name).toMatchObject({ type: 'Dominant', alignment: 'Good' });
  });

  it('still say the words he reads out', () => {
    expect(ability(HELP)).toBe('If your opponent has hand advantage, draw 1.');
    expect(ability(DEDICATED)).toBe('Activate an Artifact.');
    expect(ability(STAFF)).toBe('Reserve this card to bounce a card.');
    expect(ability(STONES)).toBe('Discard an evil card in battle. Regardless of protect abilities.');
    expect(ability('Storehouse')).toBe('At the beginning of your upkeep, search reserve for a good card.');
    expect(ability('Ark of the Covenant')).toBe('Prevent characters in battle.');
    expect(ability('Wool Fleece')).toBe('Play a Lost Soul from a deck.');
    expect(ability('Philistine Outpost')).toBe('While you have initiative, you may discard this card to add a Philistine from reserve to battle.');
    expect(ability('Altar of Dagon')).toBe('Take a black card from Reserve.');
    expect(ability('Philistine Raiders')).toBe('You may discard a good card in a territory.');
    expect(ability('Herod Archelaus')).toBe('Protected from lone heroes.');
    expect(ability('Ishbibenob')).toBe('Negate enhancements (except weapons).');
    expect(ability('Lahmi')).toBe('Take a weapon from deck.');
    expect(ability('Son of God')).toBe('Negate and rescue a Lost Soul.');
    expect(card('Son of God').key).toBe('son-of-god-negate');
    expect(ability('New Jerusalem')).toBe('Copy the last good Dominant played during this phase.');
    // The battles he explains by the numbers alone.
    for (const name of ['Joab', 'Asahel', 'Hushai', 'Abishai', 'Shields of Gold', 'Prison Keepers', 'Philistine Governors', 'Goliath', 'Moses']) {
      expect(ability(name), name).toBe('');
    }
  });

  it('have no right-click abilities registered under their names', () => {
    for (const c of cards) {
      if (LESSON_ABILITY_CARDS.includes(c.name)) continue;
      expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
    }
  });

  // Tim, 12/09: Storehouse's menu opens the Reserve, as the pile does. The
  // lesson's own data, not the registry: a real Storehouse has no such entry.
  it("give Storehouse a lesson-only Search Reserve, once it is in the learner's territory", () => {
    expect(lesson.reserveSearchCard).toBe('Storehouse');
    expect(LESSON_ABILITY_CARDS).not.toContain('Storehouse');
    expect(getAbilitiesForCard('Storehouse')).toEqual([]);
    const row = (id: string, ownerSeat: 0 | 1, zone: string, name = 'Storehouse') => ({ id, name, ownerSeat, zone });
    expect(reserveSearchMenus(lesson, [row('7', LEARNER, 'territory'), row('8', LEARNER, 'territory', 'Joab')]))
      .toEqual([{ cardId: '7', items: [SEARCH_RESERVE] }]);
    for (const zone of ['hand', 'deck', 'reserve', 'discard']) expect(reserveSearchMenus(lesson, [row('7', LEARNER, zone)]), zone).toEqual([]);
    expect(reserveSearchMenus(lesson, [row('7', OPPONENT, 'territory')])).toEqual([]);
    // No other lesson names one.
    for (const { lesson: other } of LESSONS) {
      if (other.id === lesson.id) continue;
      expect(other.reserveSearchCard, other.id).toBeUndefined();
      expect(reserveSearchMenus(other, [row('7', other.learnerSeat, 'territory')]), other.id).toEqual([]);
    }
  });

  // The spec's "Deck constraints", the ones the card data alone settles.
  it('keep the cast: purple Heroes of 6 / 6 or less outside the Reserve, plain White Heroes for them, and no weapon among the enhancements the learner plays', () => {
    for (const c of decks[LEARNER].filter((x) => x.type === 'Hero')) {
      expect(c.brigade, c.name).toBe('Purple');
      expect(Number(c.strength), c.name).toBeLessThanOrEqual(6);
      expect(Number(c.toughness), c.name).toBeLessThanOrEqual(6);
    }
    for (const c of brought[OPPONENT].filter((x) => x.type === 'Hero')) {
      expect(c.brigade, c.name).toBe('White');
      expect(c.ability, c.name).toBe('');
      expect(Number(c.strength), c.name).toBeLessThan(c.name === 'Moses' ? 12 : 10);
    }
    // No band ability on either side, and no enhancement of theirs at all.
    for (const c of cards) expect(c.ability, c.name).not.toMatch(/band/i);
    expect(brought[OPPONENT].filter((c) => c.type === 'GE' || c.type === 'EE')).toEqual([]);
    // Ishbibenob negates enhancements except weapons: none of these is one.
    // A card's class is the Forge's field; a LessonCard does not carry it, so
    // it is read from the generated file.
    for (const name of [STAFF, STONES, HELP, DEDICATED]) {
      const row = generated.find((r) => r.key === card(name).key);
      expect(typeof row?.class, name).toBe('string');
      expect(row?.class, name).not.toMatch(/weapon/i);
    }
    // The three cards with no use: good enhancements no purple Hero can use, with no ability.
    for (const name of ['Hands Held Up', "Samson's Strength", "Jacob's Ladder"]) {
      expect(card(name), name).toMatchObject({ type: 'GE', ability: '' });
      expect(card(name).brigade, name).not.toMatch(/purple|gray/i);
    }
  });
});

describe('Fortresses lesson: the decks', () => {
  it('hold the Lost Souls the game needs, none with an ability', () => {
    // Two for the learner, one for each of their opponent's turns.
    expect(decks[LEARNER].filter((c) => c.type === 'Lost Soul').map((c) => c.name)).toEqual([soul('Prisoner'), soul('Captive')]);
    // Five for them: three battles, Son of God and New Jerusalem. The last waits in their deck for Wool Fleece.
    expect(decks[OPPONENT].filter((c) => c.type === 'Lost Soul').map((c) => c.name)).toEqual([soul('Lost Boy'), soul('Shepherds'), soul('Widow'), soul('Shut Door'), soul('Prisoner')]);
    for (const c of cards.filter((x) => x.type === 'Lost Soul')) expect(c.ability, c.name).toBe('');
  });

  it('deal eight cards to each hand, and a Reserve to each seat', () => {
    expect(lesson.seats.map((s) => s.handSize)).toEqual([8, 8]);
    const dealt = (seat: 0 | 1) => decks[seat].filter((c) => c.type !== 'Lost Soul').slice(0, 8).map((c) => c.name);
    expect(dealt(LEARNER)).toEqual(['Joab', 'Asahel', HELP, 'Storehouse', 'Ark of the Covenant', 'Prison Keepers', 'Herod Archelaus', 'Son of God']);
    expect(dealt(OPPONENT)).toEqual(['Philistine Raiders', 'Moses', 'Philistine Governors', 'Philistine Outpost', 'Aaron', 'Bezalel', 'Miriam', 'Jochebed']);
    expect(decks[LEARNER].slice(0, 2).every((c) => c.type === 'Lost Soul')).toBe(true);
    expect(decks[OPPONENT][0].type).toBe('Lost Soul');
    expect(lesson.seats[LEARNER].reserve?.map((c) => c.name)).toEqual([STAFF, STONES, 'Abishai', 'Shields of Gold']);
    // Goliath and Ishbibenob, and one black card no step takes.
    expect(lesson.seats[OPPONENT].reserve?.map((c) => c.name)).toEqual(['Goliath', 'Ishbibenob', 'Servants of Achish']);
    for (const s of lesson.steps) for (const ref of refsOf(s)) expect(ref.name, s.id).not.toBe('Servants of Achish');
  });

  it('draw what each turn needs, on every turn of the game', () => {
    const deckAt = (id: string, seat: 0 | 1) => scriptAt(lesson, ids.indexOf(id)).decks[seat].map((c) => c.name);
    // Turn 1: Help for David draws Hushai.
    expect(deckAt('t1-draw', LEARNER)[0]).toBe('Hushai');
    // Turn 2: a soul and three White Heroes.
    expect(deckAt('t1-end-turn', OPPONENT).slice(0, 4)).toEqual([soul('Shepherds'), 'Aholiab', 'Jethro', 'Zipporah']);
    // Turn 3: Wool Fleece and two cards with no use.
    expect(deckAt('t2-end', LEARNER).slice(0, 3)).toEqual(['Wool Fleece', 'Hands Held Up', "Samson's Strength"]);
    // Turn 4: two souls, their Altar, Lahmi and a White Hero.
    expect(deckAt('t3-end-turn', OPPONENT).slice(0, 5)).toEqual([soul('Widow'), 'Altar of Dagon', soul('Shut Door'), 'Lahmi', 'Caleb']);
    // Turn 5: the activate card, New Jerusalem and one card with no use.
    expect(deckAt('t4-end', LEARNER).slice(0, 3)).toEqual([DEDICATED, 'New Jerusalem', "Jacob's Ladder"]);
    // Never drawn. Their last soul is the one Wool Fleece plays.
    expect(deckAt('t4-end', LEARNER).slice(3)).toEqual(['Strength', 'Royal Parade']);
    expect(deckAt('t4-end', OPPONENT)).toEqual(['Joshua', soul('Prisoner'), 'Seventy Elders']);
    // The learner draws no Lost Soul after the deal.
    expect(decks[LEARNER].slice(2).some((c) => c.type === 'Lost Soul')).toBe(false);
  });

  it('turn into the deck JSON the game server deals from, in dealt order, Reserve last, within its caps', () => {
    expect(lesson.id.length).toBeLessThanOrEqual(40);
    lesson.seats.forEach((seat) => {
      const data = toDeckData(seat.deck, seat.reserve);
      const rows = JSON.parse(data);
      expect(rows.map((r: { cardName: string }) => r.cardName)).toEqual(seatCards(seat).map((c) => c.name));
      expect(rows.filter((r: { isReserve: boolean }) => r.isReserve).map((r: { cardName: string }) => r.cardName)).toEqual(seat.reserve!.map((c) => c.name));
      for (const row of rows) expect(row.cardSet).toBe('Lesson');
      expect(rows.length).toBeLessThanOrEqual(40);
      expect(new TextEncoder().encode(data).length).toBeLessThanOrEqual(40 * 1024);
    });
  });

  it('never run out: every draw the script makes is a full one, with cards to spare', () => {
    const end = scriptAt(lesson, lesson.steps.length);
    expect(end.decks[0].length).toBeGreaterThan(0);
    expect(end.decks[1].length).toBeGreaterThan(0);
  });
});

describe('Fortresses lesson: the steps', () => {
  it('have unique ids and end on the completion screen', () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(lesson.steps.filter((s) => s.kind === 'complete')).toHaveLength(1);
    expect(lesson.steps[lesson.steps.length - 1].kind).toBe('complete');
    for (const id of ids) expect(id, id).toMatch(/^(welcome|outro|done|t[1-5]-[a-z-]+)$/);
  });

  it('are the seventh place in the course, playable from /learn, about eighteen minutes', () => {
    expect(COURSE[6]).toMatchObject({
      lesson,
      title: 'Fortresses, Artifacts and the Reserve',
      teaches: 'Cards that stay in play, and the cards set aside before the game',
      minutes: 18,
      level: 'intermediate',
    });
  });

  it('are the learner going first, running their own phases, with Your init on the toolbar and no dimming', () => {
    expect(lesson.id).toBe('fortresses');
    expect(lesson.learnerSeat).toBe(0);
    expect(lesson.firstSeat).toBe(0);
    expect(lesson.learnerRunsPhases).toBe(true);
    expect(lesson.tableButtons).toEqual(['pass-initiative']);
    expect(lesson.dim).toBe(false);
    expect(lesson.phaseRefusals).toEqual({
      back: 'A turn only moves forward.',
      skip: 'One phase at a time this game. {next} comes next.',
      notNow: 'Finish the battle first.',
    });
  });

  it("refer only to cards that seat brought, its Reserve included", () => {
    for (const s of lesson.steps) {
      for (const ref of refsOf(s)) {
        expect(brought[ref.seat].some((c) => c.name === ref.name), `${s.id}: ${ref.name} (seat ${ref.seat})`).toBe(true);
      }
    }
  });

  // A guided step allows one thing. A choice allows each of its moves, and
  // the script goes the same way after any of them (or a branch picks a route).
  it('allow one thing in a guided do step, and exactly the listed moves in a choice', () => {
    const heroes = ['card 0:Joab', 'card 0:Asahel', 'card 0:Hushai'];
    // From turn 3 the Evil Characters may go down as the Heroes do (Tim, 12/09).
    const characters = [...heroes, 'card 0:Prison Keepers', 'card 0:Herod Archelaus'];
    const block = ['card 0:Prison Keepers', 'card 0:Herod Archelaus', 'battle-lost'];
    const picks = [`card 0:${STAFF}`, `card 0:${STONES}`];
    const lastTwo = [soul('Shut Door'), soul('Prisoner')];
    const rescue = [...lastTwo.map((n) => `card 1:${n}`), ...lastTwo.map((n) => `menu 1:${n}`)];
    const CHOICES: Record<string, string[]> = {
      // Looking through the Reserve: Next is the only way on.
      't1-reserve': [],
      't1-to-battle': ['card 0:Joab', 'card 0:Asahel', 'phase battle'],
      't1-attack': ['card 0:Joab', 'card 0:Asahel'],
      // A character still in the hand may go down before End Turn.
      't1-end-turn': [...heroes, 'end-turn'],
      't2-blocker': block,
      't3-search': picks,
      't3-to-battle': [...characters, 'phase battle'],
      't3-attack': heroes,
      't3-end-turn': [...characters, 'end-turn'],
      't4-blocker': block,
      't5-search-after-staff': picks,
      't5-to-battle': [...characters, 'phase battle'],
      't5-attack': heroes,
      // Either of their last two souls, moved or rescued from its menu.
      't5-rescue': rescue,
      't5-rescue-last': rescue,
    };
    for (const s of lesson.steps) {
      if (s.kind !== 'do') continue;
      if (CHOICES[s.id]) expect(thingsOf(s), s.id).toEqual(CHOICES[s.id]);
      else expect(thingsOf(s).length, s.id).toBe(1);
      expect(s.expect.length, s.id).toBeGreaterThan(0);
    }
    expect(Object.keys(CHOICES).every((id) => ids.includes(id))).toBe(true);
    for (const s of lesson.steps) if (s.kind === 'do' && thingsOf(s).length === 0) expect(s.optional, s.id).toBe(true);
  });

  it('give every do step two or three "not that one" lines, and each refusal once', () => {
    for (const s of lesson.steps) {
      if (s.kind !== 'do') continue;
      expect(s.notThatOne.length, s.id).toBeGreaterThanOrEqual(2);
      expect(s.notThatOne.length, s.id).toBeLessThanOrEqual(3);
      const refused = (s.notThisCard ?? []).map((n) => `${n.card.seat}:${n.card.name}`);
      expect(new Set(refused).size, s.id).toBe(refused.length);
    }
  });

  it("end a turn at most once per step, and only on the right seat's turn", () => {
    lesson.steps.forEach((s, i) => {
      const script = scriptAt(lesson, i);
      if (s.kind === 'opponent') {
        expect(s.actions.filter((a) => a.type === 'endTurn').length, s.id).toBeLessThanOrEqual(1);
        if (s.actions.some((a) => a.type === 'endTurn' || a.type === 'attack')) expect(script.turnSeat, s.id).not.toBe(LEARNER);
      }
      if (s.kind === 'do' && (s.allow.controls ?? []).includes('end-turn')) expect(script.turnSeat, s.id).toBe(LEARNER);
    });
  });

  // The phase bar waits for what the turn needs (the spec, "Shape"): Upkeep
  // and Preparation open one at a time, and every step between them that
  // wants a card moved first has its own line for a phase move.
  it("open Upkeep, then Preparation, then Battle on each of the learner's turns, and refuse a phase move while a turn's set-up waits", () => {
    const perTurn = new Map<number, unknown[]>();
    let turn = 0;
    lesson.steps.forEach((s, i) => {
      if (scriptAt(lesson, i).turnSeat === LEARNER) {
        expect(s.phase, s.id).toBeUndefined();
        if (phasesOf(s).length > 0 && s.kind === 'do') {
          expect(s.expect, s.id).toHaveLength(1);
          expect(s.allow.controls ?? [], s.id).not.toContain('phase-bar');
          perTurn.set(turn, [...(perTurn.get(turn) ?? []), s.expect[0]]);
        }
      }
      if (endsTurn(s)) turn++;
    });
    const phases = [
      { type: 'phase', phase: 'upkeep', only: true },
      { type: 'phase', phase: 'preparation', only: true },
      { type: 'phase', phase: 'battle' },
    ];
    expect([...perTurn.entries()]).toEqual([0, 2, 4].map((t) => [t, phases]));
    expect(lesson.steps.filter((s) => s.kind === 'do' && s.phaseRefusal).map((s) => s.id)).toEqual([
      't1-reserve', 't1-storehouse', 't1-ark', 't1-ark-up', 't3-search', 't3-fleece', 't5-search-after-staff', 't5-search-after-stones',
    ]);
    // A step's own line is said for a move back as well as a move ahead: it carries no {next}.
    for (const s of lesson.steps) if (s.kind === 'do' && s.phaseRefusal) expect(s.phaseRefusal, s.id).not.toContain('{next}');
  });

  // A step that acts out a card's ability decides nothing: the "thinking" sign has nothing to say.
  it("mark as an ability's effect exactly the steps where the opponent decides nothing", () => {
    const effects = lesson.steps.filter((s) => s.kind === 'opponent' && s.abilityEffect).map((s) => s.id);
    expect(effects).toEqual([
      't1-ark-prevents',
      't2-archelaus-prevented', 't2-archelaus-keepers', 't2-none-keepers',
      't3-staff-bounce',
      // A weapon tucked in behind the warrior it was played on.
      't3-stones-carried-joab', 't3-stones-carried-asahel',
      't4-archelaus-prevented', 't4-archelaus-keepers', 't4-none-keepers',
      't5-lahmi', 't5-ark-down', 't5-fleece-soul', 't5-bounce-goliath', 't5-bounce-lahmi',
      't5-stones-carried-joab', 't5-stones-carried-asahel',
      't5-son-discarded', 't5-new-jerusalem-discarded',
    ]);
    for (const s of lesson.steps) {
      if (s.kind !== 'opponent' || !s.abilityEffect) continue;
      for (const a of s.actions) expect(['moveCard', 'arrange', 'flip', 'soulFromDeck', 'setNote', 'equip'], s.id).toContain(a.type);
    }
  });

  // The Ark's prevent, marked on the card it stops, the way lesson 4 marks a
  // prevented Sword (Tim, 12/09). The table drops the note when the card
  // leaves play: Raiders and Archelaus are discarded after the battle, and
  // Lahmi goes back to their hand.
  it('mark "Prevented" on each character whose ability the Ark prevents', () => {
    const notes = lesson.steps.flatMap((s) => (s.kind === 'opponent' ? s.actions.filter((a) => a.type === 'setNote').map((a) => [s.id, a]) : []));
    expect(notes).toEqual([
      ['t1-ark-prevents', { type: 'setNote', card: theirs('Philistine Raiders'), text: 'Prevented' }],
      ['t2-archelaus-prevented', { type: 'setNote', card: mine('Herod Archelaus'), text: 'Prevented' }],
      ['t4-archelaus-prevented', { type: 'setNote', card: mine('Herod Archelaus'), text: 'Prevented' }],
      ['t5-lahmi', { type: 'setNote', card: theirs('Lahmi'), text: 'Prevented' }],
    ]);
  });

  it('change turns in three beats: the opponent ends, then the cards the learner drew are ringed', () => {
    const ends = lesson.steps.flatMap((s, i) => (s.kind === 'opponent' && s.actions.some((a) => a.type === 'endTurn') ? [i] : []));
    expect(ends.map((i) => lesson.steps[i].id)).toEqual(['t2-end', 't4-end']);
    for (const i of ends) {
      const end = lesson.steps[i];
      if (end.kind !== 'opponent') throw new Error('an opponent step');
      expect(end.actions, end.id).toEqual([{ type: 'endTurn' }]);
      expect(end.bubble?.text, end.id).toMatch(/end their turn/);
      expect(end.waitForNext, end.id).toBe('before');
      const next = lesson.steps[i + 1];
      if (next.kind !== 'say') throw new Error(`${next.id} is BaboonyTim speaking`);
      expect(next.bubbles[0].text, next.id).toMatch(/^Your turn\./);
      const drawn = scriptAt(lesson, i).decks[LEARNER].filter((c) => c.type !== 'Lost Soul').slice(0, 3).map((c) => c.name);
      expect(next.bubbles[0].pointAt, next.id).toEqual({ kind: 'cards', cards: drawn.map((name) => ({ seat: LEARNER, name })) });
    }
  });

  it("wait for Next after the opponent puts cards in its territory, and nowhere else but a turn's end", () => {
    const waits = lesson.steps.flatMap((s) => (s.kind === 'opponent' && s.waitForNext ? [[s.id, s.waitForNext]] : []));
    expect(waits).toEqual([['t2-prepares', 'after'], ['t2-outpost', 'after'], ['t2-end', 'before'], ['t4-prepares', 'after'], ['t4-end', 'before']]);
    for (const s of lesson.steps) {
      if (s.kind !== 'opponent') continue;
      expect(s.waitForNext === 'after', s.id).toBe(s.actions.some((a) => a.type === 'playToTerritory'));
    }
  });

  it('override the battle banner wherever the numbers alone would say the wrong thing, in a phone\'s width', () => {
    const banners = lesson.steps.filter((s) => s.banner !== undefined).map((s) => [s.id, s.banner]);
    expect(Object.fromEntries(banners)).toEqual({
      // The stalemate against Prison Keepers: they passed.
      't2-keepers-yours': 'Initiative: You (they passed)',
      't4-keepers-yours': 'Initiative: You (they passed)',
      // Five Smooth Stones is being carried out.
      't3-stones-carried-joab': 'Five Smooth Stones: you choose',
      't3-stones-carried-asahel': 'Five Smooth Stones: you choose',
      't3-stones-discard': 'Five Smooth Stones: you choose',
      't5-stones-discard': 'Five Smooth Stones: you choose',
      // Their last character is leaving the battle.
      't5-staff-special': 'Special Initiative: Opponent',
      't5-stones-special': 'Special Initiative: Opponent',
    });
    for (const [id, banner] of banners) expect(banner!.length, id).toBeLessThanOrEqual(30);
  });

  it("name every character a card's ability takes out of a battle", () => {
    const named = lesson.steps.filter((s) => s.leavesBattleByAbility).map((s) => [s.id, s.leavesBattleByAbility]);
    expect(named).toEqual([
      ['t3-staff-bounce', [theirs('Goliath')]],
      ['t3-stones-discard', [theirs('Goliath')]],
      ['t5-bounce-goliath', [theirs('Goliath')]],
      ['t5-bounce-lahmi', [theirs('Lahmi')]],
      ['t5-stones-discard', [theirs('Goliath')]],
    ]);
  });

  // The Artifacts: played from the hand (they land face down), turned with the
  // card's menu; what a card's ability turns or moves, the script carries out.
  it('play each Artifact from the hand and turn it with its menu', () => {
    const toTerritory = (name: string) => [{ card: mine(name), from: { zone: 'hand', seat: LEARNER }, to: { zone: 'territory', seat: LEARNER } }];
    const flip = (name: string) => ({ menu: [{ card: mine(name), from: { zone: 'territory', seat: LEARNER }, item: 'flip' }] });
    expect(doStep('t1-storehouse').allow.moves).toEqual(toTerritory('Storehouse'));
    expect(doStep('t1-ark').allow.moves).toEqual(toTerritory('Ark of the Covenant'));
    expect(doStep('t1-ark-up').allow).toEqual(flip('Ark of the Covenant'));
    expect(doStep('t1-ark-up').expect).toEqual([{ type: 'faceDown', card: mine('Ark of the Covenant'), down: false }]);
    expect(doStep('t1-ark-up').bubble.hint).toBe('card-menu');
    expect(doStep('t3-fleece').allow.moves).toEqual(toTerritory('Wool Fleece'));
    expect(doStep('t5-fleece-up').allow).toEqual(flip('Wool Fleece'));
    expect(doStep('t5-fleece-up').expect).toEqual([{ type: 'faceDown', card: mine('Wool Fleece'), down: false }]);
    expect(doStep('t5-fleece-up').bubble.hint).toBe('card-menu');
    const actions = (id: string) => {
      const s = step(id);
      if (s.kind !== 'opponent') throw new Error(`${id} is an opponent step`);
      return s.actions;
    };
    expect(actions('t5-ark-down')).toEqual([{ type: 'flip', card: mine('Ark of the Covenant'), faceDown: true }]);
    expect(actions('t5-fleece-soul')).toEqual([{ type: 'soulFromDeck', card: theirs(soul('Prisoner')) }]);
    // Their Outpost: discarded, and Goliath comes out of their Reserve into battle.
    expect(actions('t3-outpost')).toEqual([
      { type: 'discard', card: theirs('Philistine Outpost') },
      { type: 'moveCard', card: theirs('Goliath'), to: { zone: 'battle', seat: OPPONENT } },
    ]);
    // Their Altar: down, face up, and Ishbibenob to their hand, shown.
    expect(actions('t4-prepares').filter((a) => a.type === 'playToTerritory').at(-1)).toMatchObject({ type: 'playToTerritory', card: theirs('Altar of Dagon') });
    expect(actions('t4-altar')).toEqual([
      { type: 'flip', card: theirs('Altar of Dagon'), faceDown: false },
      { type: 'moveCard', card: theirs('Ishbibenob'), to: { zone: 'hand', seat: OPPONENT } },
    ]);
    const shown = step('t4-shown');
    if (shown.kind !== 'say') throw new Error('a say step');
    expect(shown.bubbles[0].preview).toEqual(theirs('Ishbibenob'));
  });

  // Storehouse's search: the right cards go from the Reserve to the hand.
  it("take Storehouse's pick from the Reserve to the hand, and put the Staff back there as its cost", () => {
    const pick = (name: string) => ({ card: mine(name), from: { zone: 'reserve', seat: LEARNER }, to: { zone: 'hand', seat: LEARNER } });
    expect(doStep('t3-search').allow).toEqual({ moves: [pick(STAFF), pick(STONES)] });
    expect(doStep('t5-search-after-staff').allow).toEqual({ moves: [pick(STAFF), pick(STONES)] });
    // Their Stones were discarded on turn 3: the Staff is what's left.
    expect(doStep('t5-search-after-stones').allow).toEqual({ moves: [pick(STAFF)] });
    for (const id of ['t3-search', 't5-search-after-staff', 't5-search-after-stones']) {
      expect(doStep(id).notThisCard?.map((n) => n.card.name), id).toEqual(['Abishai', 'Shields of Gold']);
      for (const n of doStep(id).notThisCard ?? []) expect(n.preview, id).toEqual(n.card);
    }
    for (const id of ['t3-staff-reserve', 't5-staff-reserve']) {
      expect(doStep(id).allow, id).toEqual({ moves: [{ card: mine(STAFF), from: { zone: 'battle', seat: LEARNER }, to: { zone: 'reserve', seat: LEARNER } }] });
      expect(doStep(id).expect, id).toEqual([{ type: 'cardInZone', card: mine(STAFF), zone: 'reserve', seat: LEARNER }]);
    }
    // Help for David's draw: one card, from the learner's own deck.
    expect(doStep('t1-draw')).toMatchObject({ allow: { controls: ['draw'] }, draws: 1, expect: [{ type: 'cardInZone', card: mine('Hushai'), zone: 'hand', seat: LEARNER }] });
  });

  // Son of God, then New Jerusalem: neither before turn 5's battle is over.
  it('allow Son of God and New Jerusalem only once the last battle is over, and end on the fifth soul', () => {
    const allowed = lesson.steps.flatMap((s) => (s.kind === 'do' && [...(s.allow.moves ?? []), ...(s.allow.menu ?? [])].some((m) => ['Son of God', 'New Jerusalem'].includes(m.card.name)) ? [s.id] : []));
    expect(allowed).toEqual(['t5-son-of-god', 't5-new-jerusalem']);
    expect(ids.indexOf('t5-son-of-god')).toBeGreaterThan(ids.indexOf('t5-soul'));
    const souls = lesson.steps.flatMap((s) => (s.kind === 'do' ? s.expect.flatMap(flattenExpectations) : [])).filter((e) => e.type === 'souls' && e.seat === LEARNER);
    expect(souls.at(-1)).toEqual({ type: 'souls', seat: 0, count: 5 });
    expect(doStep('t5-rescue-last').expect).toEqual([{ type: 'souls', seat: 0, count: 5 }]);
  });

  it('end on a short list of what was covered', () => {
    const done = lesson.steps[lesson.steps.length - 1];
    if (done.kind !== 'complete') throw new Error('the last step is the end screen');
    expect(done.learned).toEqual(['The Reserve', 'Fortresses', 'Artifacts', 'One active Artifact', 'Hand advantage']);
    // The spec's five items, as approved. With "You learned: " and the dots
    // they run to 88 characters, where lessons 1 to 6 keep to 80 (one line of
    // the end screen): this list wraps to a second line at some widths.
    expect(`You learned: ${done.learned.join(' · ')}`.length).toBeLessThanOrEqual(88);
    // What a real game adds: REG p. 120's first-round rule, which the lesson
    // never meets (nothing leaves a Reserve before turn 3).
    expect(done.note).toBe('In a real game, nobody may take a card from a Reserve until everyone has had a turn.');
  });
});

describe('Fortresses lesson: branches', () => {
  const branches = lesson.steps.filter((s) => s.kind === 'branch');

  // A route's steps need not follow their branch here: turn 5 depends on
  // turn 3's pick, and the runner reads a step's route wherever it sits.
  it('name a real branch and route on every route step, after its branch, and give every route steps of its own', () => {
    expect(branches.map((b) => b.id)).toEqual(['t2-block', 't3-pick', 't3-carrier', 't4-moses', 't4-block', 't5-pick', 't5-armed', 't5-bounce', 't5-carrier']);
    lesson.steps.forEach((s, i) => {
      if (!s.route) return;
      const at = ids.indexOf(s.route.branch);
      const branch = lesson.steps[at];
      expect(branch?.kind, s.id).toBe('branch');
      if (branch?.kind !== 'branch') return;
      expect(branch.routes.map((r) => r.id), s.id).toContain(s.route.id);
      expect(at, s.id).toBeLessThan(i);
      expect(endsTurn(s), s.id).toBe(false);
      if (s.kind === 'do') expect(s.draws, s.id).toBeUndefined();
    });
    for (const b of branches) {
      if (b.kind !== 'branch') continue;
      for (const r of b.routes) expect(r.id, b.id).not.toBe('main');
      expect(new Set(b.routes.map((r) => r.id)).size, b.id).toBe(b.routes.length);
      for (const r of b.routes) expect(lesson.steps.some((s) => s.route?.branch === b.id && s.route.id === r.id), `${b.id}/${r.id}`).toBe(true);
    }
    expect(lesson.steps.filter((s) => s.kind === 'rewind')).toEqual([]);
  });

  it('take a route on turns 2 and 4 for Prison Keepers, Herod Archelaus, and no block', () => {
    const inBattle = (name: string) => ({ type: 'cardInBattle', card: mine(name), side: LEARNER });
    for (const turn of ['t2', 't4']) {
      const branch = step(`${turn}-block`);
      if (branch.kind !== 'branch') throw new Error('a branch');
      expect(branch.routes, turn).toEqual([
        { id: 'keepers', when: inBattle('Prison Keepers') },
        { id: 'archelaus', when: inBattle('Herod Archelaus') },
        { id: 'none', when: { type: 'battle', state: 'awaiting-soul' } },
      ]);
      expect(routeOf(`${turn}-block`, 'keepers')).toEqual([`${turn}-keepers-held`, `${turn}-keepers-pass`, `${turn}-keepers-yours`, `${turn}-keepers-over`]);
      expect(routeOf(`${turn}-block`, 'archelaus')).toEqual([`${turn}-archelaus-prevented`, `${turn}-archelaus-off`, `${turn}-archelaus-discard`, `${turn}-archelaus-lost`, `${turn}-archelaus-soul`, `${turn}-archelaus-keepers`]);
      expect(routeOf(`${turn}-block`, 'none')).toEqual([`${turn}-none-soul`, `${turn}-none-keepers`]);
      // A stalemate doesn't end by itself: they pass, the learner passes with Your init.
      const yours = doStep(`${turn}-keepers-yours`);
      expect(yours.allow).toEqual({ controls: ['pass-initiative'] });
      expect(yours.expect).toEqual([{ type: 'initiativePassed', by: LEARNER }]);
      const over = step(`${turn}-keepers-over`);
      if (over.kind !== 'opponent') throw new Error('an opponent step');
      expect(over.actions.slice(0, 2)).toEqual([{ type: 'takePassedInitiative' }, { type: 'concedeBattle', as: 'attacker' }]);
      // The same lines both turns: a second go at the same question. Only the
      // could-have-blocked line changes, as it is turn 4's second time.
      for (const id of ['blocker', 'keepers-held', 'archelaus-prevented', 'archelaus-off']) expect(text(`${turn}-${id}`), id).toBe(text(`t2-${id}`));
    }
    // Turn 4 happens only where turn 2 lost a soul: they can see Prison Keepers in the territory otherwise.
    const moses = step('t4-moses');
    if (moses.kind !== 'branch') throw new Error('a branch');
    const keepersDown = { type: 'cardInZone', card: mine('Prison Keepers'), zone: 'territory', seat: LEARNER };
    expect(moses.routes).toEqual([{ id: 'stays', when: keepersDown }, { id: 'attacks', when: { type: 'not', of: keepersDown } }]);
    expect(routeOf('t4-moses', 'stays')).toEqual(['t4-stays']);
    expect(routeOf('t4-moses', 'attacks')).toEqual(['t4-attack', 't4-blocker', 't4-block']);
  });

  it("take a route for each pick from the Reserve, and turn 5's blocker by turn 3's pick", () => {
    const inHand = (name: string) => ({ type: 'cardInZone', card: mine(name), zone: 'hand', seat: LEARNER });
    for (const id of ['t3-pick', 't5-pick']) {
      const branch = step(id);
      if (branch.kind !== 'branch') throw new Error('a branch');
      expect(branch.routes, id).toEqual([{ id: 'staff', when: inHand(STAFF) }, { id: 'stones', when: inHand(STONES) }]);
    }
    expect(routeOf('t3-pick', 'staff')).toEqual(['t3-staff-play', 't3-staff-reserve', 't3-staff-bounce', 't3-staff-cost', 't5-search-after-staff', 't5-block-goliath']);
    expect(routeOf('t3-pick', 'stones')).toEqual(['t3-stones-play', 't3-carrier', 't3-stones-discard', 't5-search-after-stones', 't5-armed', 't5-block-lahmi', 't5-lahmi']);
    expect(routeOf('t5-pick', 'staff')).toEqual(['t5-staff-play', 't5-staff-reserve', 't5-staff-special', 't5-bounce']);
    expect(routeOf('t5-pick', 'stones')).toEqual(['t5-stones-play', 't5-carrier', 't5-stones-special', 't5-stones-discard']);
    // The Staff sends back whoever blocked.
    expect(routeOf('t5-bounce', 'goliath')).toEqual(['t5-bounce-goliath']);
    expect(routeOf('t5-bounce', 'lahmi')).toEqual(['t5-bounce-lahmi']);
  });

  // Tim, 12/09: "5 smooth stones should also stay on warriors".
  it('tuck Five Smooth Stones in behind a warrior who plays it, and let Hushai lose it', () => {
    const inBattle = (name: string) => ({ type: 'cardInBattle', card: mine(name), side: LEARNER });
    const actions = (id: string) => {
      const s = step(id);
      if (s.kind !== 'opponent') throw new Error(`${id} is an opponent step`);
      return s.actions;
    };
    // The Forge rows: the warriors and the Stones share one class value.
    const classOf = (name: string) => generated.find((r) => r.key === card(name).key)?.class;
    for (const name of ['Joab', 'Asahel', STONES]) expect(classOf(name), name).toBe('Warrior');
    expect(classOf('Hushai')).toBe('');
    for (const turn of ['t3', 't5']) {
      const branch = step(`${turn}-carrier`);
      if (branch.kind !== 'branch') throw new Error('a branch');
      // Turn 3 says what became of the Stones on every route; turn 5 has nothing to add for Hushai.
      expect(branch.routes.map((r) => r.id), turn).toEqual(turn === 't3' ? ['joab', 'asahel', 'hushai'] : ['joab', 'asahel']);
      for (const r of branch.routes) expect(r.when, `${turn}/${r.id}`).toEqual(inBattle(r.id[0].toUpperCase() + r.id.slice(1)));
      for (const name of ['Joab', 'Asahel']) {
        const id = `${turn}-stones-carried-${name.toLowerCase()}`;
        // Straight after the card is played: the battle's end would discard it loose.
        expect(ids.indexOf(id), id).toBeGreaterThan(ids.indexOf(`${turn}-stones-play`));
        expect(ids.indexOf(id), id).toBeLessThan(ids.indexOf(`${turn}-stones-discard`));
        expect(actions(id), id).toEqual([{ type: 'equip', weapon: mine(STONES), on: mine(name) }]);
        expect(text(id), id).toBe(`Five Smooth Stones is a weapon ${WEAPON}, so ${name} carries it: it tucks in behind him.`);
      }
    }
    expect(routeOf('t3-carrier', 'joab')).toEqual(['t3-stones-carried-joab', 't3-stones-kept-joab']);
    expect(routeOf('t3-carrier', 'asahel')).toEqual(['t3-stones-carried-asahel', 't3-stones-kept-asahel']);
    expect(routeOf('t3-carrier', 'hushai')).toEqual(['t3-stones-lost']);
    // Turn 5: carried back into battle, its ability has nothing to take before a block.
    const armed = step('t5-armed');
    if (armed.kind !== 'branch') throw new Error('a branch');
    expect(armed.routes).toEqual([{ id: 'carried', when: inBattle(STONES) }]);
    expect(routeOf('t5-armed', 'carried')).toEqual(['t5-stones-again']);
    expect(ids.indexOf('t5-stones-again')).toBeGreaterThan(ids.indexOf('t5-attack'));
    expect(ids.indexOf('t5-stones-again')).toBeLessThan(ids.indexOf('t5-block-lahmi'));
  });
});

describe("Fortresses lesson: BaboonyTim's lines", () => {
  const steps = [...lesson.steps, { id: 'stopped', kind: 'say', bubbles: [lesson.stopped] } as Step];
  const all = steps.flatMap(linesOf);
  // A card's own words, read out, count as one sentence.
  const abilities = cards.map((c) => c.ability).filter((a) => a.includes('. '));

  it('are one or two short sentences of 125 characters at most', () => {
    for (const s of steps) {
      for (const line of linesOf(s)) {
        const spoken = abilities.reduce((l, a) => l.replace(a, 'X.'), line);
        const sentences = spoken.split(/[.!?]+(?:\s|$)/).filter((x) => x.trim() !== '');
        expect(sentences.length, `${s.id}: ${line}`).toBeLessThanOrEqual(2);
        expect(line.length, `${s.id}: ${line}`).toBeLessThanOrEqual(125);
      }
    }
  });

  // Said with the Reserve window open. On an 844x390 phone the window fills
  // the screen, and Tim fits over its title, clear of the hint that says how a
  // card comes out ("Long-press a card for actions"), only with two rows of
  // words. Measured there: 100 characters of these lines made two rows, 102
  // made three.
  it('fit two rows on a phone while the Reserve window is open', () => {
    for (const id of ['t1-reserve', 't3-search', 't5-search-after-staff', 't5-search-after-stones']) {
      for (const line of linesOf(doStep(id))) expect(line.length, `${id}: ${line}`).toBeLessThanOrEqual(100);
    }
    // Turn 1's refusals for a card taken out of the Reserve: the window stays open while they're said.
    for (const id of ['t1-to-battle', 't1-attack', 't1-enhance']) {
      const refusals = (doStep(id).notThisCard ?? []).filter((n) => n.card.seat === LEARNER && [STAFF, STONES, 'Abishai', 'Shields of Gold'].includes(n.card.name));
      expect(refusals, id).toHaveLength(4);
      for (const n of refusals) expect(n.line.length, `${id}: ${n.line}`).toBeLessThanOrEqual(100);
    }
  });

  it('talk like a person: contractions, never "cannot" or "do not"', () => {
    const cardText = cards.map((c) => c.ability).filter((a) => a !== '');
    for (const s of steps) {
      for (const line of linesOf(s)) {
        const spoken = cardText.reduce((l, a) => l.replace(a, ''), line);
        expect(spoken, s.id).not.toMatch(/\b(cannot|can not|do not|does not|did not|is not|are not|will not|would not|need not|you are|it is|they are|let us)\b/i);
      }
    }
  });

  it('never say immune, ignore, "held him", or that an ability is used up', () => {
    for (const line of all) {
      expect(line).not.toMatch(/immun|ignor/i);
      expect(line).not.toMatch(/held (him|them)/i);
      expect(line).not.toMatch(/so say so|it will keep|go with the battle/i);
      expect(line).not.toMatch(/used up|job is done|spent/i);
      expect(line).not.toMatch(/right.click/i);
    }
  });

  it('name the outcome, not the gesture, even for a card taken out of the Reserve window', () => {
    // Tim's own words, which name the gesture (12/09). His lines win over the
    // rule; Help for David's draw asks for the button in each of its lines.
    const TIMS_OWN = ['You can look through it any time. Have a look by clicking it.'];
    const DRAW = /\. Press the Draw button\.$/;
    for (const line of linesOf(doStep('t1-draw'))) expect(line).toMatch(DRAW);
    // A phone can't drag a card out of the window: the window's own hint says how.
    for (const s of steps) {
      for (const line of linesOf(s)) {
        if (TIMS_OWN.includes(line) || (s.id === 't1-draw' && DRAW.test(line))) continue;
        expect(line, s.id).not.toMatch(/\b(drop|click|tap|press|swipe|hover)/i);
        expect(line, s.id).not.toMatch(/\bdrag(?!on)/i);
      }
    }
    expect(doStep('t3-search').bubble.text).toBe('Open your Reserve and pick a card. Put it in your hand.');
  });

  it('write his name as one word', () => {
    expect(all.some((line) => line.includes('BaboonyTim'))).toBe(true);
    for (const line of all) {
      expect(line.replace(/BaboonyTim/g, ''), line).not.toMatch(/baboony/i);
      expect(line, line).not.toMatch(/\bTim\b/);
    }
  });

  it('show a card the line names in the preview whenever they name one', () => {
    const names = [...new Set(cards.filter((c) => c.type !== 'Lost Soul').map((c) => c.name))];
    const shortNames = ['Keepers', 'Archelaus', 'Raiders', 'Governors', 'Outpost', 'Altar', 'Ark', 'Fleece', 'Staff', 'Stones', 'Shields'];
    // A card is named by its full name, or by a short name it contains.
    const isNamed = (line: string, card: string) =>
      line.includes(card) || shortNames.some((n) => line.includes(n) && card.includes(n));
    let naming = 0;
    for (const s of steps) {
      if (s.kind === 'complete') continue;
      const lines = s.kind === 'do'
        ? [
          s.bubble,
          ...[...s.notThatOne, ...(s.phaseRefusal ? [s.phaseRefusal] : [])]
            .map((t) => ({ ...s.bubble, text: t, preview: s.refusalPreview ?? s.bubble.preview })),
          ...(s.notThisCard ?? []).map((n) => ({ ...s.bubble, text: n.line, preview: n.preview ?? s.bubble.preview })),
        ]
        : bubblesOf(s);
      for (const b of lines) {
        if (![...names, ...shortNames].some((n) => b.text.includes(n))) continue;
        naming++;
        const shown = b.preview ?? (b.pointAt?.kind === 'card' || b.pointAt?.kind === 'windowCard' ? b.pointAt.card : undefined);
        expect(shown, `${s.id}: ${b.text}`).toBeDefined();
        expect(isNamed(b.text, shown!.name), `${s.id}: ${b.text} (shows ${shown!.name})`).toBe(true);
      }
    }
    expect(naming).toBeGreaterThan(40);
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

  // He hops at the first happy line after the learner's move (`cheersAt`).
  // Never where the learner is losing a soul, nor when the opponent blocks or
  // plays a card; the block that holds still gets one.
  it('never has him hop on a route that costs a soul, or at the opponent\'s block', () => {
    const hopped = lesson.steps.flatMap((s, i) =>
      (cheersAt(lesson, { ...startProgress(), stepIndex: i, routes: s.route ? { [s.route.branch]: s.route.id } : {} }) ? [s.id] : []));
    const losing = lesson.steps.filter((s) => s.route && ['t2-block', 't4-block'].includes(s.route.branch) && s.route.id !== 'keepers').map((s) => s.id);
    expect(losing).toHaveLength(16);
    expect(hopped.filter((id) => losing.includes(id))).toEqual([]);
    for (const id of ['t1-block', 't2-attack', 't2-outpost', 't3-block', 't3-outpost', 't4-altar', 't4-attack', 't5-block-goliath', 't5-block-lahmi']) expect(hopped, id).not.toContain(id);
    for (const id of ['t2-keepers-held', 't3-upkeep-triggers', 't5-rescue-last']) expect(hopped, id).toContain(id);
  });

  // The attack steps say what to do next, and point where the attacker goes
  // (Tim, 12/09: pointed at their souls, BaboonyTim sat at the top of the
  // table). A soul at stake is in the preview. Pointed at the whole battle
  // zone he still sat at the top, so the line is said at the zone itself.
  it('ask for an attacker in the same words every turn, pointing at the battle zone and said there', () => {
    for (const id of ['t1-attack', 't3-attack', 't5-attack']) {
      const attack = doStep(id);
      expect(attack.bubble.text, id).toBe('Put one of your Heroes into battle to attack.');
      expect(attack.notThatOne[0], id).toBe('Put one of your Heroes into battle to attack.');
      expect(attack.bubble.pointAt, id).toEqual({ kind: 'zone', zone: 'battle', seat: LEARNER });
      expect(attack.bubble.place, id).toBe('battle');
      expect(card(attack.bubble.preview!.name).type, id).toBe('Lost Soul');
      expect(attack.bubble.preview!.seat, id).toBe(OPPONENT);
    }
  });

  // Bubble.place is lesson 7's own: every other line, here and in lessons 1
  // to 6, sits where it always has.
  it('give a line its own place only at the attack steps, in no other lesson', () => {
    const bubblesOf = (step: Step): Bubble[] =>
      step.kind === 'say' ? step.bubbles
        : step.kind === 'do' || step.kind === 'complete' ? [step.bubble]
        : step.kind === 'opponent' && step.bubble ? [step.bubble]
        : [];
    const placed = LESSONS.flatMap(({ lesson: l }) =>
      [...l.steps.flatMap((s) => bubblesOf(s).filter((b) => b.place).map(() => `${l.id}/${s.id}`)), ...(l.stopped.place ? [`${l.id}/stopped`] : [])]);
    expect(placed).toEqual(['fortresses/t1-attack', 'fortresses/t3-attack', 'fortresses/t5-attack']);
  });

  it("read out a card's own words exactly", () => {
    const read: Array<[string, string]> = [
      ['t1-hands', ability(HELP)],
      ['t3-staff-play', ability(STAFF)],
      ['t3-stones-play', ability(STONES)],
      ['t5-fleece-up', ability(DEDICATED)],
      ['t5-fleece-soul', ability('Wool Fleece')],
      ['t5-son-of-god', ability('Son of God')],
      ['t5-new-jerusalem', ability('New Jerusalem')],
    ];
    for (const [id, words] of read) expect(text(id), id).toContain(`: ${words}`);
  });

  it('say the lines the spec gives, word for word where they fit', () => {
    expect(text('welcome')).toContain('From here on we play to five Lost Souls, like a real game.');
    expect(text('t1-reserve-pile')).toBe("See that pile? That's your Reserve: up to 10 cards you set aside before the game. Only a card's ability can take a card out of it.");
    expect(text('t1-reserve')).toBe('You can look through it any time. Have a look by clicking it.');
    // Tim's words (12/09), split across a line to read and the line that asks.
    expect(text('t1-storehouse-intro')).toBe(`Storehouse is a Fortress ${LINE_ICONS.goodFortress.char}, a card type we haven't seen yet. Fortresses can be played in your Preparation or Discard phases.`);
    expect(text('t1-storehouse')).toBe('They stay in play and keep working, turn after turn. Play Storehouse to your territory.');
    expect(doStep('t1-storehouse').notThatOne[0]).toBe('Play Storehouse to your territory.');
    expect(text('t1-fortress')).toBe("A Fortress has no brigade, and it can be good or evil. This one's good. It searches your Reserve at the start of your Upkeep. We'll have to wait until your next Upkeep phase to use this effect.");
    expect(text('t1-ark-intro')).toBe(`The Ark of the Covenant is an Artifact ${LINE_ICONS.artifact.char}, another new card type. Artifacts can be played face down in Preparation or Discard.`);
    expect(text('t1-ark')).toBe('They do nothing until you turn them face up. Play the Ark to your territory.');
    expect(text('t1-ark-up')).toBe('Turn it face up to activate it. You can activate one Artifact a turn, in your Preparation phase.');
    expect(text('t1-draw')).toBe('Help for David says draw 1. Press the Draw button.');
    expect(text('t1-numbers')).toBe("Philistine Raiders are 7 / 6, and their strength 7 beats Joab's toughness 6 or Asahel's 5. It's your move.");
    expect(text('t1-ark-active')).toBe("Now it prevents the ability of every character in battle, until it's face down again.");
    expect(text('t1-prevented')).toBe("Philistine Raiders may discard a good card in a territory. That could've been your Storehouse.");
    expect(text('t1-ark-prevents')).toBe('Your Ark prevented it.');
    // Tim's words (12/09), on both turns Archelaus can block.
    expect(text('t2-archelaus-prevented')).toBe('You blocked with Archelaus, but your own Ark prevented his special ability.');
    expect(text('t2-archelaus-off')).toBe("That sweet sweet protection ability isn't going to help you this battle! Moses' strength 10 beats Archelaus's toughness 10, and his strength 9 can't beat Moses' toughness 10.");
    expect(text('t1-hands')).toBe("Before you play anything, count the hands: they hold seven cards, and you hold five at most. That's called hand advantage, and right now it's theirs. Now read Help for David: If your opponent has hand advantage, draw 1. They do, so you'll draw.");
    expect(text('t2-ark')).toBe("Your Ark is still face up, and it prevents every character's ability in battle. Yours too.");
    expect(text('t2-fortress')).toBe(`They just played an evil Fortress ${LINE_ICONS.evilFortress.char}. Let's take a look at it! They played it after the battle. A Fortress can go down in Preparation or in Discard.`);
    expect(text('t3-storehouse')).toBe("Storehouse's turn: at the start of your Upkeep, you search your Reserve for a good card. Look at their Outpost first. It can bring a Philistine out of their Reserve in the middle of a battle. You can't see their Reserve. So take something that can remove a character.");
    // Tim's words (12/09), in place of a line about the hands catching up.
    expect(text('t3-upkeep-triggers')).toBe('Upkeep triggers can be very powerful, but also easy to forget. It takes some time to remember them consistently!');
    expect(text('t3-fleece')).toBe('Wool Fleece is another Artifact, and only one can be face up. Put it in your territory: it lands face down by your Ark.');
    expect(text('t3-why')).toBe("Philistine Governors, a 2 / 4, can't stop your Hero. Why would they block with that?");
    expect(text('t3-initiative')).toBe("You're winning, so they have initiative. That's what their Outpost was waiting for.");
    expect(text('t3-outpost')).toBe('They discarded the Outpost, and Goliath came out of their Reserve.');
    expect(text('t3-staff-bounce')).toBe('Putting the Staff in your Reserve is its cost. Now Goliath goes back to their hand.');
    expect(text('t3-staff-cost')).toBe("Goliath's back in their hand. But your Staff is back in your Reserve, and Storehouse can find it again next turn.");
    // The Stones are a weapon: a warrior keeps them, Hushai doesn't (Tim, 12/09).
    expect(text('t3-stones-kept-joab')).toBe(`Goliath's gone for good. Joab's a warrior ${WARRIOR}, so he took Five Smooth Stones home with him.`);
    expect(text('t3-stones-kept-asahel')).toBe(`Goliath's gone for good. Asahel's a warrior ${WARRIOR}, so he took Five Smooth Stones home with him.`);
    expect(text('t3-stones-lost')).toBe(`Goliath's gone for good. So are your Stones: Hushai isn't a warrior ${WARRIOR}, so he can't keep a weapon ${WEAPON}.`);
    expect(text('t5-stones-again')).toBe("Your Hero carried Five Smooth Stones into battle, so its ability happens again. But nobody's blocked yet, so there's no evil card in battle to discard.");
    expect(text('t4-stays')).toBe("Moses can't beat Prison Keepers, and your opponent can see them waiting in your territory. So they don't attack this turn.");
    expect(text('t4-altar')).toBe("That's an Artifact of theirs: Altar of Dagon. Turned face up, it takes a black card from their Reserve.");
    // Turn 4's Moses comes only after turn 2's, so its could-have-blocked line says it as a second time.
    expect(text('t2-archelaus-keepers')).toBe("Prison Keepers' toughness 12 could have blocked Moses' strength 10.");
    expect(text('t2-none-keepers')).toBe(text('t2-archelaus-keepers'));
    expect(text('t4-archelaus-keepers')).toBe("Prison Keepers could've blocked Moses this time too: his strength 10 can't beat toughness 12.");
    expect(text('t4-none-keepers')).toBe(text('t4-archelaus-keepers'));
    expect(text('t4-shown')).toBe('They have to show you what they take. Read him: he negates enhancements.');
    expect(text('t5-start')).toContain("New Jerusalem copies the last good Dominant you played this phase. Right after Son of God, that's a second soul.");
    expect(text('t5-search-after-staff')).toBe("Goliath's in their hand, and now Ishbibenob too. What will you take?");
    expect(text('t5-search-after-stones')).toBe("They took Ishbibenob. What's left in your Reserve that can remove a blocker?");
    expect(text('t5-plan')).toBe("You need three more souls: this battle, Son of God and New Jerusalem. Their Land of Bondage holds two. Wool Fleece could bring out a third. But turn it face up now and your Ark goes face down. And Ishbibenob negates enhancements unless your Ark prevents him. Dedicated to the Lord activates an Artifact mid-battle. So which one do you want face up when they block?");
    expect(text('t5-lahmi')).toBe('Lahmi takes a weapon from their deck. Your Ark prevented that.');
    // The order's reason, on the main path and not only in the refusals.
    expect(text('t5-dedicated')).toBe("Play Dedicated to the Lord on your Hero now, while you're losing. Once you're winning, you can't play an enhancement.");
    expect(text('t5-kept-back')).toBe("They kept Ishbibenob back. With your Ark up, his ability would've been prevented. Their blocker's in, and they can't change it. Your Ark has done its job.");
    expect(text('t5-ark-down')).toBe('Only one Artifact is active at a time, so the Ark went face down.');
    expect(text('t5-fleece-soul')).toBe('Wool Fleece says: Play a Lost Soul from a deck. One comes out of their deck, into their Land of Bondage.');
    expect(text('t5-three')).toBe('Three souls over there: one for this battle, one for Son of God, one for New Jerusalem.');
    expect(text('outro')).toContain('Next lesson: Picking your fight.');
  });

  it('give the refusals the spec asks for, each where it can come up', () => {
    const KEEP_SON = 'Keep Son of God for the end, with New Jerusalem right behind it.';
    // A card taken out of the Reserve when nothing lets it out.
    for (const name of [STAFF, STONES, 'Abishai', 'Shields of Gold']) {
      expect(own('t1-reserve', name), name).toMatch(/^A card only leaves your Reserve when a card's ability takes it\./);
    }
    // Reached for later on turn 1: the Reserve's rule, then the step's own instruction.
    const turn1 = [
      ['t1-to-battle', 'Go on to Battle.'],
      ['t1-attack', 'Attack with Joab or Asahel.'],
      ['t1-enhance', 'Play Help for David.'],
    ];
    for (const [id, then] of turn1) {
      expect(own(id, 'Abishai'), id).toBe(`Abishai's in your Reserve, and only a card's ability can take him out. ${then}`);
      for (const name of [STAFF, STONES, 'Shields of Gold']) {
        expect(own(id, name), `${id} ${name}`).toBe(`Only a card's ability can take ${name} out of your Reserve. ${then}`);
      }
    }
    // Storehouse's search, turn 3.
    expect(own('t3-search', 'Abishai')).toBe("Abishai's a big Hero, but you can't see who's coming. Take a card that can remove a character.");
    expect(own('t3-search', 'Shields of Gold')).toBe('Shields of Gold adds numbers. You want a card that can remove whoever their Outpost brings.');
    // And turn 5, checked against cards the learner has seen.
    expect(own('t5-search-after-staff', 'Abishai')).toBe("Abishai's strength 8 can't beat Goliath's toughness 12 or Ishbibenob's 10. Take the Staff or Stones.");
    // Lahmi blocks on this route, and the learner hasn't seen him yet.
    expect(own('t5-search-after-stones', 'Abishai')).toBe("Abishai's strength 8 can't beat Ishbibenob's toughness 10. Take David's Staff.");
    expect(own('t5-search-after-stones', 'Abishai')).not.toContain('Lahmi');
    // A flip the turn doesn't want, and what it would do (Tim, 12/09). The
    // Outpost's line has come first: it says what can come out of their Reserve.
    const KEEP_ARK_3 = "Turn your Ark face down and whoever comes out of their Reserve isn't prevented. Keep it up.";
    expect(own('t3-to-battle', 'Ark of the Covenant')).toBe(KEEP_ARK_3);
    // While the Fleece is still to go down, the Ark's line says where it goes
    // (Tim, 12/09, clicked the Ark there and was told only to keep it up).
    expect(own('t3-fleece', 'Ark of the Covenant')).toBe('Leave your Ark alone. Put Wool Fleece in your territory, and it lands face down beside it.');
    expect(own('t3-to-battle', 'Wool Fleece')).toBe("Turn the Fleece up and your Ark goes face down, so whoever comes out of their Reserve isn't prevented. Keep the Ark up.");
    expect(text('t3-storehouse')).toContain('It can bring a Philistine out of their Reserve');
    expect(ids.indexOf('t3-storehouse')).toBeLessThan(ids.indexOf('t3-fleece'));
    const KEEP_ARK_5 = 'Ishbibenob negates enhancements, and your Ark is what stops him. Keep it up for now.';
    expect(own('t5-to-battle', 'Ark of the Covenant')).toBe(KEEP_ARK_5);
    expect(own('t5-to-battle', 'Wool Fleece')).toBe(KEEP_ARK_5);
    // Five Smooth Stones aimed at the Governors.
    expect(own('t3-stones-discard', 'Philistine Governors', OPPONENT)).toBe("Goliath's the one winning them this battle. Discard him.");
    // Removing the blocker before Dedicated to the Lord, then before the Fleece is up.
    const DEDICATED_FIRST = "Remove him and you're winning, and the winning player can't play an enhancement. Play Dedicated to the Lord first.";
    const FLEECE_FIRST = "Remove him and you're winning, and the winning player can't play an enhancement. Turn the Fleece up first.";
    for (const [id, line] of [['t5-dedicated', DEDICATED_FIRST], ['t5-fleece-up', FLEECE_FIRST]]) {
      expect(own(id, STAFF), id).toBe(line);
      expect(own(id, STONES), id).toBe(line);
    }
    // Son of God: kept all game, and not while turn 5's battle is open.
    const FINISH = 'Finish the battle first. New Jerusalem only copies a Dominant played in the same phase.';
    for (const s of lesson.steps) {
      if (s.kind !== 'do' || ids.indexOf(s.id) >= ids.indexOf('t5-son-of-god')) continue;
      const line = own(s.id, 'Son of God');
      if (line === undefined) continue;
      const inLastBattle = ids.indexOf(s.id) > ids.indexOf('t5-attack');
      expect(line, s.id).toBe(inLastBattle ? FINISH : KEEP_SON);
    }
    for (const id of ['t1-to-battle', 't1-attack', 't1-enhance', 't2-blocker', 't3-to-battle', 't3-attack', 't5-to-battle', 't5-attack']) expect(own(id, 'Son of God'), id).toBe(KEEP_SON);
    for (const id of ['t5-dedicated', 't5-fleece-up', 't5-win']) expect(own(id, 'Son of God'), id).toBe(FINISH);
    expect(own('t5-son-of-god', 'New Jerusalem')).toBe("New Jerusalem copies a Dominant you've already played. Son of God goes first.");
    // Evil Characters stay in hand on turn 1 (lesson 6's lines): turn 2's block is the surprise.
    for (const id of ['t1-to-battle', 't1-end-turn']) {
      expect(own(id, 'Prison Keepers'), id).toBe("Keep them in your hand, where your opponent can't see them coming.");
      expect(own(id, 'Herod Archelaus'), id).toBe("Keep him in your hand, where they can't see him coming.");
    }
    // From turn 3 they may go down, so no step refuses them with that line.
    for (const id of ['t3-to-battle', 't3-end-turn', 't5-to-battle']) {
      expect(own(id, 'Prison Keepers'), id).toBeUndefined();
      expect(own(id, 'Herod Archelaus'), id).toBeUndefined();
    }
  });
});
