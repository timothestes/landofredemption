import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { getLessonSetup } from '@/app/play/lesson/lessonHost';
import { planSpeech } from '../../../components/baboonyTimMotion';
import { scriptAt } from '../../../runner/lessonRunner';
import { readingTimeMs } from '../../../runner/opponentPacing';
import { LINE_ICONS, type Bubble, type CardRef, type LessonTarget, type Step } from '../../types';
import { ALL_LESSON_CARDS, toDeckData } from '../../cards';
import { LESSONS } from '../../registry';
import { dominantsLesson as lesson } from '../lesson';

const decks = lesson.seats.map((s) => s.deck);
// This lesson's own cards: the ones in its two decks, once each.
const cards = [...new Set(decks.flat())];
const card = (name: string) => cards.find((x) => x.name === name)!;
const ability = (name: string) => card(name).ability;

function bubblesOf(step: Step): Bubble[] {
  if (step.kind === 'say') return step.bubbles;
  return step.bubble ? [step.bubble] : [];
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
    for (const n of s.notThisCard ?? []) refs.push(n.card);
    for (const e of s.expect.flatMap((x) => (x.type === 'anyOf' ? x.of : [x]))) {
      if (e.type === 'cardInZone' || e.type === 'cardInBattle' || e.type === 'note') refs.push(e.card);
    }
  }
  if (s.kind === 'opponent') {
    for (const a of s.actions) {
      if (a.type === 'playToTerritory' || a.type === 'discard' || a.type === 'moveCard' || a.type === 'setNote' || a.type === 'arrange' || a.type === 'underdeck') refs.push(a.card);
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

/** Who plays each Dominant, in order: the seat, the card, and the step that puts it on the table. */
function dominantsPlayed(): Array<[string, CardRef]> {
  const played: Array<[string, CardRef]> = [];
  for (const s of lesson.steps) {
    if (s.kind === 'opponent') {
      for (const a of s.actions) if (a.type === 'playToTerritory' && card(a.card.name).type === 'Dominant') played.push([s.id, a.card]);
    }
    if (s.kind === 'do') {
      for (const m of s.allow.moves ?? []) if (m.from.zone === 'hand' && card(m.card.name).type === 'Dominant') played.push([s.id, m.card]);
    }
  }
  return played;
}

describe('dominants lesson: its cards', () => {
  it('are teaching cards, each with its own name', () => {
    for (const c of cards) expect(ALL_LESSON_CARDS, c.name).toContain(c);
    expect(new Set(cards.map((c) => c.name)).size).toBe(cards.length);
  });

  // The card data is generated from the Forge, so an edit there can change a
  // number or a word under a line BaboonyTim says.
  it('still have the numbers he adds up', () => {
    const numbers = (name: string) => `${card(name).strength}/${card(name).toughness}`;
    expect(numbers('Jacob')).toBe('10/10');
    expect(numbers('Esau')).toBe('12/12');
    expect(numbers("Jacob's Ladder")).toBe('4/4');
    expect(numbers("Esau's Anger")).toBe('3/3');
    expect(numbers('Abishai')).toBe('8/8');
    expect(numbers("Pharaoh's Butler")).toBe('1/2');
    expect(numbers('Laban')).toBe('6/12');
    expect(numbers('Benaiah')).toBe('8/8');
    expect(numbers('Tall Egyptian')).toBe('9/9');
    expect(numbers('Royal Parade')).toBe('3/3');
    expect(numbers('Ruthless')).toBe('3/3');
    expect(numbers('Abraham')).toBe('8/8');
    expect(card("Jacob's Ladder").brigade).toBe(card('Jacob').brigade);
    expect(card("Esau's Anger").brigade).toBe(card('Esau').brigade);
    expect(card('Ruthless').brigade).toBe(card('Tall Egyptian').brigade);
    // The site owner, 2026-11-28: blue Genesis heroes, and an evil brigade
    // the earlier lessons did not use.
    for (const name of ['Jacob', 'Abraham', 'Isaac', "Jacob's Ladder"]) expect(card(name).brigade, name).toBe('Blue');
    for (const name of ['Esau', 'Laban', "Esau's Anger"]) expect(card(name).brigade, name).toBe('Brown');
  });

  it('still say the words he reads out', () => {
    expect(ability('Pillar of Fire')).toBe('Underdeck an evil card (except a character).');
    expect(ability('Christian Martyr')).toBe('Discard a Hero.');
    expect(ability('Angel of the Lord')).toBe('Discard an Evil Character.');
    expect(ability('Son of God')).toBe('Rescue a Lost Soul.');
    expect(ability('New Jerusalem')).toBe('Copy the last good Dominant played during this phase.');
    expect(ability('Burial')).toBe('Underdeck any number of Lost Souls.');
    expect(card('Burial').type).toBe('Dominant');
    expect(card('Burial').alignment).toBe('Evil');
    for (const name of ['Pillar of Fire', 'Angel of the Lord', 'Son of God', 'New Jerusalem']) {
      expect(card(name).type, name).toBe('Dominant');
      expect(card(name).alignment, name).toBe('Good');
    }
    expect(card('Christian Martyr').type).toBe('Dominant');
    expect(card('Christian Martyr').alignment).toBe('Evil');
    // The battles he explains by the numbers alone, and "it has no ability".
    for (const name of ['Jacob', 'Esau', "Jacob's Ladder", "Esau's Anger", 'Abishai', "Pharaoh's Butler", 'Laban', 'Benaiah', 'Tall Egyptian', 'Royal Parade', 'Ruthless', 'Abraham', 'Isaac']) {
      expect(ability(name), name).toBe('');
    }
  });

  it('have no right-click abilities registered under their names', () => {
    for (const c of cards) expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
  });
});

describe('dominants lesson: the decks', () => {
  it('name each card once per seat', () => {
    for (const deck of decks) expect(new Set(deck.map((c) => c.name)).size).toBe(deck.length);
  });

  it('hold the Lost Souls the game needs', () => {
    expect(decks[0].filter((c) => c.type === 'Lost Soul')).toHaveLength(2);
    expect(decks[1].filter((c) => c.type === 'Lost Soul')).toHaveLength(4);
  });

  it('deal a full hand of eight to both seats', () => {
    expect(lesson.seats.map((s) => s.handSize)).toEqual([8, 8]);
  });

  it('turn into the deck JSON the game server deals from, in dealt order', () => {
    lesson.seats.forEach((seat) => {
      const rows = JSON.parse(toDeckData(seat.deck));
      expect(rows.map((r: { cardName: string }) => r.cardName)).toEqual(seat.deck.map((c) => c.name));
      for (const row of rows) expect(row.cardSet).toBe('Lesson');
    });
  });

  it('is registered fourth, and fits the caps create_lesson_game puts on a visitor\'s game', () => {
    expect(LESSONS.map((e) => e.lesson.id).slice(0, 4)).toEqual(['first-battle', 'band-and-negate', 'interrupt-and-prevent', 'dominants']);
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
    expect(end.decks[0].filter((c) => c.name !== 'Ruthless' && c.type !== 'Lost Soul').length).toBeGreaterThan(0);
    expect(end.decks[1].filter((c) => c.name !== "Esau's Anger").length).toBeGreaterThan(0);
  });

  // The cards that go under a deck, and the script's idea of each deck takes
  // them at its bottom: Esau's Anger, Ruthless, and the learner's two souls.
  it('put Esau\'s Anger under their deck, and Ruthless and your souls under yours, and the script\'s decks follow', () => {
    const underdecked = lesson.steps.flatMap((s) => {
      if (s.kind === 'opponent') return s.actions.flatMap((a) => (a.type === 'underdeck' ? [[s.id, 'script', a.card.seat, a.card.name]] : []));
      if (s.kind === 'do') return (s.allow.menu ?? []).filter((m) => m.item === 'bottom-of-deck').map((m) => [s.id, 'menu', m.card.seat, m.card.name]);
      return [];
    });
    const prisoner = decks[0].find((c) => c.name.includes('"Prisoner"'))!.name;
    const shutDoor = decks[0].find((c) => c.name.includes('"Shut Door"'))!.name;
    expect(underdecked).toEqual([
      ['underdeck-anger', 'menu', 1, "Esau's Anger"],
      ['pillar-underdecks', 'script', 0, 'Ruthless'],
      ['bury-first', 'menu', 0, prisoner],
      ['bury-second', 'menu', 0, shutDoor],
    ]);
    const end = scriptAt(lesson, lesson.steps.length);
    expect(end.decks[0].slice(-3).map((c) => c.name)).toEqual(['Ruthless', prisoner, shutDoor]);
    expect(end.decks[1].at(-1)?.name).toBe("Esau's Anger");
    // Each is in play, not in its deck, when its step begins: the table counts
    // an underdeck as done once the card is in its deck, so one never drawn
    // would pass for done. And a Bottom of Deck step's goal is that very card
    // in that deck, which is what the script's idea of the deck assumes.
    for (const [id, , seat, name] of underdecked as Array<[string, string, 0 | 1, string]>) {
      const i = ids.indexOf(id);
      expect(scriptAt(lesson, i).decks[seat].map((c) => c.name), id).not.toContain(name);
      const s = step(id);
      if (s.kind === 'do') expect(s.expect, id).toEqual([{ type: 'cardInZone', card: { seat, name }, zone: 'deck', seat }]);
    }
  });
});

describe('dominants lesson: the steps', () => {
  it('have unique ids and end on the completion screen', () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(lesson.steps.filter((s) => s.kind === 'complete')).toHaveLength(1);
    expect(lesson.steps[lesson.steps.length - 1].kind).toBe('complete');
  });

  it('refer only to cards in that seat\'s deck', () => {
    for (const s of lesson.steps) {
      for (const ref of refsOf(s)) {
        expect(decks[ref.seat].some((c) => c.name === ref.name), `${s.id}: ${ref.name} (seat ${ref.seat})`).toBe(true);
      }
    }
  });

  // Heavily scripted: one card, one control, or one card menu in every step.
  it('allow exactly one thing in every do step, and expect something', () => {
    for (const s of lesson.steps) {
      if (s.kind !== 'do') continue;
      const things = new Set([
        ...(s.allow.moves ?? []).map((m) => `card ${m.card.seat}:${m.card.name}`),
        ...(s.allow.menu ?? []).map((m) => `menu ${m.card.seat}:${m.card.name}`),
        ...(s.allow.controls ?? []),
      ]);
      expect(things.size, s.id).toBe(1);
      expect(s.expect.length, s.id).toBeGreaterThan(0);
    }
  });

  it('open the card menu for Bottom of Deck: on Esau\'s Anger, then on each of your Lost Souls, with the gesture hint', () => {
    const menus = lesson.steps.flatMap((s) =>
      s.kind === 'do' ? (s.allow.menu ?? []).map((m) => [s.id, m.card.seat, m.from.zone, m.item, s.bubble.hint]) : [],
    );
    expect(menus).toEqual([
      ['underdeck-anger', 1, 'battle', 'bottom-of-deck', 'card-menu'],
      ['bury-first', 0, 'land-of-bondage', 'bottom-of-deck', 'card-menu'],
      ['bury-second', 0, 'land-of-bondage', 'bottom-of-deck', 'card-menu'],
    ]);
    const hinted = lesson.steps.filter((s) => bubblesOf(s).some((b) => b.hint)).map((s) => s.id);
    expect(hinted).toEqual(['underdeck-anger', 'bury-first', 'bury-second']);
    for (const id of hinted) {
      const s = step(id);
      if (s.kind !== 'do') throw new Error('a do step');
      for (const line of [s.bubble.text, ...s.notThatOne, ...(s.notThisCard ?? []).map((n) => n.line)]) expect(line, id).toMatch(/card menu/);
      expect(text(id), id).toMatch(/choose Bottom of Deck/);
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

  // A step that acts out a rule (a Dominant discarded once played) or only
  // tidies a territory decides nothing: the "thinking" sign has nothing to say.
  it('mark as an ability\'s effect exactly the steps where the opponent decides nothing', () => {
    const effects = lesson.steps.filter((s) => s.kind === 'opponent' && s.abilityEffect).map((s) => s.id);
    expect(effects).toEqual(['angel-discarded', 'burial-discarded', 'no-rescue-4', 'son-of-god-discarded', 'new-jerusalem-discarded']);
    for (const s of lesson.steps) {
      if (s.kind !== 'opponent' || !s.abilityEffect) continue;
      for (const a of s.actions) expect(['moveCard', 'arrange'], s.id).toContain(a.type);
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

  it('wait for Next after the opponent puts a card in its territory, and nowhere else but a turn\'s end', () => {
    const waits = lesson.steps.flatMap((s) => (s.kind === 'opponent' && s.waitForNext ? [[s.id, s.waitForNext]] : []));
    expect(waits).toEqual([
      ['opp-prepares-2', 'after'], ['opp-ends-2', 'before'], ['opp-plays-martyr', 'after'], ['opp-plays-pillar', 'after'], ['opp-ends-4', 'before'],
    ]);
    for (const s of lesson.steps) {
      if (s.kind !== 'opponent') continue;
      expect(s.waitForNext === 'after', s.id).toBe(s.actions.some((a) => a.type === 'playToTerritory'));
    }
  });

  it('give their own banner line to the Special Initiative steps, short enough for a phone', () => {
    const banners = lesson.steps.filter((s) => s.banner !== undefined).map((s) => [s.id, s.banner]);
    expect(banners).toEqual([
      ['their-chance-2', 'Special Initiative: Opponent'],
      ['their-chance-3', 'Special Initiative: Opponent'],
      ['your-chance-3', 'Special Initiative: You'],
    ]);
    for (const [id, banner] of banners) expect(banner!.length, id).toBeLessThanOrEqual(30);
  });

  it('name the characters an ability takes out of a battle', () => {
    expect(lesson.steps.filter((s) => s.leavesBattleByAbility).map((s) => [s.id, s.leavesBattleByAbility!.map((r) => r.name)])).toEqual([
      ['discard-abishai', ['Abishai']],
      ['discard-laban', ['Laban']],
      ['martyr-discards', ['Jacob']],
    ]);
  });

  it('end on a short list of what was covered', () => {
    const done = lesson.steps[lesson.steps.length - 1];
    if (done.kind !== 'complete') throw new Error('the last step is the end screen');
    expect(done.learned.length).toBeGreaterThanOrEqual(3);
    expect(done.learned.length).toBeLessThanOrEqual(5);
    expect(`You learned: ${done.learned.join(' · ')}`.length).toBeLessThanOrEqual(80);
    expect(done.note).toBeUndefined();
  });

  // The roadmap: Dominants are played by either player, on either turn, in
  // battle or out. Each comes round both ways.
  it('have each side play Dominants, on its own turn and on the other\'s', () => {
    const played = dominantsPlayed().map(([id, ref]) => [id, ref.seat, ref.name, scriptAt(lesson, ids.indexOf(id)).turnSeat]);
    expect(played).toEqual([
      ['play-pillar', 0, 'Pillar of Fire', 0],
      ['play-martyr', 0, 'Christian Martyr', 1],
      ['play-angel', 0, 'Angel of the Lord', 0],
      ['opp-plays-martyr', 1, 'Christian Martyr', 0],
      ['opp-plays-pillar', 1, 'Pillar of Fire', 1],
      ['play-burial', 0, 'Burial', 1],
      ['play-son-of-god', 0, 'Son of God', 0],
      ['play-new-jerusalem', 0, 'New Jerusalem', 0],
    ]);
    // Every one is discarded after it is played, Son of God before New Jerusalem goes down.
    expect(ids.indexOf('son-of-god-discarded')).toBeGreaterThan(ids.indexOf('take-soul-3'));
    expect(ids.indexOf('son-of-god-discarded')).toBeLessThan(ids.indexOf('play-new-jerusalem'));
  });

  // Action Priority (the site owner, 2026-11-28: "If playing a dominant on
  // opponent's turn, we need to give them an opportunity to play a dominant
  // first"): before each Dominant played on the other seat's turn, that seat
  // has the first chance, and passes.
  it('give the player whose turn it is the first chance to play a Dominant', () => {
    const before = (a: string, b: string) => expect(ids.indexOf(a), `${a} before ${b}`).toBeLessThan(ids.indexOf(b));
    for (const [say, pass, play] of [['priority-2', 'opp-passes-2', 'play-martyr'], ['priority-4', 'opp-passes-4', 'play-burial']]) {
      expect(ids.indexOf(pass)).toBe(ids.indexOf(say) + 1);
      expect(ids.indexOf(play)).toBe(ids.indexOf(pass) + 1);
      const p = step(pass);
      if (p.kind !== 'opponent') throw new Error('an opponent step');
      expect(p.actions, pass).toEqual([]);
      expect(text(pass), pass).toMatch(/pass/);
      expect(text(say), say).toMatch(/It is their turn, so they get the first chance to play a Dominant/);
    }
    expect(text('priority-2')).toMatch(/This is called Action Priority/);
    // Turn 4 is where the two part: the learner holds the initiative, yet
    // Action Priority is theirs (Action Priority, p. 90: "regardless of initiative").
    expect(text('priority-4')).toMatch(/even though the initiative is yours/);
    // On the learner's own turn the learner has it first, before theirs.
    expect(ids.indexOf('opp-plays-martyr')).toBe(ids.indexOf('your-priority-3') + 1);
    expect(text('your-priority-3')).toMatch(/It is your turn, so you get the first chance to play another Dominant/);
    before('angel-discarded', 'your-priority-3');
  });

  // Burial (the site owner, 2026-11-28): played before the losing battle
  // ends, so the winning Hero has no soul to rescue.
  it('bury your own Lost Souls before the battle you lose ends, so Benaiah rescues nobody', () => {
    expect(ids.slice(ids.indexOf('pillar-underdecks'), ids.indexOf('opp-ends-4'))).toEqual([
      'pillar-underdecks', 'numbers-4b', 'read-burial', 'priority-4', 'opp-passes-4', 'play-burial', 'bury-first', 'bury-second',
      'burial-discarded', 'discard-blocker', 'concede-4', 'no-rescue-4',
    ]);
    expect(text('read-burial')).toContain('Under its picture it says: Underdeck any number of Lost Souls.');
    const concede = step('concede-4');
    if (concede.kind !== 'do') throw new Error('a do step');
    expect(concede.expect).toEqual([{ type: 'battle', state: 'none' }]);
    expect(text('no-rescue-4')).toMatch(/he rescues nobody/);
    expect(ids).not.toContain('give-soul');
  });
});

describe('dominants lesson: BaboonyTim\'s lines', () => {
  const steps = [...lesson.steps, { id: 'stopped', kind: 'say', bubbles: [lesson.stopped] } as Step];
  // A card's own words, read out, count as one sentence.
  const abilities = cards.map((c) => c.ability).filter((a) => a.includes('. '));

  // Lines the site owner dictated go in word for word, up to 140 characters,
  // as in the second lesson.
  const OWNERS_LINES = [
    "But you have an evil Dominant that could stop him cold. Dominants can be played on your opponent's turn too.",
    'Just not before the first turn, or while another card is still doing what it says. Dominants cannot be played in Special Initiative.',
  ];

  it('are one or two short sentences', () => {
    const all = steps.flatMap(linesOf);
    for (const line of OWNERS_LINES) expect(all).toContain(line);
    for (const s of steps) {
      for (const line of linesOf(s)) {
        const spoken = abilities.reduce((l, a) => l.replace(a, 'X.'), line);
        const sentences = spoken.split(/[.!?]+(?:\s|$)/).filter((x) => x.trim() !== '');
        expect(sentences.length, `${s.id}: ${line}`).toBeLessThanOrEqual(2);
        expect(line.length, `${s.id}: ${line}`).toBeLessThanOrEqual(OWNERS_LINES.includes(line) ? 140 : 125);
      }
    }
  });

  // Phrases the site owner asked to be taken out of the lessons (2026-11-28).
  it('never say "so say so", "it will keep", or that Son of God would be the battle\'s rescue', () => {
    for (const line of steps.flatMap(linesOf)) {
      expect(line).not.toMatch(/so say so/i);
      expect(line).not.toMatch(/it will keep/i);
      expect(line).not.toMatch(/that battle's rescue/i);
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

  it('show a card in the preview whenever they name one', () => {
    const names = [...new Set(decks.flat().filter((c) => c.type !== 'Lost Soul').map((c) => c.name))];
    const shortNames = ['Butler'];
    let naming = 0;
    for (const s of steps) {
      if (s.kind === 'complete') continue;
      const lines = s.kind === 'do'
        ? [s.bubble, ...[...s.notThatOne, ...(s.notThisCard ?? []).map((n) => n.line)].map((t) => ({ ...s.bubble, text: t }))]
        : bubblesOf(s);
      for (const b of lines) {
        if (![...names, ...shortNames].some((n) => b.text.includes(n))) continue;
        naming++;
        const shown = b.preview ?? (b.pointAt?.kind === 'card' ? b.pointAt.card : undefined);
        expect(shown, `${s.id}: ${b.text}`).toBeDefined();
      }
    }
    expect(naming).toBeGreaterThan(80);
  });

  it('point at the banner over the battle when the line is about who has the initiative', () => {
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

  // The Dominant's icon is drawn where each kind is first named: the lamb for
  // a good one, the grim reaper for an evil one.
  it('show the lamb with good Dominants and the grim reaper with evil ones', () => {
    expect(text('read-dominant')).toContain(`A Dominant ${LINE_ICONS.goodDominant.char} is not played on a character`);
    expect(text('read-dominant')).toContain(`Pillar of Fire is a good Dominant ${LINE_ICONS.goodDominant.char}`);
    expect(text('read-martyr')).toContain(`Christian Martyr is an evil Dominant ${LINE_ICONS.evilDominant.char}`);
    expect(text('opp-plays-pillar')).toContain(`a good Dominant ${LINE_ICONS.goodDominant.char}`);
    expect(text('turn-5')).toContain(`New Jerusalem is a good Dominant ${LINE_ICONS.goodDominant.char}`);
    for (const s of steps) {
      for (const line of linesOf(s)) {
        if (line.includes(LINE_ICONS.goodDominant.char)) expect(line, s.id).toMatch(/Dominant/);
        if (line.includes(LINE_ICONS.evilDominant.char)) expect(line, s.id).toMatch(/evil Dominant/);
      }
    }
  });

  // What the lesson is for (the course roadmap, signed off for the site owner
  // on 2026-11-28).
  it('teach what a Dominant is, when it can be played, and that nothing can answer one', () => {
    expect(text('read-dominant')).toMatch(/is not played on a character. You play it from your hand, it does what it says, and it is discarded/);
    expect(text('why-pillar')).toMatch(/its numbers would still count/);
    expect(text('why-pillar')).toMatch(/Underdeck takes it away, numbers and all/);
    expect(text('no-block-2')).toMatch(/Dominants can be played on your opponent's turn too/);
    expect(text('read-martyr')).toMatch(/Good or evil, either player can play any Dominant/);
    expect(text('any-time')).toMatch(/on any turn, in battle or out, with or without the initiative/);
    // The exceptions, REG 11.1 p. 103 and p. 117.
    expect(text('any-time')).toMatch(/not before the first turn, or while another card is still doing what it says/);
    // Special Initiative allows only an enhancement (the site owner, 2026-11-28).
    expect(text('any-time')).toMatch(/Dominants cannot be played in Special Initiative/);
    expect(text('their-chance-2')).toMatch(/Special Initiative lets them play only an enhancement, not a Dominant/);
    // Special Initiative, both ways.
    for (const id of ['their-chance-2', 'their-chance-3', 'your-chance-3']) expect(text(id), id).toMatch(/Special Initiative/);
    expect(text('your-chance-3')).toMatch(/Special Initiative allows only an enhancement, so not your Dominants/);
    // What an enhancement cannot do to a Dominant, said exactly: "cannot be
    // negated" bars interrupts, prevents and negates (p. 18), but an
    // enhancement that says "Discard an evil card" can still take an evil
    // Dominant, which is an evil card.
    for (const id of ['their-chance-2', 'your-chance-3']) {
      expect(text(id), id).toMatch(/no enhancement can interrupt or negate/);
      expect(text(id), id).not.toMatch(/touch/);
    }
    expect(text('they-held')).toMatch(/only one is allowed a turn/);
    expect(text('any-phase')).toMatch(/A Dominant works in any phase/);
  });

  it('teach when to hold Son of God', () => {
    expect(text('hold-son-of-god')).toMatch(/Under its picture it says: Rescue a Lost Soul/);
    // The site owner's words, 2026-11-28, over two bubbles.
    expect(text('hold-son-of-god')).toContain('so many keep it for the winning soul, or if they need to get down to the 8 card hand size limit.');
    expect(text('plan-5')).toMatch(/Holding Son of God pays off/);
    expect(text('copy')).toMatch(/New Jerusalem copies Son of God, on top of your discard pile: Rescue a Lost Soul/);
  });

  it('say the target at the start, name a moment from the last lesson, and end on "Good game"', () => {
    const opening = text('welcome');
    expect(opening).toContain('the first to rescue four Lost Souls wins');
    expect(opening).toContain('Last time a negate stopped a card before it started');
    expect(text('outro')).toMatch(/Good game!$/);
    expect(text('outro')).toMatch(/Lost Souls/);
  });

  // Every lesson ends with Son of God (the site owner, 2026-11-27); here Son
  // of God takes the third soul and its copy, New Jerusalem, the fourth.
  it('end the game with Son of God and the New Jerusalem that copies it', () => {
    expect(ids.slice(ids.indexOf('soul-5'))).toEqual([
      'soul-5', 'any-phase', 'play-son-of-god', 'take-soul-3', 'son-of-god-discarded', 'play-new-jerusalem', 'copy', 'take-soul-4',
      'new-jerusalem-discarded', 'outro', 'done',
    ]);
    expect(text('soul-1')).toMatch(/One rescued, three to go/);
    expect(text('soul-5')).toMatch(/Two rescued, two to go/);
    const take3 = step('take-soul-3');
    const take4 = step('take-soul-4');
    if (take3.kind !== 'do' || take4.kind !== 'do') throw new Error('do steps');
    expect(take3.expect).toEqual([{ type: 'souls', seat: 0, count: 3 }]);
    expect(take4.expect).toEqual([{ type: 'souls', seat: 0, count: 4 }]);
    expect(text('done')).toBe('Four Lost Souls rescued. You won again!');
  });
});
