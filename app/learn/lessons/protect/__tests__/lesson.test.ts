import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { LESSON_ABILITY_CARDS } from '@/app/learn/lessons/lessonAbilityCards';
import { planSpeech } from '../../../components/baboonyTimMotion';
import { flattenExpectations } from '../../../runner/expectations';
import { scriptAt } from '../../../runner/lessonRunner';
import { readingTimeMs } from '../../../runner/opponentPacing';
import { LINE_ICONS, type Bubble, type CardRef, type LessonTarget, type Step } from '../../types';
import { ALL_LESSON_CARDS, toDeckData } from '../../cards';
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
      if (a.type === 'playToTerritory' || a.type === 'discard' || a.type === 'moveCard' || a.type === 'setNote' || a.type === 'arrange' || a.type === 'underdeck' || a.type === 'soulFromDeck') refs.push(a.card);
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
    for (const name of ['Joab', 'Sibbechai', 'Loyalty of Jonathan', 'Royal Parade']) expect(card(name).brigade, name).toBe('Purple');
    for (const name of ['Loyalty of Jonathan', 'Royal Parade']) expect(card(name).type, name).toBe('GE');
    for (const name of ['Prison Keepers', 'Roman Spearman']) {
      expect(card(name).type, name).toBe('Evil Character');
      expect(card(name).brigade, name).toBe('Gray');
    }
  });

  it('still say the words he reads out', () => {
    expect(ability('Pharaoh, Hard Hearted')).toBe('Protected from lone heroes.');
    expect(ability('Sibbechai')).toBe('This Hero is immune to giants.');
    expect(ability('Loyalty of Jonathan')).toBe('Hero may band to a purple hero.');
    expect(ability('Son of God')).toBe('Negate and rescue a Lost Soul.');
    expect(card('Son of God').key).toBe('son-of-god-negate');
    expect(card('Son of God').type).toBe('Dominant');
    // The battles he explains by the numbers alone.
    for (const name of ['Joab', 'Royal Parade', 'Prison Keepers', 'Roman Spearman', 'Caleb', 'Hands Held Up', "Esau's Anger", 'Aaron', 'Bezalel']) {
      expect(ability(name), name).toBe('');
    }
  });

  it('have no right-click abilities registered under their names', () => {
    for (const c of cards) {
      if (LESSON_ABILITY_CARDS.includes(c.name)) continue;
      expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
    }
  });

  // The site owner's cast: no red and no evil gold. The learner plays purple
  // mighty men and blocks with gray; the opponent keeps its White Heroes.
  it('keep the cast: purple Heroes and gray blockers for you, White Heroes for them', () => {
    for (const c of cards) {
      expect(c.brigade, c.name).not.toMatch(/red/i);
      expect(c.brigade, c.name).not.toBe('Evil Gold');
    }
    for (const c of decks[LEARNER].filter((x) => x.type === 'Hero')) expect(c.brigade, c.name).toBe('Purple');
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
    expect(dealt(LEARNER)).toEqual(['Joab', 'Sibbechai', 'Loyalty of Jonathan', 'Royal Parade', 'Prison Keepers', 'Roman Spearman', 'Son of God', "Esau's Anger"]);
    expect(dealt(OPPONENT)).toEqual(['Pharaoh, Hard Hearted', 'Caleb', 'Hands Held Up', 'Aaron', 'Bezalel', 'Miriam', 'Aholiab', 'Jochebed']);
    // The souls come up before the eighth card, so they land in the Land of Bondage.
    expect(decks[LEARNER].slice(0, 2).every((c) => c.type === 'Lost Soul')).toBe(true);
    expect(decks[OPPONENT][0].type).toBe('Lost Soul');
  });

  // The whole game's draws, so the next part of the script only adds steps.
  it('draw what each turn needs, on every turn of the game', () => {
    const deckAt = (id: string, seat: 0 | 1) => scriptAt(lesson, ids.indexOf(id)).decks[seat].map((c) => c.name);
    // Turn 2: the Egyptian Charioteers and Make Bricks, with a soul among them.
    expect(deckAt('t1-end-turn', OPPONENT).slice(0, 4)).toEqual(['Egyptian Charioteers', soul('Shepherds'), 'Make Bricks', 'Seventy Elders']);
    // Turn 3: Bravery of David and the two Herods.
    expect(deckAt('t2-end', LEARNER).slice(0, 3)).toEqual(['Bravery of David', 'Herod Archelaus', 'Herod Agrippa']);
    // Turn 4: Moses, the Philistine Charioteers and their Sword, with two souls among them.
    expect(deckAt('t2-prepares', OPPONENT).slice(0, 5)).toEqual([soul('Widow'), 'Moses', soul('Shut Door'), 'Philistine Charioteers', "Ishbibenob's Sword"]);
    // Turn 5: Abishai, Five Smooth Stones and Shields of Gold.
    const learnerAfterTurn3 = deckAt('t2-end', LEARNER).slice(3);
    expect(learnerAfterTurn3.slice(0, 3)).toEqual(['Abishai', 'Five Smooth Stones', 'Shields of Gold']);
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

  it('are the learner going first, running their own phases, with the refusal lines for the phase bar', () => {
    expect(lesson.id).toBe('protect');
    expect(lesson.learnerSeat).toBe(0);
    expect(lesson.firstSeat).toBe(0);
    expect(lesson.learnerRunsPhases).toBe(true);
    expect(lesson.phaseRefusals).toEqual({
      back: 'A turn only moves forward.',
      skip: 'One phase at a time. Next is {next}.',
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
    const CHOICES: Record<string, string[]> = {
      't1-to-battle': ['card 0:Joab', 'card 0:Sibbechai', 'phase battle'],
      't1-attack': ['card 0:Joab', 'card 0:Sibbechai'],
      't1-enhance': ['card 0:Loyalty of Jonathan', 'card 0:Royal Parade'],
      // Both are named, but one of them is in battle already: the other joins.
      't1-band': ['card 0:Joab', 'card 0:Sibbechai'],
      't2-blocker': ['card 0:Prison Keepers', 'card 0:Roman Spearman', 'battle-lost'],
    };
    for (const s of lesson.steps) {
      if (s.kind !== 'do') continue;
      const things = [...new Set([
        ...(s.allow.moves ?? []).map((m) => `card ${m.card.seat}:${m.card.name}`),
        ...(s.allow.menu ?? []).map((m) => `menu ${m.card.seat}:${m.card.name}`),
        ...(s.allow.controls ?? []),
        ...phasesOf(s).map((p) => `phase ${p}`),
      ])];
      if (CHOICES[s.id]) expect(things, s.id).toEqual(CHOICES[s.id]);
      else expect(things.length, s.id).toBe(1);
      expect(s.expect.length, s.id).toBeGreaterThan(0);
    }
    expect(Object.keys(CHOICES).every((id) => ids.includes(id))).toBe(true);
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
    expect(perTurn.get(0)).toEqual(['upkeep', 'preparation', 'battle']);
  });

  // A step that acts out a card's ability decides nothing: the "thinking" sign
  // has nothing to say. Caleb going home after a soul is given up is one.
  it("mark as an ability's effect exactly the steps where the opponent decides nothing", () => {
    const effects = lesson.steps.filter((s) => s.kind === 'opponent' && s.abilityEffect).map((s) => s.id);
    expect(effects).toEqual(['t2-small-held', 't2-none-held']);
    for (const s of lesson.steps) {
      if (s.kind !== 'opponent' || !s.abilityEffect) continue;
      for (const a of s.actions) expect(['moveCard', 'arrange'], s.id).toContain(a.type);
    }
  });

  it('change turns in three beats: the opponent ends, then the cards the learner drew are ringed', () => {
    const ends = lesson.steps.flatMap((s, i) => (s.kind === 'opponent' && s.actions.some((a) => a.type === 'endTurn') ? [i] : []));
    expect(ends.map((i) => lesson.steps[i].id)).toEqual(['t2-end']);
    for (const i of ends) {
      const end = lesson.steps[i];
      if (end.kind !== 'opponent') throw new Error('an opponent step');
      expect(end.actions, end.id).toEqual([{ type: 'endTurn' }]);
      expect(end.bubble?.text, end.id).toMatch(/end their turn/);
      expect(end.waitForNext, end.id).toBe('before');
      const next = lesson.steps[i + 1];
      // The script stops after turn 2 for now: turn 3 follows in the next part.
      if (next.kind === 'complete') continue;
      if (next.kind !== 'say') throw new Error(`${next.id} is BaboonyTim speaking`);
      const drawn = scriptAt(lesson, i).decks[LEARNER].filter((c) => c.type !== 'Lost Soul').slice(0, 3).map((c) => c.name);
      expect(next.bubbles[0].pointAt, next.id).toEqual({ kind: 'cards', cards: drawn.map((name) => ({ seat: LEARNER, name })) });
    }
  });

  it("wait for Next after the opponent puts cards in its territory, and nowhere else but a turn's end", () => {
    const waits = lesson.steps.flatMap((s) => (s.kind === 'opponent' && s.waitForNext ? [[s.id, s.waitForNext]] : []));
    expect(waits).toEqual([['t2-prepares', 'after'], ['t2-end', 'before']]);
    for (const s of lesson.steps) {
      if (s.kind !== 'opponent') continue;
      expect(s.waitForNext === 'after', s.id).toBe(s.actions.some((a) => a.type === 'playToTerritory'));
    }
  });

  // The table works its banner out from the numbers, which know nothing of
  // protection. From Pharaoh's block until the band it would be wrong.
  it("override the battle banner from Pharaoh's block until the band, in a phone's width", () => {
    const banners = lesson.steps.filter((s) => s.banner !== undefined).map((s) => [s.id, s.banner]);
    expect(banners.map(([id]) => id)).toEqual(['t1-block', 't1-pharaoh', 't1-sibbechai', 't1-enhance', 't1-catch-line', 't1-band']);
    for (const [id, banner] of banners) {
      expect(banner, id).toBe('Protected from lone heroes');
      expect(banner!.length, id).toBeLessThanOrEqual(30);
    }
    expect(lesson.steps.filter((s) => s.leavesBattleByAbility).map((s) => s.id)).toEqual([]);
  });

  // Their moves are all the script's, and on turns 1 and 2 no route moves a
  // card out of their hand. The learner's hand differs by route (a blocker
  // goes home or is discarded): the whole-script test checks it on each.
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
            : a.type === 'attack' ? a.hero : a.type === 'block' ? a.character : null;
          if (ref?.seat === OPPONENT) hand.delete(ref.name);
        }
      }
      if (!endsTurn(s)) return;
      atTurnEnd.push(hand.size);
      // The learner ending their turn hands the draw to the opponent.
      if (scriptAt(lesson, i).turnSeat === LEARNER) draw(3);
    });
    expect(atTurnEnd).toEqual([7, 7]);
  });

  it('end on a short list of what was covered', () => {
    const done = lesson.steps[lesson.steps.length - 1];
    if (done.kind !== 'complete') throw new Error('the last step is the end screen');
    expect(done.learned.length).toBeGreaterThanOrEqual(3);
    expect(done.learned.length).toBeLessThanOrEqual(5);
    expect(`You learned: ${done.learned.join(' · ')}`.length).toBeLessThanOrEqual(80);
  });
});

