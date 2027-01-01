import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { LESSON_ABILITY_CARDS, PRINTED_NAMESAKES } from '@/app/learn/lessons/lessonAbilityCards';
import { planSpeech } from '../../../components/baboonyTimMotion';
import { flattenExpectations } from '../../../runner/expectations';
import { scriptAt } from '../../../runner/lessonRunner';
import { readingTimeMs } from '../../../runner/opponentPacing';
import { LINE_ICONS, type Bubble, type CardRef, type LessonTarget, type Step } from '../../types';
import { ALL_LESSON_CARDS, SLING, THE_ARK_IS_TAKEN, toDeckData } from '../../cards';
import { COURSE } from '../../registry';
import { protectLesson as lesson } from '../lesson';

const LEARNER = lesson.learnerSeat;
const OPPONENT = LEARNER === 0 ? 1 : 0;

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

const ids = lesson.steps.map((s) => s.id);
const step = (id: string) => lesson.steps.find((s) => s.id === id)!;
const text = (id: string) => bubblesOf(step(id)).map((b) => b.text).join(' ');
const doStep = (id: string) => {
  const s = step(id);
  if (s.kind !== 'do') throw new Error(`${id} is a do step`);
  return s;
};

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
  // Every card an expectation names, inside anyOf, allOf and not as well.
  const expectations = s.kind === 'do' ? s.expect : s.kind === 'branch' ? s.routes.map((r) => r.when) : [];
  for (const e of expectations.flatMap(flattenExpectations)) {
    if (e.type === 'cardInZone' || e.type === 'cardInBattle' || e.type === 'note') refs.push(e.card);
  }
  if (s.kind === 'do') {
    for (const m of s.allow.moves ?? []) refs.push(m.card);
    for (const m of s.allow.menu ?? []) refs.push(m.card);
    refs.push(...(s.allow.souls ?? []));
    for (const n of s.notThisCard ?? []) refs.push(n.card);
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
const inBattle = (name: string) => ({ type: 'cardInBattle', card: mine(name), side: LEARNER });
/** The steps of one route, in order. */
const routeOf = (branch: string, id: string) => lesson.steps.filter((s) => s.route?.branch === branch && s.route.id === id).map((s) => s.id);

describe('Protect lesson: its cards', () => {
  it('are teaching cards, each with its own name', () => {
    for (const c of cards) expect(ALL_LESSON_CARDS, c.name).toContain(c);
    // Son of God is the one name printed twice in the set; this lesson deals one printing.
    for (const deck of decks) expect(new Set(deck.map((c) => c.name)).size).toBe(deck.length);
  });

  // The card data is generated from the Forge, so an edit there can change a
  // number or a word under a line BaboonyTim says.
  it('still have the numbers he compares', () => {
    const numbers = (name: string) => `${card(name).strength}/${card(name).toughness}`;
    expect(numbers('Joab')).toBe('6/6');
    expect(numbers('Sibbechai')).toBe('6/6');
    expect(numbers('Pharaoh, Hard Hearted')).toBe('6/6');
    expect(numbers('Loyalty of Jonathan')).toBe('2/2');
    expect(numbers('Royal Parade')).toBe('3/3');
    expect(numbers('Prison Keepers')).toBe('6/12');
    expect(numbers('Roman Spearman')).toBe('5/5');
    expect(numbers('Caleb')).toBe('8/8');
    expect(numbers('Hands Held Up')).toBe('3/3');
    // Turn 3: 6 / 6 against the Charioteers' 6 / 8; Royal Parade makes 9 / 9,
    // and Make Bricks 8 / 12; Bravery first makes 13 / 6, then Royal Parade 16 / 9.
    expect(numbers('Egyptian Charioteers')).toBe('6/8');
    expect(numbers('Make Bricks')).toBe('2/4');
    expect(numbers('Bravery of David')).toBe('7/0');
    // Turn 4: Moses 10 / 10, and 13 / 13 with Hands Held Up.
    expect(numbers('Moses')).toBe('10/10');
    expect(numbers('Herod Archelaus')).toBe('9/10');
    expect(numbers('Herod Agrippa')).toBe('11/9');
    // Turn 5: the Charioteers with their Sword are 9 / 10.
    expect(numbers('Philistine Charioteers')).toBe('6/8');
    expect(numbers("Ishbibenob's Sword")).toBe('3/2');
    // Gideon with Strength is 10 / 10 against them, a 6 / 6 with Stones discards them.
    expect(numbers('Gideon')).toBe('6/6');
    expect(numbers('Strength')).toBe('4/4');
    expect(numbers('Five Smooth Stones')).toBe('2/0');
    for (const name of ['Joab', 'Sibbechai', 'Loyalty of Jonathan', 'Royal Parade', 'Bravery of David', 'Five Smooth Stones']) {
      expect(card(name).brigade, name).toBe('Purple');
    }
    // Strength waits all game for a gold Hero: Gideon, on turn 5 (Tim, 12/03).
    expect(card('Gideon')).toMatchObject({ type: 'Hero', brigade: 'Good Gold' });
    expect(card('Strength').brigade).toBe('Good Gold');
    for (const name of ['Loyalty of Jonathan', 'Royal Parade', 'Bravery of David', 'Five Smooth Stones', 'Strength']) expect(card(name).type, name).toBe('GE');
    for (const name of ['Prison Keepers', 'Roman Spearman', 'Herod Archelaus', 'Herod Agrippa']) {
      expect(card(name).type, name).toBe('Evil Character');
      expect(card(name).brigade, name).toBe('Gray');
    }
    // Make Bricks is pale green like the Egyptian Charioteers it is played on,
    // and doesn't match the black Philistine Charioteers on turn 5.
    expect(card('Make Bricks')).toMatchObject({ type: 'EE', brigade: 'Pale Green' });
    expect(card('Egyptian Charioteers').brigade).toBe('Pale Green');
    expect(card('Philistine Charioteers').brigade).toBe('Black');
    expect(card("Ishbibenob's Sword")).toMatchObject({ type: 'EE', brigade: 'Black' });
    expect(card('Philistine Charioteers').type).toBe('Evil Character');
    // Christian Martyr is an evil Dominant: harm, which Bravery would stop.
    expect(card('Christian Martyr')).toMatchObject({ type: 'Dominant', alignment: 'Evil' });
    // Turn 5's negate war. Their 0 / 3 (Tim, 12/03) leaves Gideon 6 / 6 against
    // 9 / 13 once it discards Strength. Sling, gold and purple, goes on any of
    // the three Heroes; it discards their card, 0 / 3 and all: 14 / 12 against 9 / 10.
    expect(THE_ARK_IS_TAKEN).toMatchObject({ type: 'EE', brigade: 'Black', strength: '0', toughness: '3' });
    expect(SLING).toMatchObject({ type: 'GE', brigade: 'Good Gold/Purple', strength: '4', toughness: '2' });
  });

  it('still say the words he reads out', () => {
    expect(ability('Pharaoh, Hard Hearted')).toBe('Protected from lone heroes.');
    expect(ability('Sibbechai')).toBe('Protected from giants.');
    expect(ability('Loyalty of Jonathan')).toBe('Hero may band to a purple hero.');
    expect(ability('Son of God')).toBe('Negate and rescue a Lost Soul.');
    expect(card('Son of God').key).toBe('son-of-god-negate');
    expect(card('Son of God').type).toBe('Dominant');
    expect(ability('Herod Archelaus')).toBe('Protected from lone heroes.');
    expect(ability('Herod Agrippa')).toBe('While more than one Hero is in battle, protect this card from Heroes.');
    expect(ability('Bravery of David')).toBe('Protect your Heroes from harm until end of turn.');
    expect(ability('Make Bricks')).toBe('Underdeck a hero. Cannot be prevented.');
    expect(ability('Egyptian Charioteers')).toBe('While an Evil Weapon is in battle, protect this character from harm.');
    expect(ability('Philistine Charioteers')).toBe('While an evil weapon is in battle, protect this character from harm.');
    expect(ability('Five Smooth Stones')).toBe('Discard an evil card in battle. Regardless of protect abilities.');
    expect(ability('Christian Martyr')).toBe('Discard a Hero.');
    expect(THE_ARK_IS_TAKEN.ability).toBe('Negate and discard a Good Enhancement.');
    expect(SLING.ability).toBe('Negate and discard an Evil Enhancement.');
    // The battles he explains by the numbers alone. No Hero of theirs can band (turn 4).
    for (const name of [
      'Joab', 'Gideon', 'Royal Parade', 'Strength', 'Prison Keepers', 'Roman Spearman', 'Caleb', 'Moses', 'Hands Held Up',
      "Ishbibenob's Sword", 'Aaron', 'Bezalel', 'Miriam', 'Aholiab', 'Jochebed',
    ]) {
      expect(ability(name), name).toBe('');
    }
  });

  it('have no right-click abilities registered under their names', () => {
    for (const c of cards) {
      if (LESSON_ABILITY_CARDS.includes(c.name) || PRINTED_NAMESAKES.includes(c.name)) continue;
      expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
    }
  });

  // The site owner's cast: no red and no evil gold. The learner plays purple
  // mighty men and blocks with gray, and Gideon, a gold Judge, comes on turn 5
  // for Strength (Tim, 12/03); the opponent keeps its White Heroes.
  it('keep the cast: purple Heroes, Gideon, and gray blockers for you, White Heroes for them', () => {
    for (const c of cards) {
      expect(c.brigade, c.name).not.toMatch(/red/i);
      expect(c.brigade, c.name).not.toBe('Evil Gold');
    }
    for (const c of decks[LEARNER].filter((x) => x.type === 'Hero')) expect(c.brigade, c.name).toBe(c.name === 'Gideon' ? 'Good Gold' : 'Purple');
    for (const c of decks[LEARNER].filter((x) => x.type === 'Evil Character')) expect(c.brigade, c.name).toBe('Gray');
    for (const c of decks[OPPONENT].filter((x) => x.type === 'Hero' || x.type === 'GE')) expect(c.brigade, c.name).toBe('White');
  });
});

describe('Protect lesson: the decks', () => {
  it('hold the Lost Souls the game needs', () => {
    // Two for the learner, so each of their opponent's turns can cost one.
    expect(decks[LEARNER].filter((c) => c.type === 'Lost Soul').map((c) => c.name)).toEqual([soul('Prisoner'), soul('Captive')]);
    // One at the start of turns 1 and 3, two at the start of turn 5.
    expect(decks[OPPONENT].filter((c) => c.type === 'Lost Soul').map((c) => c.name)).toEqual([soul('Lost Boy'), soul('Shepherds'), soul('Widow'), soul('Shut Door')]);
  });

  it('deal eight cards to each hand, the ones the first two turns need', () => {
    expect(lesson.seats.map((s) => s.handSize)).toEqual([8, 8]);
    const dealt = (seat: 0 | 1) => decks[seat].filter((c) => c.type !== 'Lost Soul').slice(0, 8).map((c) => c.name);
    // Strength, gold, waits in hand all game for Gideon. Sling comes in the
    // turn 5 draw: in hand on turn 3, it would answer Make Bricks in Special
    // Initiative.
    expect(dealt(LEARNER)).toEqual(['Joab', 'Sibbechai', 'Loyalty of Jonathan', 'Royal Parade', 'Prison Keepers', 'Roman Spearman', 'Son of God', 'Strength']);
    expect(dealt(OPPONENT)).toEqual(['Pharaoh, Hard Hearted', 'Caleb', 'Hands Held Up', 'Aaron', 'Bezalel', 'Miriam', 'Aholiab', 'Jochebed']);
    // The souls come up before the eighth card, so they land in the Land of Bondage.
    expect(decks[LEARNER].slice(0, 2).every((c) => c.type === 'Lost Soul')).toBe(true);
    expect(decks[OPPONENT][0].type).toBe('Lost Soul');
  });

  // The whole game's draws, so the next part of the script only adds steps.
  it('draw what each turn needs, on every turn of the game', () => {
    const deckAt = (id: string, seat: 0 | 1) => scriptAt(lesson, ids.indexOf(id)).decks[seat].map((c) => c.name);
    // Turn 2: the Egyptian Charioteers and Make Bricks, with a soul among them.
    // The Ark Is Taken waits in their hand for turn 5: black, it can't go on the pale green Egyptian Charioteers.
    expect(deckAt('t1-end-turn', OPPONENT).slice(0, 4)).toEqual(['Egyptian Charioteers', soul('Shepherds'), 'Make Bricks', 'The Ark Is Taken']);
    // Turn 3: Bravery of David and the two Herods.
    expect(deckAt('t2-end', LEARNER).slice(0, 3)).toEqual(['Bravery of David', 'Herod Archelaus', 'Herod Agrippa']);
    // Turn 4: Moses, the Philistine Charioteers and their Sword, with two souls among them.
    expect(deckAt('t2-prepares', OPPONENT).slice(0, 5)).toEqual([soul('Widow'), 'Moses', soul('Shut Door'), 'Philistine Charioteers', "Ishbibenob's Sword"]);
    // Turn 5: Gideon, Five Smooth Stones and Sling.
    const learnerAfterTurn3 = deckAt('t2-end', LEARNER).slice(3);
    expect(learnerAfterTurn3.slice(0, 3)).toEqual(['Gideon', 'Five Smooth Stones', 'Sling']);
    // Never drawn. Christian Martyr is there for turn 3's preview.
    expect(learnerAfterTurn3.slice(3)).toEqual(['Hushai', 'Eleazar', 'Benaiah']);
    expect(deckAt('t2-prepares', OPPONENT).slice(5)).toEqual(['Christian Martyr', 'Joshua', 'Zipporah']);
  });

  it('turn into the deck JSON the game server deals from, in dealt order, within its caps', () => {
    expect(lesson.id.length).toBeLessThanOrEqual(40);
    lesson.seats.forEach((seat) => {
      const data = toDeckData(seat.deck);
      const rows = JSON.parse(data);
      expect(rows.map((r: { cardName: string }) => r.cardName)).toEqual(seat.deck.map((c) => c.name));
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

describe('Protect lesson: the steps', () => {
  it('have unique ids and end on the completion screen', () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(lesson.steps.filter((s) => s.kind === 'complete')).toHaveLength(1);
    expect(lesson.steps[lesson.steps.length - 1].kind).toBe('complete');
  });

  it('are the sixth place in the course, playable from /learn, about fifteen minutes', () => {
    expect(COURSE[5]).toMatchObject({ lesson, title: 'Protect', minutes: 15, level: 'intermediate' });
  });

  it('are the learner going first, running their own phases, with the refusal lines for the phase bar', () => {
    expect(lesson.id).toBe('protect');
    expect(lesson.learnerSeat).toBe(0);
    expect(lesson.firstSeat).toBe(0);
    expect(lesson.learnerRunsPhases).toBe(true);
    expect(lesson.phaseRefusals).toEqual({
      back: 'A turn only moves forward.',
      skip: 'Battle comes before Discard. Go on to Battle.',
      notNow: 'Finish the battle first.',
    });
  });

  it("refer only to cards in that seat's deck, inside allOf, not and a branch's routes as well", () => {
    for (const s of lesson.steps) {
      for (const ref of refsOf(s)) {
        expect(decks[ref.seat].some((c) => c.name === ref.name), `${s.id}: ${ref.name} (seat ${ref.seat})`).toBe(true);
      }
    }
  });

  // A guided step allows one thing. A choice allows each of its moves, and
  // the script goes the same way after any of them (or a branch picks a route).
  it('allow one thing in a guided do step, and exactly the listed moves in a choice', () => {
    const shutDoor = soul('Shut Door');
    const CHOICES: Record<string, string[]> = {
      't1-to-battle': ['card 0:Joab', 'card 0:Sibbechai', 'phase battle'],
      't1-attack': ['card 0:Joab', 'card 0:Sibbechai'],
      't1-enhance': ['card 0:Loyalty of Jonathan', 'card 0:Royal Parade'],
      // Both are named, but one of them is in battle already: the other joins.
      't1-band': ['card 0:Joab', 'card 0:Sibbechai'],
      't2-blocker': ['card 0:Prison Keepers', 'card 0:Roman Spearman', 'battle-lost'],
      't3-attack': ['card 0:Joab', 'card 0:Sibbechai'],
      // Bravery first: the test learner's first move is the right one.
      't3-enhance': ['card 0:Bravery of David', 'card 0:Royal Parade'],
      // Royal Parade wins it; Your init lets both fall by mutual destruction (Tim, 12/03).
      't3-parade': ['card 0:Royal Parade', 'pass-initiative'],
      // Special Initiative with nothing that interrupts or negates: Next is the only way on.
      't3-special-joab': [],
      't3-special-sibbechai': [],
      // Archelaus first, for the same reason.
      't4-blocker': ['card 0:Herod Archelaus', 'card 0:Herod Agrippa', 'card 0:Prison Keepers', 'card 0:Roman Spearman', 'battle-lost'],
      't5-to-battle': ['card 0:Gideon', 'phase battle'],
      't5-attack': ['card 0:Joab', 'card 0:Sibbechai', 'card 0:Gideon'],
      // The soul is moved, or rescued from its menu: the same thing two ways.
      't5-rescue': [`card 1:${shutDoor}`, `menu 1:${shutDoor}`],
    };
    for (const s of lesson.steps) {
      if (s.kind !== 'do') continue;
      if (CHOICES[s.id]) expect(thingsOf(s), s.id).toEqual(CHOICES[s.id]);
      else expect(thingsOf(s).length, s.id).toBe(1);
      expect(s.expect.length, s.id).toBeGreaterThan(0);
    }
    expect(Object.keys(CHOICES).every((id) => ids.includes(id))).toBe(true);
    // A step that allows nothing is one the learner passes with Next.
    for (const s of lesson.steps) if (s.kind === 'do' && thingsOf(s).length === 0) expect(s.optional, s.id).toBe(true);
  });

  it('give every do step two or three "not that one" lines', () => {
    for (const s of lesson.steps) {
      if (s.kind !== 'do') continue;
      expect(s.notThatOne.length, s.id).toBeGreaterThanOrEqual(2);
      expect(s.notThatOne.length, s.id).toBeLessThanOrEqual(3);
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

  // The learner moves the phase bar on their own turns: one phase per step,
  // each the phase after the last (Draw, Upkeep, Preparation, Battle). The
  // table goes on to Discard by itself after a battle. A phase set on a step
  // of theirs would be ignored, so none is.
  it("move the phase bar one phase at a time on the learner's turns, and set no phase there", () => {
    const ORDER = ['draw', 'upkeep', 'preparation', 'battle'];
    const perTurn = new Map<number, string[]>();
    let turn = 0;
    lesson.steps.forEach((s, i) => {
      if (scriptAt(lesson, i).turnSeat === LEARNER) {
        expect(s.phase, s.id).toBeUndefined();
        const phases = phasesOf(s);
        if (phases.length > 0) {
          // Nothing but the phase: the step is the move of the bar.
          expect(s.kind === 'do' && s.expect, s.id).toEqual([{ type: 'phase', phase: phases[0] }]);
          perTurn.set(turn, [...(perTurn.get(turn) ?? []), phases[0]]);
        }
      }
      if (endsTurn(s)) turn++;
    });
    expect(perTurn.size).toBeGreaterThan(0);
    for (const phases of perTurn.values()) expect(phases).toEqual(ORDER.slice(1, 1 + phases.length));
    // Turns 1, 3 and 5 are the learner's: every phase, every time.
    expect([...perTurn.entries()]).toEqual([0, 2, 4].map((t) => [t, ['upkeep', 'preparation', 'battle']]));
  });

  // From turn 3 on, nothing points at the phase bar: one line at the turn's
  // start says what the turn is for, and stays up while the learner moves on.
  it("say one line for a turn of the learner's own from turn 3 on, and point at nothing on the phase bar", () => {
    for (const turn of ['t3', 't5']) {
      const phaseSteps = [`${turn}-upkeep`, `${turn}-preparation`, `${turn}-to-battle`].map(doStep);
      for (const s of phaseSteps) {
        expect(s.bubble.text, s.id).toBe(phaseSteps[0].bubble.text);
        expect(s.bubble.pointAt, s.id).toBeUndefined();
      }
      // In battle the line says what to do now: put a Hero into battle (Tim,
      // 12/03: the goal said again there was confusing). It rings the souls
      // at stake, the soul cards themselves (which ones, the whole-script test checks).
      expect(doStep(`${turn}-attack`).bubble.text).toMatch(/Put one of your Heroes into battle to attack\.$/);
      expect(['card', 'cards']).toContain(doStep(`${turn}-attack`).bubble.pointAt?.kind);
      // The preview shows a soul it rings, not a card the line no longer names.
      const attack = doStep(`${turn}-attack`);
      const at = attack.bubble.pointAt;
      const ringed = at?.kind === 'card' ? [at.card] : at?.kind === 'cards' ? at.cards : [];
      expect(ringed, turn).toContainEqual(attack.bubble.preview);
    }
    // Tim's words (12/03) for turn 3's phases.
    expect(doStep('t3-upkeep').bubble.text).toBe("These new evil characters should be useful for blocking on their turn! Now let's rescue another soul! Move the phase to battle!");
    expect(doStep('t3-attack').bubble.text).toBe('Put one of your Heroes into battle to attack.');
    expect(doStep('t5-attack').bubble.text).toBe('Put one of your Heroes into battle to attack.');
  });

  // Tim's words (12/03) for the start of their turn 2, pointing at the soul it names.
  it('open their turn 2 in Tim\'s words, at the soul they put in their Land of Bondage', () => {
    const prepares = step('t2-prepares');
    if (prepares.kind !== 'opponent' || !prepares.bubble) throw new Error('an opponent step with a line');
    expect(prepares.bubble.text).toBe('They draw three. They drew a Lost Soul and put it in their Land of Bondage. They also decided to put two Heroes into their territory.');
    expect(prepares.bubble.pointAt).toEqual({ kind: 'card', card: theirs(soul('Shepherds')) });
  });

  // A step that acts out a card's ability decides nothing: the "thinking" sign
  // has nothing to say. Caleb going home after a soul is given up is one, and
  // so is Make Bricks taking a Hero, which they decided on when they played it.
  it("mark as an ability's effect exactly the steps where the opponent decides nothing", () => {
    const effects = lesson.steps.filter((s) => s.kind === 'opponent' && s.abilityEffect).map((s) => s.id);
    expect(effects).toEqual([
      't2-small-held', 't2-none-held',
      't3-underdeck-joab', 't3-underdeck-sibbechai',
      't4-agrippa-held', 't4-big-held', 't4-small-held', 't4-none-held',
      // The negate war: their card's negate and discard, and ours undoing it.
      't5-stones-negated', 't5-stones-back', 't5-sword', 't5-strength-discarded', 't5-strength-back',
      't5-son-discarded',
    ]);
    for (const s of lesson.steps) {
      if (s.kind !== 'opponent' || !s.abilityEffect) continue;
      // A Negated stamp is a card's effect too (lesson 2 stamps the same way).
      for (const a of s.actions) expect(['moveCard', 'underdeck', 'setNote'], s.id).toContain(a.type);
    }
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
    expect(waits).toEqual([['t2-prepares', 'after'], ['t2-end', 'before'], ['t4-prepares', 'after'], ['t4-end', 'before']]);
    for (const s of lesson.steps) {
      if (s.kind !== 'opponent') continue;
      expect(s.waitForNext === 'after', s.id).toBe(s.actions.some((a) => a.type === 'playToTerritory'));
    }
  });

  // The table works its banner out from the numbers, which know nothing of
  // protection, Special Initiative, a pass, or an ability being carried out.
  it('override the battle banner wherever the numbers alone would say the wrong thing, in a phone\'s width', () => {
    const banners = lesson.steps.filter((s) => s.banner !== undefined).map((s) => [s.id, s.banner]);
    expect(Object.fromEntries(banners)).toEqual({
      // Against Pharaoh a lone Hero's strength counts as zero, until the band.
      't1-block': 'Protected from lone heroes',
      't1-pharaoh': 'Protected from lone heroes',
      't1-sibbechai': 'Protected from lone heroes',
      't1-enhance': 'Protected from lone heroes',
      't1-catch-line': 'Protected from lone heroes',
      't1-band': 'Protected from lone heroes',
      // Turn 2's stalemate: they passed, so the initiative is the learner's.
      't2-big-yours': 'Initiative: You (they passed)',
      // Make Bricks is taking the learner's last Hero.
      't3-special-joab': 'Special Initiative: You',
      't3-special-sibbechai': 'Special Initiative: You',
      // Both would fall, they played nothing, and the table would go on naming them.
      't3-pass': 'Initiative: You (they passed)',
      't3-parade': 'Initiative: You (they passed)',
      // A lone Moses counts as zero against Herod Archelaus.
      't4-archelaus-held': 'Protected from lone heroes',
      't4-archelaus-pass': 'Protected from lone heroes',
      // As on turn 2: they passed, so the initiative is the learner's.
      't4-archelaus-yours': 'Initiative: You (they passed)',
      't4-archelaus-over': 'Protected from lone heroes',
      // Five Smooth Stones is taking their last character, and again once their negate is negated.
      't5-stones-war': 'Special Initiative: Opponent',
      't5-stones-again': 'Special Initiative: Opponent',
      't5-stones-discard': 'Five Smooth Stones: you choose',
    });
    for (const [id, banner] of banners) expect(banner!.length, id).toBeLessThanOrEqual(30);
  });

  it('list each refusal once per step', () => {
    for (const s of lesson.steps) {
      if (s.kind !== 'do' || !s.notThisCard) continue;
      expect(new Set(s.notThisCard).size, s.id).toBe(s.notThisCard.length);
    }
  });

  // The battle check fails any character that leaves an open battle without
  // losing by the numbers, unless the step names it here.
  it('name every character a card\'s ability takes out of a battle', () => {
    const named = lesson.steps.filter((s) => s.leavesBattleByAbility).map((s) => [s.id, s.leavesBattleByAbility]);
    expect(named).toEqual([
      ['t3-underdeck-joab', [mine('Joab')]],
      ['t3-underdeck-sibbechai', [mine('Sibbechai')]],
      ['t5-stones-discard', [theirs('Philistine Charioteers')]],
    ]);
  });

  // Their moves are all the script's. A route that moves a card out of their
  // hand (Hands Held Up on turn 4) is checked per route in the whole-script
  // test, as is the learner's hand, which differs by route.
  it("keep the opponent's hand at eight or fewer at the end of every turn", () => {
    const deck = [...decks[OPPONENT]];
    let next = 0;
    const hand = new Set<string>();
    const draw = (count: number) => {
      for (let drawn = 0; drawn < count && next < deck.length; next++) {
        if (deck[next].type === 'Lost Soul') continue;
        hand.add(deck[next].name);
        drawn++;
      }
    };
    draw(lesson.seats[OPPONENT].handSize);
    const atTurnEnd: number[] = [];
    lesson.steps.forEach((s, i) => {
      if (s.route) return;
      if (s.kind === 'opponent') {
        for (const a of s.actions) {
          const ref = a.type === 'playToTerritory' || a.type === 'discard' || a.type === 'playEnhancement' ? a.card
            : a.type === 'attack' ? a.hero : a.type === 'block' ? a.character : a.type === 'equip' ? a.weapon : null;
          if (ref?.seat === OPPONENT) hand.delete(ref.name);
        }
      }
      if (!endsTurn(s)) return;
      atTurnEnd.push(hand.size);
      // The learner ending their turn hands the draw to the opponent.
      if (scriptAt(lesson, i).turnSeat === LEARNER) draw(3);
    });
    // Turn 4: 6 + 3, less the Charioteers, the Sword and Moses (5 when a route plays Hands Held Up).
    // The lesson ends on turn 5 with the fourth soul, before any turn end.
    expect(atTurnEnd).toEqual([7, 7, 6, 6]);
  });

  it('end on a short list of what was covered', () => {
    const done = lesson.steps[lesson.steps.length - 1];
    if (done.kind !== 'complete') throw new Error('the last step is the end screen');
    expect(done.learned).toEqual(['Protect', 'Banding', 'Harm', 'Regardless', 'Your own turn', 'Negate wars']);
    expect(`You learned: ${done.learned.join(' · ')}`.length).toBeLessThanOrEqual(80);
  });
});

describe('Protect lesson: branches and rewinds', () => {
  const branches = lesson.steps.filter((s) => s.kind === 'branch');

  it("put a route's steps straight after its branch, each naming a real branch and route", () => {
    expect(branches.map((b) => b.id)).toEqual(['t1-prep', 't1-giants', 't1-catch', 't2-block', 't3-order', 't3-finish', 't3-seen', 't4-block', 't5-hero']);
    lesson.steps.forEach((s, i) => {
      if (!s.route) return;
      const branch = lesson.steps.find((b) => b.id === s.route!.branch);
      expect(branch?.kind, s.id).toBe('branch');
      if (branch?.kind !== 'branch') return;
      expect(branch.routes.map((r) => r.id), s.id).toContain(s.route.id);
      // The step before is the branch, or another step of the same branch.
      const before = lesson.steps[i - 1];
      expect(before.id === s.route.branch || before.route?.branch === s.route.branch, s.id).toBe(true);
    });
    for (const b of branches) {
      if (b.kind !== 'branch') continue;
      for (const r of b.routes) expect(r.id, b.id).not.toBe('main');
      expect(new Set(b.routes.map((r) => r.id)).size, b.id).toBe(b.routes.length);
      // Every route has steps of its own.
      for (const r of b.routes) expect(lesson.steps.some((s) => s.route?.branch === b.id && s.route.id === r.id), `${b.id}/${r.id}`).toBe(true);
    }
  });

  it('every rewind targets a do step at or before it, and belongs to a route', () => {
    const rewinds = lesson.steps.flatMap((s, i) => (s.kind === 'rewind' ? [{ s, i }] : []));
    expect(rewinds.map(({ s }) => s.id)).toEqual(['t1-catch-back', 't3-take-back-joab', 't3-take-back-sibbechai']);
    for (const { s, i } of rewinds) {
      if (s.kind !== 'rewind') continue;
      expect(s.route, s.id).toBeDefined();
      const to = ids.indexOf(s.to);
      expect(to, s.id).toBeGreaterThanOrEqual(0);
      expect(to, s.id).toBeLessThan(i);
      expect(lesson.steps[to].kind, s.id).toBe('do');
      // The rewind is the route's last step: its lines all come first, as the
      // route is forgotten once the rewind lands.
      const after = lesson.steps[i + 1]?.route;
      expect(after?.branch === s.route!.branch && after.id === s.route!.id, s.id).toBe(false);
    }
  });

  it("a route's steps do not draw, and a rewind finds the decks as its target left them", () => {
    for (const s of lesson.steps) {
      if (!s.route) continue;
      expect(endsTurn(s), s.id).toBe(false);
      if (s.kind === 'do') {
        expect(s.draws, s.id).toBeUndefined();
        expect(s.allow.controls ?? [], s.id).not.toContain('draw');
      }
      if (s.kind === 'opponent') {
        for (const a of s.actions) expect(a.type === 'fromDeck' && a.to === 'hand', s.id).toBe(false);
      }
    }
    lesson.steps.forEach((s, i) => {
      if (s.kind !== 'rewind' || !s.route) return;
      const route = s.route;
      const atRewind = scriptAt(lesson, i, { [route.branch]: route.id }).decks;
      // The one difference: a card the trap put under its deck, at the
      // bottom. The rewind takes it back out, so the trap leaves no trace.
      const underdecked = lesson.steps
        .filter((x) => x.route?.branch === route.branch && x.route.id === route.id)
        .flatMap((x) => (x.kind === 'opponent' ? x.actions : []))
        .flatMap((a) => (a.type === 'underdeck' ? [a.card] : []));
      const atTarget = scriptAt(lesson, ids.indexOf(s.to)).decks;
      expect(atRewind.map((deck, seat) => deck.slice(0, atTarget[seat].length)), s.id).toEqual(atTarget);
      expect(atRewind.flatMap((deck, seat) => deck.slice(atTarget[seat].length).map((c) => ({ seat, name: c.name }))), s.id).toEqual(underdecked);
    });
  });

  // Every move a choice in turns 3 to 5 allows leads somewhere the script has
  // written: a route of the branch after it, or the main script. The routes a
  // move can take are listed; the whole-script test plays each one.
  it('give every move a choice in turns 3 to 5 allows a route of its own, or the main script', () => {
    const OUTCOMES: Record<string, { choice: string; outcomes: Record<string, string[]> }> = {
      't3-order': {
        choice: 't3-enhance',
        outcomes: {
          'card 0:Bravery of David': ['main'],
          // The trap, for whichever Hero attacked: Make Bricks takes that one.
          'card 0:Royal Parade': ['royal-parade-first-joab', 'royal-parade-first-sibbechai'],
        },
      },
      // After Bravery: Royal Parade wins it, or Your init lets both fall (Tim, 12/03).
      't3-finish': {
        choice: 't3-parade',
        outcomes: { 'card 0:Royal Parade': ['parade'], 'pass-initiative': ['mutual-joab', 'mutual-sibbechai'] },
      },
      // After the battle, the trap's learner hears what Bravery stopped (Tim, 12/03).
      't3-seen': {
        choice: 't3-enhance',
        outcomes: { 'card 0:Bravery of David': ['main'], 'card 0:Royal Parade': ['saw-bricks'] },
      },
      't4-block': {
        choice: 't4-blocker',
        outcomes: {
          'card 0:Herod Archelaus': ['archelaus'],
          'card 0:Herod Agrippa': ['agrippa'],
          'card 0:Prison Keepers': ['big'],
          'card 0:Roman Spearman': ['small'],
          'battle-lost': ['none'],
        },
      },
      // The Hero that attacks decides the way: brigades must match (Tim, 12/03).
      't5-hero': {
        choice: 't5-attack',
        outcomes: { 'card 0:Joab': ['purple'], 'card 0:Sibbechai': ['purple'], 'card 0:Gideon': ['gideon'] },
      },
    };
    const lateBranches = branches.filter((b) => ids.indexOf(b.id) > ids.indexOf('t2-end')).map((b) => b.id);
    expect(Object.keys(OUTCOMES)).toEqual(lateBranches);
    for (const [branchId, { choice, outcomes }] of Object.entries(OUTCOMES)) {
      const b = step(branchId);
      if (b.kind !== 'branch') throw new Error(`${branchId} is a branch`);
      expect(ids.indexOf(choice), branchId).toBeLessThan(ids.indexOf(branchId));
      expect(thingsOf(doStep(choice)), branchId).toEqual(Object.keys(outcomes));
      const named = new Set(Object.values(outcomes).flat());
      for (const r of b.routes) expect(named.has(r.id), `${branchId}/${r.id}`).toBe(true);
      for (const id of named) expect(id === 'main' || b.routes.some((r) => r.id === id), `${branchId}/${id}`).toBe(true);
    }
  });

  // Turn 3: Royal Parade first lands, Make Bricks takes the Hero, BaboonyTim
  // says why, and the table goes back to the choice, the battle still open.
  // One route for each Hero, as Make Bricks takes whichever one attacked.
  it('spring the turn 3 trap on whichever Hero attacked, and take back what it moved, to the enhancement choice', () => {
    const heroes = [['joab', 'Joab'], ['sibbechai', 'Sibbechai']] as const;
    expect(ids.slice(ids.indexOf('t3-enhance'), ids.indexOf('t3-protected'))).toEqual([
      't3-enhance', 't3-order',
      ...heroes.flatMap(([key]) => [`t3-bricks-${key}`, `t3-special-${key}`, `t3-underdeck-${key}`, `t3-harm-${key}`, `t3-take-back-${key}`]),
    ]);
    const choice = doStep('t3-enhance');
    expect(choice.allow.moves?.map((m) => [m.card.name, m.from.zone, m.to.zone])).toEqual([
      ['Bravery of David', 'hand', 'battle'],
      ['Royal Parade', 'hand', 'battle'],
    ]);
    expect(choice.expect).toEqual([{ type: 'anyOf', of: [inBattle('Bravery of David'), inBattle('Royal Parade')] }]);
    const branch = step('t3-order');
    if (branch.kind !== 'branch') throw new Error('a branch');
    expect(branch.routes).toEqual(heroes.map(([key, name]) => ({
      id: `royal-parade-first-${key}`,
      when: { type: 'allOf', of: [inBattle('Royal Parade'), { type: 'not', of: inBattle('Bravery of David') }, inBattle(name)] },
    })));
    const lines = (key: string) => routeOf('t3-order', `royal-parade-first-${key}`).flatMap((id) => linesOf(step(id)));
    for (const [key, name] of heroes) {
      expect(routeOf('t3-order', `royal-parade-first-${key}`)).toEqual([`t3-bricks-${key}`, `t3-special-${key}`, `t3-underdeck-${key}`, `t3-harm-${key}`, `t3-take-back-${key}`]);
      // They play Make Bricks on their Charioteers.
      const bricks = step(`t3-bricks-${key}`);
      if (bricks.kind !== 'opponent') throw new Error('an opponent step');
      expect(bricks.actions).toEqual([{ type: 'playEnhancement', card: theirs('Make Bricks'), on: theirs('Egyptian Charioteers') }]);
      // Special Initiative, with nothing that interrupts or negates: Next goes on.
      const special = doStep(`t3-special-${key}`);
      expect(special).toMatchObject({ optional: true, allow: {}, expect: [{ type: 'anyOf', of: [] }] });
      // Make Bricks hasn't been carried out yet: the line says what it would do.
      expect(special.bubble.text).toBe("It'd take your last Hero, so you get Special Initiative. You don't have a negate or interrupt to stop it, so choose Next.");
      // The learner holds Son of God, which negates: the lines are about
      // enhancements, as Special Initiative is.
      expect(special.notThatOne).toEqual([
        "You don't have an enhancement that interrupts or negates. Choose Next.",
        'Special Initiative only lets you play an enhancement that interrupts or negates. Choose Next.',
      ]);
      expect(special.notThisCard?.map((n) => [n.card.name, n.line])).toEqual([
        ['Bravery of David', 'Bravery of David protects, and Special Initiative only lets you play an enhancement that interrupts or negates.'],
        ['Son of God', "Dominants can't be played in Special Initiative."],
      ]);
      // Then the Hero goes under the deck, and the battle stays open.
      const under = step(`t3-underdeck-${key}`);
      if (under.kind !== 'opponent') throw new Error('an opponent step');
      expect(under.actions).toEqual([{ type: 'underdeck', card: mine(name) }]);
      expect(under.leavesBattleByAbility).toEqual([mine(name)]);
      expect(under.bubble?.text).toBe('Make Bricks sends your Hero to the bottom of your deck. He was your only Hero in battle, so the rescue fails.');
      // The harm line, then the take-back, all before the rewind.
      const harm = step(`t3-harm-${key}`);
      if (harm.kind !== 'say') throw new Error('a say step');
      expect(harm.bubbles.map((b) => b.text)).toEqual([
        "That's called harm: an evil card's ability targeting your Hero. Playing Bravery of David first would've protected him.",
        "Let's take that back. Your Hero returns to the battle, and you can choose again.",
      ]);
      expect(step(`t3-take-back-${key}`)).toEqual({ id: `t3-take-back-${key}`, kind: 'rewind', route: { branch: 't3-order', id: `royal-parade-first-${key}` }, to: 't3-enhance' });
      // Both Heroes hear the same lines.
      expect(lines(key)).toEqual(lines('joab'));
    }
  });

  // Turn 4: every block has a route of its own. Only Archelaus holds; the
  // others lose the battle, and BaboonyTim says what would have held.
  it('take a route on turn 4 for each Herod, each gray blocker, and no block', () => {
    const choice = doStep('t4-blocker');
    const fromHand = (name: string) => ({ card: mine(name), from: { zone: 'hand', seat: LEARNER }, to: { zone: 'battle', seat: LEARNER } });
    expect(choice.allow).toEqual({
      moves: [
        fromHand('Herod Archelaus'),
        fromHand('Herod Agrippa'),
        fromHand('Prison Keepers'),
        // Prison Keepers held Caleb on turn 2 and went home to the territory.
        { card: mine('Prison Keepers'), from: { zone: 'territory', seat: LEARNER }, to: { zone: 'battle', seat: LEARNER } },
        fromHand('Roman Spearman'),
      ],
      controls: ['battle-lost'],
    });
    // The guiding line names the question, not the card, and shows Archelaus.
    expect(choice.bubble.text).toBe("Moses is alone and it's time to decide on a blocker. Read each of the Evil Characters in your hand and decide on the best block you have.");
    expect(choice.bubble.preview).toEqual(mine('Herod Archelaus'));
    const branch = step('t4-block');
    if (branch.kind !== 'branch') throw new Error('a branch');
    expect(branch.routes).toEqual([
      { id: 'archelaus', when: inBattle('Herod Archelaus') },
      { id: 'agrippa', when: inBattle('Herod Agrippa') },
      { id: 'big', when: inBattle('Prison Keepers') },
      { id: 'small', when: inBattle('Roman Spearman') },
      { id: 'none', when: { type: 'battle', state: 'awaiting-soul' } },
    ]);
    expect(routeOf('t4-block', 'archelaus')).toEqual(['t4-archelaus-held', 't4-archelaus-pass', 't4-archelaus-yours', 't4-archelaus-over']);
    expect(routeOf('t4-block', 'agrippa')).toEqual(['t4-agrippa-off', 't4-agrippa-hands', 't4-agrippa-discard', 't4-agrippa-lost', 't4-agrippa-soul', 't4-agrippa-held']);
    expect(routeOf('t4-block', 'big')).toEqual(['t4-big-hands', 't4-big-discard', 't4-big-lost', 't4-big-soul', 't4-big-held']);
    expect(routeOf('t4-block', 'small')).toEqual(['t4-small-discard', 't4-small-lost', 't4-small-soul', 't4-small-held']);
    expect(routeOf('t4-block', 'none')).toEqual(['t4-none-soul', 't4-none-held']);
    // Archelaus holds: a lone Moses counts as zero, and so does what he uses.
    expect(text('t4-archelaus-held')).toBe("Moses came alone, so his 10 counts as zero against Archelaus' toughness 10. Herod Archelaus is protected from lone Heroes, like Pharaoh was. Moses' strength and his enhancements can't touch him.");
    // As on turn 2, a stalemate doesn't end by itself: they pass, the learner
    // passes with Your init, and only then does the battle end.
    const pass = step('t4-archelaus-pass');
    if (pass.kind !== 'opponent') throw new Error('an opponent step');
    expect(pass.actions).toEqual([]);
    const yours = doStep('t4-archelaus-yours');
    expect(yours.allow).toEqual({ controls: ['pass-initiative'] });
    expect(yours.expect).toEqual([{ type: 'initiativePassed', by: LEARNER }]);
    const over = step('t4-archelaus-over');
    if (over.kind !== 'opponent') throw new Error('an opponent step');
    expect(over.actions.slice(0, 2)).toEqual([{ type: 'takePassedInitiative' }, { type: 'concedeBattle', as: 'attacker' }]);
    // Agrippa's protection is off against one Hero, and Hands Held Up wins it.
    expect(text('t4-agrippa-off')).toContain("Agrippa's protected only while more than one Hero is in battle");
    for (const id of ['t4-agrippa-hands', 't4-big-hands']) {
      const hands = step(id);
      if (hands.kind !== 'opponent') throw new Error('an opponent step');
      expect(hands.actions, id).toEqual([{ type: 'playEnhancement', card: theirs('Hands Held Up'), on: theirs('Moses') }]);
    }
    // The weaker choices hear what would have held.
    expect(text('t4-big-held')).toBe('Against Herod Archelaus, a lone Moses counts as zero, and so does anything he uses.');
    for (const id of ['t4-agrippa-held', 't4-small-held', 't4-none-held']) expect(text(id), id).toBe('Herod Archelaus could have potentially blocked him because Moses was a lone hero and Herod Archelaus is protected from lone heroes.');
    // A soul given up ends the battle, on whichever route and at whatever score.
    for (const id of ['t4-agrippa-soul', 't4-big-soul', 't4-small-soul', 't4-none-soul']) expect(doStep(id).expect, id).toEqual([{ type: 'battle', state: 'none' }]);
  });

  // Turn 5: the Hero the learner attacks with decides the way past the
  // protection, as an enhancement must match its Hero's brigade: Gideon with
  // Strength by the numbers, Joab or Sibbechai with Five Smooth Stones
  // regardless. Sling answers their card on either, and each way hears both.
  it('let the learner win turn 5 with Gideon and Strength, or a purple Hero and Five Smooth Stones, and say both ways', () => {
    const branch = step('t5-hero');
    if (branch.kind !== 'branch') throw new Error('t5-hero is a branch');
    expect(branch.routes).toEqual([
      { id: 'gideon', when: inBattle('Gideon') },
      { id: 'purple', when: { type: 'anyOf', of: [inBattle('Joab'), inBattle('Sibbechai')] } },
    ]);
    expect(routeOf('t5-hero', 'purple')).toEqual([
      't5-goal-purple', 't5-stones-war', 't5-stones-negated', 't5-stones-negate', 't5-stones-back', 't5-stones-again', 't5-stones-discard', 't5-sword', 't5-how-stones',
    ]);
    expect(routeOf('t5-hero', 'gideon')).toEqual([
      't5-goal-gideon', 't5-strength-war', 't5-strength-discarded', 't5-strength-negate', 't5-strength-back', 't5-strength-pass', 't5-how-strength',
    ]);
    // Each Hero's own enhancement, the one his brigade allows.
    const played = (id: string) => doStep(id).allow.moves?.map((m) => [m.card.name, m.from.zone, m.to.zone]);
    expect(played('t5-goal-purple')).toEqual([['Five Smooth Stones', 'hand', 'battle']]);
    expect(doStep('t5-goal-purple').expect).toEqual([inBattle('Five Smooth Stones')]);
    expect(played('t5-goal-gideon')).toEqual([['Strength', 'hand', 'battle']]);
    expect(doStep('t5-goal-gideon').expect).toEqual([inBattle('Strength')]);
    // The same Sling step on each way, but for the cards of the other brigade.
    const { id: _s, route: _sr, notThisCard: stonesNot, ...stonesNegate } = doStep('t5-stones-negate');
    const { id: _g, route: _gr, notThisCard: strengthNot, ...strengthNegate } = doStep('t5-strength-negate');
    expect(stonesNegate).toEqual(strengthNegate);
    expect(stonesNegate.allow.moves?.map((m) => m.card.name)).toEqual(['Sling']);
    expect(stonesNot?.map((n) => n.card.name)).toEqual(['Strength', 'Royal Parade', 'Joab', 'Sibbechai', 'Gideon', 'Son of God']);
    expect(strengthNot?.map((n) => n.card.name)).toEqual(['Five Smooth Stones', 'Royal Parade', 'Joab', 'Sibbechai', 'Gideon', 'Son of God']);
    const discard = doStep('t5-stones-discard');
    expect(discard.allow.moves?.map((m) => [m.card.seat, m.card.name, m.from.zone, m.to.zone, m.to.seat])).toEqual([
      [OPPONENT, 'Philistine Charioteers', 'battle', 'discard', OPPONENT],
      [OPPONENT, 'Philistine Charioteers', 'battle', 'discard', LEARNER],
    ]);
    expect(discard.notThisCard).toEqual([{ card: theirs("Ishbibenob's Sword"), line: 'Discard the Charioteers, and their Sword goes with them.', preview: theirs("Ishbibenob's Sword") }]);
    // Sling discards their card as it negates it, on both ways.
    for (const id of ['t5-stones-back', 't5-strength-back']) {
      const back = step(id);
      if (back.kind !== 'opponent') throw new Error('an opponent step');
      expect(back.actions[0], id).toEqual({ type: 'moveCard', card: theirs('The Ark Is Taken'), to: { zone: 'discard', seat: OPPONENT } });
    }
    // Each way first, then the other, true for that route.
    expect(text('t5-how-stones')).toBe("Five Smooth Stones works regardless of protect abilities. Gideon with Strength would've won too: protection from harm doesn't stop strength.");
    expect(text('t5-how-strength')).toBe("Protection from harm stops abilities, not numbers. Five Smooth Stones would've worked too, on a purple Hero: it says regardless of protect abilities.");
    // The war's lines (the totals they name are checked on every route by the whole-script test).
    const EVIL = LINE_ICONS.evilEnhancement.char;
    const GOOD = LINE_ICONS.goodEnhancement.char;
    expect(text('t5-harm')).toBe("Harm works both ways: a good ability targeting an evil card is harm too. So your abilities can't target the Charioteers. A negate isn't harm, because it stops an ability and not the card. But none of yours can negate a character. They aren't protected from lone Heroes, like Pharaoh was. So your strength still counts, even with one Hero. We can beat them two ways: finding a way around their protection or trying to win a battle by the numbers.");
    for (const id of ['t5-goal-purple', 't5-goal-gideon']) expect(text(id), id).toBe("You're losing, so it's your initiative. Let's find a way to win this battle!");
    expect(text('t5-stones-war')).toBe(`Five Smooth Stones would discard their last character, so they get Special Initiative. They play The Ark Is Taken ${EVIL}.`);
    expect(text('t5-stones-negated')).toBe('The Ark Is Taken negates Five Smooth Stones and discards it. Their Charioteers stay in battle.');
    expect(text('t5-strength-war')).toBe(`Gideon's winning, so it's their initiative. They play The Ark Is Taken ${EVIL}.`);
    expect(text('t5-strength-discarded')).toBe("The Ark Is Taken discards Strength. Gideon's 6 / 6 again, and losing.");
    expect(text('t5-stones-negate')).toBe(`Sling ${GOOD} says: Negate and discard an Evil Enhancement. Play it to negate The Ark Is Taken.`);
    expect(text('t5-stones-back')).toBe('The Ark Is Taken is negated and discarded. Five Smooth Stones comes back, and its discard goes on.');
    expect(text('t5-stones-again')).toBe('Five Smooth Stones is discarding their last character again. Special Initiative again, but they have nothing left.');
    expect(text('t5-strength-back')).toBe('The Ark Is Taken is negated and discarded, so Strength comes back: 14 / 12 against 9 / 10.');
    // Losing, they can't pass (REG p. 111): they've nothing to play.
    expect(text('t5-strength-pass')).toBe("They don't have any other evil enhancements that match their black Charioteers, so they don't have anything to play.");
  });

  // Sibbechai's protection is read off his card only when he is the one in
  // battle, where "Pharaoh isn't a giant" answers a question the learner
  // has. Joab's attacker hears nothing about giants. The catch rewinds to the
  // choice after it, so the line is never said twice.
  it('say the giants line only on the route where Sibbechai is in battle', () => {
    expect(ids.slice(ids.indexOf('t1-pharaoh'), ids.indexOf('t1-enhance'))).toEqual(['t1-pharaoh', 't1-giants', 't1-sibbechai']);
    const pharaohLine = step('t1-pharaoh');
    if (pharaohLine.kind !== 'say') throw new Error('a say step');
    expect(pharaohLine.bubbles.map((b) => b.text).join(' ')).not.toMatch(/giant/i);
    const branch = step('t1-giants');
    if (branch.kind !== 'branch') throw new Error('a branch');
    expect(branch.routes).toEqual([{ id: 'sibbechai', when: { type: 'cardInBattle', card: { seat: LEARNER, name: 'Sibbechai' }, side: LEARNER } }]);
    const line = step('t1-sibbechai');
    if (line.kind !== 'say') throw new Error('a say step');
    expect(line.route).toEqual({ branch: 't1-giants', id: 'sibbechai' });
    expect(line.bubbles).toEqual([
      { text: "Sibbechai's protected from giants, but Pharaoh isn't a giant.", mood: 'happy', pointAt: { kind: 'card', card: { seat: LEARNER, name: 'Sibbechai' } }, preview: undefined },
    ]);
    // No other line mentions giants.
    for (const s of lesson.steps) {
      if (s.id === 't1-sibbechai') continue;
      for (const l of linesOf(s)) expect(l, s.id).not.toMatch(/giant/i);
    }
    // The catch's rewind lands after the giants line.
    const back = step('t1-catch-back');
    if (back.kind !== 'rewind') throw new Error('a rewind');
    expect(ids.indexOf(back.to)).toBeGreaterThan(ids.indexOf('t1-sibbechai'));
  });

  // Turn 1's catch: Royal Parade lands, BaboonyTim says why it adds nothing
  // against Pharaoh, and only it goes back to hand, with the battle open.
  it("catch Royal Parade on turn 1 and take only it back, to the enhancement choice", () => {
    expect(ids.slice(ids.indexOf('t1-enhance'), ids.indexOf('t1-band'))).toEqual(['t1-enhance', 't1-catch', 't1-catch-line', 't1-catch-back']);
    const choice = doStep('t1-enhance');
    const rp = { seat: LEARNER, name: 'Royal Parade' };
    const loyalty = { seat: LEARNER, name: 'Loyalty of Jonathan' };
    expect(choice.allow.moves?.map((m) => [m.card.name, m.from.zone, m.to.zone])).toEqual([
      ['Loyalty of Jonathan', 'hand', 'battle'],
      ['Royal Parade', 'hand', 'battle'],
    ]);
    expect(choice.expect).toEqual([{
      type: 'anyOf',
      of: [
        { type: 'cardInBattle', card: loyalty, side: LEARNER },
        { type: 'cardInBattle', card: rp, side: LEARNER },
      ],
    }]);
    const branch = step('t1-catch');
    if (branch.kind !== 'branch') throw new Error('a branch');
    expect(branch.routes).toEqual([{ id: 'royal-parade', when: { type: 'cardInBattle', card: rp, side: LEARNER } }]);
    const line = step('t1-catch-line');
    if (line.kind !== 'say') throw new Error('a say step');
    expect(line.route).toEqual({ branch: 't1-catch', id: 'royal-parade' });
    expect(line.bubbles.at(-1)!.preview ?? (line.bubbles.at(-1)!.pointAt as { card?: CardRef }).card).toEqual(loyalty);
    const back = step('t1-catch-back');
    expect(back).toEqual({ id: 't1-catch-back', kind: 'rewind', route: { branch: 't1-catch', id: 'royal-parade' }, to: 't1-enhance' });
  });

  // Turn 2: every block the learner can make, and none, has a route of its own.
  it("take a route on turn 2 for the big blocker, the small one, and no block", () => {
    const choice = doStep('t2-blocker');
    const big = { seat: LEARNER, name: 'Prison Keepers' };
    const small = { seat: LEARNER, name: 'Roman Spearman' };
    expect(choice.allow).toEqual({
      moves: [
        { card: big, from: { zone: 'hand', seat: LEARNER }, to: { zone: 'battle', seat: LEARNER } },
        { card: small, from: { zone: 'hand', seat: LEARNER }, to: { zone: 'battle', seat: LEARNER } },
      ],
      controls: ['battle-lost'],
    });
    const branch = step('t2-block');
    if (branch.kind !== 'branch') throw new Error('a branch');
    expect(branch.routes).toEqual([
      { id: 'big', when: { type: 'cardInBattle', card: big, side: LEARNER } },
      { id: 'small', when: { type: 'cardInBattle', card: small, side: LEARNER } },
      { id: 'none', when: { type: 'battle', state: 'awaiting-soul' } },
    ]);
    const routeOf = (id: string) => lesson.steps.filter((s) => s.route?.branch === 't2-block' && s.route.id === id).map((s) => s.id);
    expect(routeOf('big')).toEqual(['t2-big-pass', 't2-big-yours', 't2-big-over']);
    expect(routeOf('small')).toEqual(['t2-small-discard', 't2-small-lost', 't2-small-soul', 't2-small-held']);
    expect(routeOf('none')).toEqual(['t2-none-soul', 't2-none-held']);
    // The weaker choices hear what would have held.
    for (const id of ['t2-small-held', 't2-none-held']) expect(text(id), id).toBe("Prison Keepers could have potentially blocked Caleb if they didn't have any enhancements to play.");
    // The big blocker holds, and the line doesn't peek at their hand. A
    // stalemate doesn't end by itself (Tim, 12/03): once they pass, the
    // initiative is the learner's, who has nothing to play and passes back
    // with "Your init". Only then does the battle end.
    expect(text('t2-big-pass')).toBe("Caleb's strength 8 can't beat Prison Keepers' toughness 12. They pass.");
    const pass = step('t2-big-pass');
    if (pass.kind !== 'opponent') throw new Error('an opponent step');
    expect(pass.actions).toEqual([]);
    expect(text('t2-big-yours')).toBe("They passed, so it's your initiative. You don't have any evil enhancements to play, so choose Your init to pass.");
    const yours = doStep('t2-big-yours');
    expect(yours.allow).toEqual({ controls: ['pass-initiative'] });
    expect(yours.expect).toEqual([{ type: 'initiativePassed', by: LEARNER }]);
    expect(yours.bubble.pointAt).toEqual({ kind: 'control', control: 'pass-initiative' });
    expect(text('t2-big-over')).toBe("Neither of you has anything to play, so the battle ends. Nobody's rescued.");
    const over = step('t2-big-over');
    if (over.kind !== 'opponent') throw new Error('an opponent step');
    // The pass is closed first, so turn 3's Your init counts anew; then the battle ends.
    expect(over.actions.slice(0, 2)).toEqual([{ type: 'takePassedInitiative' }, { type: 'concedeBattle', as: 'attacker' }]);
    // "Your init" is on the toolbar for this lesson.
    expect(lesson.tableButtons).toEqual(['pass-initiative']);
    // And no line of this lesson dims the table (Tim, 12/03).
    expect(lesson.dim).toBe(false);
  });
});

describe("Protect lesson: BaboonyTim's lines", () => {
  const steps = [...lesson.steps, { id: 'stopped', kind: 'say', bubbles: [lesson.stopped] } as Step];
  const all = steps.flatMap(linesOf);
  // A card's own words, read out, count as one sentence.
  const abilities = cards.map((c) => c.ability).filter((a) => a.includes('. '));

  // Lines Tim dictated go in word for word: they may run to three sentences
  // and 160 characters (his Spearman line is 158).
  const OWNERS_LINES = [
    'They draw three. They drew a Lost Soul and put it in their Land of Bondage. They also decided to put two Heroes into their territory.',
    "These new evil characters should be useful for blocking on their turn! Now let's rescue another soul! Move the phase to battle!",
    "Their strength 6 still beats his toughness 6, so both would be discarded by mutual destruction. Play Royal Parade to make his toughness 9.",
    "The Charioteers are defeated, and they give up their Lost Soul. Two rescued, two to go! (Normally, games are played to 5 Lost Souls.)",
    "Moses is alone and it's time to decide on a blocker. Read each of the Evil Characters in your hand and decide on the best block you have.",
    "Moses' strength 10 beats Roman Spearman's toughness 5 and we don't have any evil enhancements for the Spearman, so he's defeated. Put him in your discard pile.",
    "Herod Archelaus could have potentially blocked him because Moses was a lone hero and Herod Archelaus is protected from lone heroes.",
    'You can potentially win the game this turn: rescue a soul in battle, then Son of God can rescue the last Lost Soul you need to win the game.',
  ];

  it('are one or two short sentences, but for the lines Tim dictated', () => {
    for (const line of OWNERS_LINES) expect(all).toContain(line);
    for (const s of steps) {
      for (const line of linesOf(s)) {
        const spoken = abilities.reduce((l, a) => l.replace(a, 'X.'), line);
        const sentences = spoken.split(/[.!?]+(?:\s|$)/).filter((x) => x.trim() !== '');
        if (!OWNERS_LINES.includes(line)) expect(sentences.length, `${s.id}: ${line}`).toBeLessThanOrEqual(2);
        expect(line.length, `${s.id}: ${line}`).toBeLessThanOrEqual(OWNERS_LINES.includes(line) ? 160 : 125);
      }
    }
  });

  // Tim, 2026-12-02, on lessons 4 and 5: talk like a friend, not a rule book.
  it('talk like a person: contractions, never "cannot" or "do not"', () => {
    for (const s of steps) {
      for (const line of linesOf(s)) {
        const spoken = abilities.reduce((l, a) => l.replace(a, ''), line);
        expect(spoken, s.id).not.toMatch(/\b(cannot|can not|do not|does not|did not|is not|are not|will not|would not|need not|you are|it is|they are|let us)\b/i);
      }
    }
    expect(all.some((line) => /\blet's\b/i.test(line))).toBe(true);
  });

  // Phrases the site owner asked to be taken out of the lessons (2026-11-28),
  // and the plan's own: no ability is ever "used up".
  it('never say "so say so", "it will keep", "go with the battle", or that an ability is used up', () => {
    for (const line of all) {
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
    expect(all.some((line) => line.includes('BaboonyTim'))).toBe(true);
    for (const line of all) {
      expect(line.replace(/BaboonyTim/g, ''), line).not.toMatch(/baboony/i);
      expect(line, line).not.toMatch(/\bTim\b/);
    }
  });

  it('show a card in the preview whenever they name one', () => {
    const names = [...new Set(cards.filter((c) => c.type !== 'Lost Soul').map((c) => c.name))];
    const shortNames = ['Pharaoh', 'Keepers', 'Spearman', 'Loyalty', 'Archelaus', 'Agrippa', 'Charioteers', 'Bravery', 'Stones', 'Shields', 'Sword', 'Martyr'];
    let naming = 0;
    for (const s of steps) {
      if (s.kind === 'complete') continue;
      // A refusal shows the step's preview, or its own when it has one.
      const lines = s.kind === 'do'
        ? [
          s.bubble,
          ...s.notThatOne.map((t) => ({ ...s.bubble, text: t })),
          ...(s.notThisCard ?? []).map((n) => ({ ...s.bubble, text: n.line, preview: n.preview ?? s.bubble.preview })),
        ]
        : bubblesOf(s);
      for (const b of lines) {
        if (![...names, ...shortNames].some((n) => b.text.includes(n))) continue;
        naming++;
        const shown = b.preview ?? (b.pointAt?.kind === 'card' || b.pointAt?.kind === 'windowCard' ? b.pointAt.card : undefined);
        expect(shown, `${s.id}: ${b.text}`).toBeDefined();
      }
    }
    expect(naming).toBeGreaterThan(25);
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

  it('show each icon where its card is first named: the good and evil enhancements, and the evil Dominant', () => {
    expect(text('t1-enhance')).toContain(`a good enhancement ${LINE_ICONS.goodEnhancement.char}`);
    // Make Bricks: on the trap, where it is first named for every learner who
    // ever hears of it (the reveal after the battle is only theirs).
    expect(text('t3-bricks-joab')).toContain(`Make Bricks ${LINE_ICONS.evilEnhancement.char}`);
    expect(text('t3-bricks-sibbechai')).toContain(`Make Bricks ${LINE_ICONS.evilEnhancement.char}`);
    expect(text('t3-protected')).toContain(`Christian Martyr ${LINE_ICONS.evilDominant.char}`);
    // Their Hands Held Up, on each route that plays it.
    expect(text('t4-agrippa-hands')).toContain(`Hands Held Up ${LINE_ICONS.goodEnhancement.char}`);
    expect(text('t4-big-hands')).toContain(`Hands Held Up ${LINE_ICONS.goodEnhancement.char}`);
  });

  it('give the refusals the spec asks for, each where it can come up', () => {
    const own = (id: string, name: string) => doStep(id).notThisCard?.find((n) => n.card.name === name)?.line;
    const KEEP_SON = 'Keep Son of God for your winning soul.';
    const KEEP_HIM = "Keep him in your hand, where they can't see him coming.";
    const NO_GOOD = "An Evil Character can't use a good enhancement.";
    const STRENGTH_GOLD = 'You can only play enhancements on characters that have a matching brigade. Strength is gold, and your Heroes are purple.';
    const SECOND_BLOCKER = 'A second blocker needs a band ability to join.';
    // One card each, as lesson 5 has it. Prison Keepers are a crowd.
    expect(own('t1-to-battle', 'Prison Keepers')).toBe("Keep them in your hand, where your opponent can't see them coming.");
    expect(own('t1-to-battle', 'Roman Spearman')).toBe(KEEP_HIM);
    expect(own('t1-to-battle', 'Joab')).toBe('Attacks happen in the Battle Phase, so go on to Battle first.');
    expect(own('t1-attack', 'Prison Keepers')).toBe('Heroes attack. Evil Characters block.');
    expect(own('t1-attack', 'Son of God')).toBe(KEEP_SON);
    expect(own('t1-enhance', 'Sibbechai')).toBe('A second Hero needs a band ability to join. Read your cards.');
    expect(own('t1-enhance', 'Son of God')).toBe(KEEP_SON);
    // On their turn.
    expect(own('t2-blocker', 'Son of God')).toBe(KEEP_SON);
    expect(own('t2-blocker', 'Royal Parade')).toBe("An Evil Character can't use a good enhancement.");
    expect(own('t2-blocker', 'Joab')).toBe('Heroes attack. Evil Characters block.');
    expect(own('t2-small-discard', 'Prison Keepers')).toBe(SECOND_BLOCKER);
    expect(own('t2-small-lost', 'Prison Keepers')).toBe(SECOND_BLOCKER);
    expect(own('t2-small-lost', 'Royal Parade')).toBe("An Evil Character can't use a good enhancement.");
    // Strength, in hand from the deal, wherever a gray blocker might want an enhancement.
    for (const id of ['t2-blocker', 't2-small-discard', 't2-small-lost', 't4-blocker', 't4-agrippa-discard', 't4-agrippa-lost', 't4-big-discard', 't4-big-lost', 't4-small-discard', 't4-small-lost']) {
      expect(own(id, 'Strength'), id).toBe(NO_GOOD);
    }
    // And on turns 1 and 3: it's gold and the Heroes are purple (Tim, 12/03).
    for (const id of ['t1-to-battle', 't1-attack', 't1-enhance', 't1-band', 't3-to-battle', 't3-attack', 't3-enhance', 't3-parade']) {
      expect(own(id, 'Strength'), id).toBe(STRENGTH_GOLD);
    }
    // Turn 5, with a Hero in battle: Strength only for Gideon, purple cards not for him.
    const ONLY_GIDEON = 'You can only play enhancements on characters that have a matching brigade. Strength is gold, so only Gideon can use it.';
    const notGideons = (name: string) => `You can only play enhancements on characters that have a matching brigade. ${name} is purple, and Gideon is gold.`;
    for (const id of ['t5-goal-purple', 't5-stones-negate']) expect(own(id, 'Strength'), id).toBe(ONLY_GIDEON);
    for (const id of ['t5-goal-gideon', 't5-strength-negate']) {
      expect(own(id, 'Five Smooth Stones'), id).toBe(notGideons('Five Smooth Stones'));
      expect(own(id, 'Royal Parade'), id).toBe(notGideons('Royal Parade'));
    }
    // Royal Parade is in hand on turn 5 only after turn 3's mutual destruction.
    expect(own('t5-goal-purple', 'Royal Parade')).toBe('Royal Parade makes your strength 9, short of their toughness 10. Try Five Smooth Stones.');
    expect(own('t5-stones-negate', 'Royal Parade')).toBe('This time, answer The Ark Is Taken first: negate it with Sling.');
    for (const id of ['t5-stones-negate', 't5-strength-negate']) expect(own(id, 'Son of God'), id).toBe(KEEP_SON);
    // Sling, drawn on turn 5, before the war it is for.
    const SLING_WAIT = 'Sling could discard their weapon now, but keep it: if they play an evil enhancement, Sling can answer it.';
    expect(own('t5-to-battle', 'Sling')).toBe('Keep Sling in your hand for now. It negates and discards an evil enhancement.');
    expect(own('t5-attack', 'Sling')).toBe('Attack with a Hero first, then play enhancements on him.');
    for (const id of ['t5-goal-purple', 't5-goal-gideon']) expect(own(id, 'Sling'), id).toBe(SLING_WAIT);
    // Turn 3, in Preparation: enhancements wait for the battle, the Herods for their turn.
    expect(own('t3-to-battle', 'Bravery of David')).toBe('Enhancements are played in battle.');
    expect(own('t3-to-battle', 'Herod Archelaus')).toBe(KEEP_HIM);
    expect(own('t3-to-battle', 'Herod Agrippa')).toBe(KEEP_HIM);
    expect(own('t3-attack', 'Herod Agrippa')).toBe('Heroes attack. Evil Characters block.');
    expect(own('t3-attack', 'Bravery of David')).toBe('Attack with a Hero first, then play enhancements on him.');
    expect(own('t3-enhance', 'Son of God')).toBe(KEEP_SON);
    // Turn 4, their turn again.
    expect(own('t4-blocker', 'Son of God')).toBe(KEEP_SON);
    expect(own('t4-blocker', 'Joab')).toBe('Heroes attack. Evil Characters block.');
    for (const id of ['t4-agrippa-discard', 't4-agrippa-lost']) expect(own(id, 'Herod Archelaus'), id).toBe(SECOND_BLOCKER);
    // Turn 5, in Preparation: enhancements wait for the battle.
    expect(own('t5-to-battle', 'Strength')).toBe('Enhancements are played in battle.');
    expect(own('t5-to-battle', 'Five Smooth Stones')).toBe('Enhancements are played in battle.');
    expect(own('t5-to-battle', 'Son of God')).toBe(KEEP_SON);
    expect(own('t5-attack', 'Five Smooth Stones')).toBe('Attack with a Hero first, then play enhancements on him.');
    for (const id of ['t5-goal-purple', 't5-goal-gideon']) expect(own(id, 'Son of God'), id).toBe(KEEP_SON);
  });

  // What the lesson is for (the course roadmap; the plan the site owner
  // approved on 2026-12-02).
  it('teach protection from lone heroes and giants, and a band to get past it', () => {
    expect(text('t1-upkeep')).toContain("this time you'll move through the phases yourself");
    expect(text('t1-preparation')).toContain('Nothing happens in Upkeep this game');
    expect(text('t1-territory')).toContain('Heroes can attack from your hand or your territory');
    expect(text('t1-attack')).toContain("let's rescue a soul");
    expect(text('t1-pharaoh')).toContain("Your Hero's strength is 6, but Pharaoh's protected from him. So against Pharaoh, a lone Hero's strength counts as zero.");
    expect(text('t1-sibbechai')).toContain("Sibbechai's protected from giants");
    expect(text('t1-catch-line')).toContain("Royal Parade's strength 3 counts as zero too");
    expect(text('t1-catch-line')).toMatch(/keep Royal Parade for later/);
    expect(text('t1-band')).toContain('Loyalty of Jonathan says: Hero may band to a purple hero.');
    expect(text('t1-band-numbers')).toContain("neither one's alone");
    expect(text('t1-band-numbers')).toContain("14 against Pharaoh's toughness 6");
    expect(text('t1-end-turn')).toContain('the table moved on to Discard by itself');
    expect(text('t1-soul')).toMatch(/One rescued, three to go/);
  });

  // Players mixed up the two protections (Tim, 12/29): each is said for what
  // it stops, the two are compared where they differ, and the end sums up.
  it('tell protection from Heroes and protection from harm apart', () => {
    expect(text('welcome')).toContain('read what comes after "protected from"');
    expect(text('t1-pharaoh')).toContain('A lone Hero is in battle with no other Hero');
    expect(text('t1-pharaoh')).toContain('The same goes for enhancements your lone Hero uses');
    expect(text('t3-protected')).toContain("Protection from harm stops abilities, not numbers");
    expect(text('t5-harm')).toContain("A negate isn't harm, because it stops an ability and not the card");
    expect(text('outro')).toContain("Protected from lone Heroes means a Hero who's alone can't touch that card");
    expect(text('outro')).toContain('Protected from harm stops evil abilities on good cards, and good abilities on evil cards. Strength still counts.');
    expect(text('outro')).toContain('Any card can be protected, not only characters');
  });

  it('teach harm by alignment, protecting your own Hero first, and what "Cannot be prevented" gets past', () => {
    expect(text('t3-block')).toBe("They block with the Egyptian Charioteers. There's no evil weapon in battle, so their protection is off.");
    // Harm is named once, at the choice (Tim, 12/03).
    expect(text('t3-numbers')).not.toContain('harm');
    expect(text('t3-enhance')).toBe("An evil card's ability targeting your Hero is called harm. Think about what they could do next, then play an enhancement.");
    expect(text('t3-protected')).toContain("protected from harm now, so evil cards' abilities can't target him");
    expect(text('t3-protected')).toContain('No negate stops a Dominant, but protection still holds');
    expect(text('t3-parade')).toBe('Their strength 6 still beats his toughness 6, so both would be discarded by mutual destruction. Play Royal Parade to make his toughness 9.');
    // Make Bricks is named after the battle only to a learner who saw it in
    // the trap (Tim, 12/03): the reveal is a route of its own, taken when the
    // trap was taken back.
    const seen = step('t3-seen');
    if (seen.kind !== 'branch') throw new Error('a branch');
    expect(seen.routes).toEqual([{ id: 'saw-bricks', when: { type: 'tookBack', branch: 't3-order' } }]);
    expect(routeOf('t3-seen', 'saw-bricks')).toEqual(['t3-reveal']);
    expect(text('t3-reveal')).toContain("Bravery of David kept your Hero protected, so their Make Bricks couldn't have targeted him.");
    expect(text('t3-reveal')).toContain('only gets it past a prevent, not past protection');
    const reveal = step('t3-reveal');
    if (reveal.kind !== 'say') throw new Error('a say step');
    expect(reveal.bubbles[0].preview).toEqual(theirs('Make Bricks'));
    // The line after names Make Bricks alone, so it shows it too.
    expect(reveal.bubbles[1].text).toMatch(/^Make Bricks can't be prevented/);
    expect(reveal.bubbles[1].preview).toEqual(theirs('Make Bricks'));
    // Turn 5's pass names no card in their hand: Make Bricks is told only to
    // a learner who has seen it (Tim, 12/03).
    const pass = step('t5-strength-pass');
    if (pass.kind !== 'opponent') throw new Error('an opponent step');
    expect(pass.bubble?.text).not.toContain('Make Bricks');
    expect(pass.bubble?.preview).toEqual(theirs('Philistine Charioteers'));
    expect(text('t3-soul')).toBe('The Charioteers are defeated, and they give up their Lost Soul. Two rescued, two to go! (Normally, games are played to 5 Lost Souls.)');
  });

  // The Sword lies under the Charioteers on the table, where a phone shows
  // only its edge (it is read there by press and hold). So every line that
  // names it, or the weapon they carry, shows the Sword in the preview.
  it('show the Sword in the preview on every line that names it', () => {
    const sword = theirs("Ishbibenob's Sword");
    const naming = lesson.steps.flatMap((s) => bubblesOf(s).filter((b) => /Sword/.test(b.text)).map((b) => [s.id, b.preview] as const));
    expect(naming.map(([id]) => id)).toEqual(['t4-prepares', 't5-block', 't5-sword']);
    for (const [id, preview] of naming) expect(preview, id).toEqual(sword);
    const weapon = step('t4-weapon');
    if (weapon.kind !== 'say') throw new Error('a say step');
    expect(weapon.bubbles[0].preview).toEqual(sword);
    // The refusals that name it, too, over the step's own preview.
    const refusals = lesson.steps.flatMap((s) => (s.kind === 'do' ? (s.notThisCard ?? []).filter((n) => /Sword/.test(n.line)).map((n) => [s.id, n.preview] as const) : []));
    expect(refusals.map(([id]) => id)).toEqual(['t5-stones-discard']);
    for (const [id, preview] of refusals) expect(preview, id).toEqual(sword);
  });

  it('teach a weapon kept, and the right Herod against a lone Hero', () => {
    expect(text('t4-weapon')).toBe(`A warrior ${LINE_ICONS.warrior.char} can equip one weapon ${LINE_ICONS.weapon.char}, and that weapon becomes attached to them.`);
    expect(text('t4-attack')).toBe("Moses attacks from their hand. He's 10 / 10.");
  });

  it('teach the two ways past protection from harm, and finish with Son of God', () => {
    // Their protection is said once they block, not at the start of the turn (Tim, 12/03).
    expect(text('t5-start')).not.toContain('protected from harm');
    // Four turns of "your Heroes are purple", and then a gold one.
    // And Sling, which every one of them can use: one shared brigade is enough (REG p. 97).
    expect(text('t5-start')).toBe('Your turn. These are the three cards you drew. Gideon is gold, like Strength. Sling has two brigades, gold and purple. Matching one is enough, so any of your Heroes can use it.');
    expect(text('t5-numbers')).toContain("Their Charioteers carry an evil weapon, so in battle they're protected from harm.");
    expect(text('t5-numbers')).toContain("Their strength 9 beats your Hero's toughness 6, and his strength 6 can't beat their toughness 10.");
    expect(text('t5-goal-gideon')).toContain("Let's find a way to win this battle");
    expect(text('t5-soul')).toMatch(/Three rescued, one to go/);
    expect(text('t5-son-of-god')).toContain('Negate and rescue a Lost Soul.');
    expect(text('outro')).toContain("Next lesson, we'll learn about Fortresses, Artifacts and the Reserve. Good game!");
  });

  it('say the target at the start, name the last lesson, and say the learner runs their turns now', () => {
    const opening = text('welcome');
    expect(opening).toContain('The first person to rescue 4 Lost Souls wins');
    expect(opening).toContain('Last lesson taught about Lost Souls');
    expect(opening).toMatch(/run your own turns/);
  });
});