describe('Protect lesson: branches and rewinds', () => {
  const branches = lesson.steps.filter((s) => s.kind === 'branch');

  it("put a route's steps straight after its branch, each naming a real branch and route", () => {
    expect(branches.map((b) => b.id)).toEqual(['t1-immune', 't1-catch', 't2-block']);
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
    expect(rewinds.map(({ s }) => s.id)).toEqual(['t1-catch-back']);
    for (const { s, i } of rewinds) {
      if (s.kind !== 'rewind') continue;
      expect(s.route, s.id).toBeDefined();
      const to = ids.indexOf(s.to);
      expect(to, s.id).toBeGreaterThanOrEqual(0);
      expect(to, s.id).toBeLessThan(i);
      expect(lesson.steps[to].kind, s.id).toBe('do');
      // The rewind is the route's last step: its lines all come first, as the
      // route is forgotten once the rewind lands.
      expect(lesson.steps[i + 1]?.route?.branch, s.id).not.toBe(s.route!.branch);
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
      const atRewind = scriptAt(lesson, i, { [s.route.branch]: s.route.id });
      expect(atRewind.decks, s.id).toEqual(scriptAt(lesson, ids.indexOf(s.to)).decks);
    });
  });

  // Immune is read off Sibbechai's card only when he is the one in battle,
  // where "Pharaoh isn't a giant" answers a question the learner has. Joab's
  // attacker hears nothing about giants. The catch rewinds to the choice
  // after it, so the line is never said twice.
  it('say the immune line only on the route where Sibbechai is in battle', () => {
    expect(ids.slice(ids.indexOf('t1-pharaoh'), ids.indexOf('t1-enhance'))).toEqual(['t1-pharaoh', 't1-immune', 't1-sibbechai']);
    const pharaohLine = step('t1-pharaoh');
    if (pharaohLine.kind !== 'say') throw new Error('a say step');
    expect(pharaohLine.bubbles.map((b) => b.text).join(' ')).not.toMatch(/immune|giant/i);
    const branch = step('t1-immune');
    if (branch.kind !== 'branch') throw new Error('a branch');
    expect(branch.routes).toEqual([{ id: 'sibbechai', when: { type: 'cardInBattle', card: { seat: LEARNER, name: 'Sibbechai' }, side: LEARNER } }]);
    const line = step('t1-sibbechai');
    if (line.kind !== 'say') throw new Error('a say step');
    expect(line.route).toEqual({ branch: 't1-immune', id: 'sibbechai' });
    expect(line.bubbles).toEqual([
      { text: "Sibbechai's immune to giants. Immune means the same as protected, but Pharaoh isn't a giant.", mood: 'happy', pointAt: { kind: 'card', card: { seat: LEARNER, name: 'Sibbechai' } }, preview: undefined },
    ]);
    // No other line mentions giants or immunity.
    for (const s of lesson.steps) {
      if (s.id === 't1-sibbechai') continue;
      for (const l of linesOf(s)) expect(l, s.id).not.toMatch(/immune|giant/i);
    }
    // The catch's rewind lands after the immune line.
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
    expect(routeOf('big')).toEqual(['t2-big-pass']);
    expect(routeOf('small')).toEqual(['t2-small-discard', 't2-small-lost', 't2-small-soul', 't2-small-held']);
    expect(routeOf('none')).toEqual(['t2-none-soul', 't2-none-held']);
    // The weaker choices hear what would have held.
    for (const id of ['t2-small-held', 't2-none-held']) expect(text(id), id).toBe("Prison Keepers would've held Caleb: his strength 8 can't beat their toughness 12.");
    // The big blocker holds, and the line doesn't peek at their hand.
    expect(text('t2-big-pass')).toBe("Caleb's strength 8 can't beat Prison Keepers' toughness 12. They pass, and nobody's rescued.");
    const pass = step('t2-big-pass');
    if (pass.kind !== 'opponent') throw new Error('an opponent step');
    expect(pass.actions[0]).toEqual({ type: 'concedeBattle', as: 'attacker' });
  });
});

describe("Protect lesson: BaboonyTim's lines", () => {
  const steps = [...lesson.steps, { id: 'stopped', kind: 'say', bubbles: [lesson.stopped] } as Step];
  const all = steps.flatMap(linesOf);
  // A card's own words, read out, count as one sentence.
  const abilities = cards.map((c) => c.ability).filter((a) => a.includes('. '));

  it('are one or two short sentences', () => {
    for (const s of steps) {
      for (const line of linesOf(s)) {
        const spoken = abilities.reduce((l, a) => l.replace(a, 'X.'), line);
        const sentences = spoken.split(/[.!?]+(?:\s|$)/).filter((x) => x.trim() !== '');
        expect(sentences.length, `${s.id}: ${line}`).toBeLessThanOrEqual(2);
        expect(line.length, `${s.id}: ${line}`).toBeLessThanOrEqual(125);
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
    const shortNames = ['Pharaoh', 'Keepers', 'Spearman', 'Loyalty'];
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

  it('show the good enhancement icon where the enhancements are first offered', () => {
    expect(text('t1-enhance')).toContain(`a good enhancement ${LINE_ICONS.goodEnhancement.char}`);
  });

  it('give the refusals the spec asks for, each where it can come up', () => {
    const own = (id: string, name: string) => doStep(id).notThisCard?.find((n) => n.card.name === name)?.line;
    const KEEP_SON = 'Keep Son of God for your winning soul.';
    expect(own('t1-to-battle', 'Prison Keepers')).toBe("Keep Evil Characters in your hand, where they can't see them coming.");
    expect(own('t1-to-battle', 'Roman Spearman')).toBe("Keep Evil Characters in your hand, where they can't see them coming.");
    expect(own('t1-to-battle', 'Joab')).toBe('Attacks happen in the Battle Phase, so go on to Battle first.');
    expect(own('t1-attack', 'Prison Keepers')).toBe('Heroes attack. Evil Characters block.');
    expect(own('t1-attack', 'Son of God')).toBe(KEEP_SON);
    expect(own('t1-enhance', 'Sibbechai')).toBe('A second Hero needs a band ability to join. Read your cards.');
    expect(own('t1-enhance', 'Son of God')).toBe(KEEP_SON);
    // On their turn.
    expect(own('t2-blocker', 'Son of God')).toBe(KEEP_SON);
    expect(own('t2-blocker', 'Royal Parade')).toBe("An Evil Character can't use a good enhancement.");
    expect(own('t2-blocker', 'Joab')).toBe('Heroes attack. Evil Characters block.');
    expect(own('t2-small-discard', 'Prison Keepers')).toBe('A second blocker needs a band ability to join.');
    expect(own('t2-small-lost', 'Prison Keepers')).toBe('A second blocker needs a band ability to join.');
  });

  // What the lesson is for (the course roadmap; the plan the site owner
  // approved on 2026-12-02).
  it('teach protection from lone heroes, immune, and a band to get past it', () => {
    expect(text('t1-upkeep')).toContain('this time you move the phase bar yourself');
    expect(text('t1-preparation')).toContain('Nothing happens in Upkeep today');
    expect(text('t1-territory')).toContain('Heroes can attack from your hand or your territory');
    expect(text('t1-attack')).toContain("let's rescue a soul");
    expect(text('t1-pharaoh')).toContain("Pharaoh's protected from lone heroes. The numbers say 6, but against him a lone Hero's strength counts as zero.");
    expect(text('t1-sibbechai')).toContain('Immune means the same as protected');
    expect(text('t1-catch-line')).toContain("Royal Parade's strength 3 counts as zero too");
    expect(text('t1-catch-line')).toMatch(/keep Royal Parade for later/);
    expect(text('t1-band')).toContain('Loyalty of Jonathan says: Hero may band to a purple hero.');
    expect(text('t1-band-numbers')).toContain("neither one's alone");
    expect(text('t1-band-numbers')).toContain("14 against Pharaoh's toughness 6");
    expect(text('t1-end-turn')).toContain('the table moved on to Discard by itself');
    expect(text('t1-soul')).toMatch(/One rescued, three to go/);
  });

  it('say the target at the start, name the last lesson, and say the learner runs their turns now', () => {
    const opening = text('welcome');
    expect(opening).toContain('First to rescue four Lost Souls wins');
    expect(opening).toContain('Last time was Lost Souls');
    expect(opening).toMatch(/run your own turns/);
  });
});
