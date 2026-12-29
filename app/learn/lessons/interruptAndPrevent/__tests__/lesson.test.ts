import { describe, expect, it } from 'vitest';
import { abilityLabel, getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { getLessonSetup } from '@/app/play/lesson/lessonHost';
import { planSpeech } from '../../../components/baboonyTimMotion';
import { scriptAt } from '../../../runner/lessonRunner';
import { readingTimeMs } from '../../../runner/opponentPacing';
import { type Bubble, type CardRef, type LessonTarget, type Step } from '../../types';
import generated from '../../beginnings.generated.json';
import { ALL_LESSON_CARDS, toDeckData } from '../../cards';
import { LESSONS } from '../../registry';
import { interruptAndPreventLesson as lesson } from '../lesson';

const decks = lesson.seats.map((s) => s.deck);
// This lesson's own cards: the ones in its two decks, once each.
const cards = [...new Set(decks.flat())];
const card = (name: string) => cards.find((x) => x.name === name)!;
const ability = (name: string) => card(name).ability;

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
    for (const m of step.allow.menu ?? []) refs.push(m.card);
    for (const n of step.notThisCard ?? []) refs.push(n.card);
    for (const e of step.expect.flatMap((x) => (x.type === 'anyOf' ? x.of : [x]))) {
      if (e.type === 'cardInZone' || e.type === 'cardInBattle' || e.type === 'note') refs.push(e.card);
    }
  }
  if (step.kind === 'opponent') {
    for (const a of step.actions) {
      if (a.type === 'playToTerritory' || a.type === 'discard' || a.type === 'moveCard' || a.type === 'setNote') refs.push(a.card);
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

describe('interrupt-and-prevent lesson: its cards', () => {
  it('are teaching cards, each with its own name', () => {
    for (const c of cards) expect(ALL_LESSON_CARDS, c.name).toContain(c);
    expect(new Set(cards.map((c) => c.name)).size).toBe(cards.length);
  });

  // The card data is generated from the Forge, so an edit there can change a
  // number or a word under a line BaboonyTim says.
  it('still have the numbers he adds up', () => {
    const numbers = (name: string) => `${card(name).strength}/${card(name).toughness}`;
    expect(numbers('Samson')).toBe('10/10');
    expect(numbers('Goliath')).toBe('12/12');
    expect(numbers('Prayer at Mizpeh')).toBe('2/3');
    expect(numbers('Sword')).toBe('3/4');
    expect(numbers('Strength')).toBe('4/4');
    expect(numbers('Benaiah')).toBe('8/8');
    expect(numbers('Tall Egyptian')).toBe('9/9');
    expect(numbers("Jashobeam's Spear")).toBe('4/3');
    expect(numbers('Gideon')).toBe('6/6');
    expect(numbers('The Twelve-Fingered Giant')).toBe('6/12');
    expect(numbers("Ehud's Dagger")).toBe('2/0');
    expect(numbers('Asahel')).toBe('4/5');
    expect(numbers('Cruel Taskmaster')).toBe('6/6');
    expect(numbers('Egyptian Chariots')).toBe('2/4');
    expect(numbers('Servants of Achish')).toBe('2/3');
    expect(numbers('Deborah the Judge')).toBe('4/4');
    expect(numbers('Jonathan')).toBe('6/6');
    expect(numbers('David')).toBe('10/3');
    expect(numbers('Shields of Gold')).toBe('2/2');
    expect(numbers('Philistine Raiders')).toBe('7/6');
    expect(numbers('Jawbone of a Donkey')).toBe('3/2');
    expect(card('Strength').brigade).toBe(card('Samson').brigade);
  });

  it('still say the words he reads out', () => {
    expect(ability('Prayer at Mizpeh')).toBe('Prevent the next Evil Enhancement.');
    expect(ability('Sword')).toBe('Discard a card.');
    expect(ability("Jashobeam's Spear")).toBe('Prevent the next evil card played in battle.');
    expect(ability('Make Bricks')).toBe('Underdeck a hero. Cannot be prevented.');
    expect(ability("Ehud's Dagger")).toBe('Discard an evil character.');
    expect(ability('Philistine Chariots')).toBe('Interrupt the battle. Draw 2 cards. You may play an Evil Enhancement.');
    expect(ability('Egyptian Chariots')).toBe(ability('Philistine Chariots'));
    expect(ability('Cruel Taskmaster')).toBe('Discard the top 2 cards of opponent’s deck. Cannot be interrupted.');
    expect(ability('Five Smooth Stones')).toBe('Discard an evil card in battle. Regardless of protect abilities.');
    expect(ability('Displeased Philistines')).toBe('Interrupt the battle. Bounce 2 heroes.');
    expect(ability('Deborah the Judge')).toBe('May band to a Judge.');
    expect(card('Samson').identifier).toMatch(/Judge/);
    expect(ability('Jonathan')).toBe('May band to David. Prevent Evil Characters. Cannot be interrupted.');
    expect(ability('Egyptian Wise Men')).toBe('Negate Heroes.');
    expect(ability('Philistine Raiders')).toBe('You may discard a good card in a territory.');
    expect(ability('Jawbone of a Donkey')).toBe('Negate an evil card.');
    expect(ability('Son of God')).toBe('Rescue a Lost Soul.');
    expect(card('Son of God').type).toBe('Dominant');
    // The battles he explains by the numbers alone.
    for (const name of ['Samson', 'Goliath', 'Strength', 'Benaiah', 'Tall Egyptian', 'Gideon', 'Asahel', 'Servants of Achish', 'David', 'Shields of Gold']) {
      expect(ability(name), name).toBe('');
    }
  });

  // What he says about weapons and warriors rests on the class on each card.
  it('still have the classes his lines about weapons rest on', () => {
    const classOf = (name: string) => generated.find((row) => row.name === name)!.class;
    for (const name of ['Gideon', 'Samson', 'David']) expect(classOf(name), name).toBe('Warrior');
    for (const name of ["Ehud's Dagger", 'Shields of Gold', 'Jawbone of a Donkey', 'Egyptian Chariots', 'Sword']) expect(classOf(name), name).toBe('Weapon');
    // "Taskmaster is not a warrior, so both weapons are discarded after battle."
    expect(classOf('Cruel Taskmaster')).toBe('');
  });

  // Cruel Taskmaster alone: the learner chooses his ability from his menu.
  it("have no right-click abilities registered under their names, but Cruel Taskmaster's", () => {
    for (const c of cards) {
      if (c.name === 'Cruel Taskmaster') continue;
      expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
    }
    const [own] = getAbilitiesForCard('Cruel Taskmaster');
    expect(getAbilitiesForCard('Cruel Taskmaster')).toHaveLength(1);
    expect(abilityLabel(own)).toBe("Discard top 2 cards of opponent's deck");
  });
});

describe('interrupt-and-prevent lesson: the decks', () => {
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

  it('is registered third, and fits the caps create_lesson_game puts on a visitor\'s game', () => {
    expect(LESSONS.map((e) => e.lesson.id).slice(0, 3)).toEqual(['first-battle', 'band-and-negate', 'interrupt-and-prevent']);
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

  // A card the script takes out of a deck has to be the next one there, or
  // the runner and the table would disagree about the deck.
  it('take cards out of a deck only from its top, and never a Lost Soul', () => {
    const taken: string[][] = [];
    lesson.steps.forEach((step, i) => {
      const lots =
        step.kind === 'opponent' ? step.actions.flatMap((a) => (a.type === 'fromDeck' ? [{ to: a.to, cards: a.cards }] : []))
          : step.kind === 'do' ? (step.allow.menu ?? []).flatMap((m) => (m.discards ? [{ to: 'discard', cards: m.discards }] : []))
          : [];
      for (const a of lots) {
        const seat = a.cards[0].seat;
        expect(a.cards.every((c) => c.seat === seat), step.id).toBe(true);
        const top = scriptAt(lesson, i).decks[seat].slice(0, a.cards.length);
        expect(top.map((c) => c.name), step.id).toEqual(a.cards.map((c) => c.name));
        for (const c of top) expect(c.type, step.id).not.toBe('Lost Soul');
        taken.push([step.id, a.to, ...a.cards.map((c) => c.name)]);
      }
    });
    expect(taken).toEqual([
      ['opp-draws', 'hand', 'Eleazar', 'Sibbechai'],
      ['taskmaster-ability', 'discard', 'Come and Fight', 'No Blacksmiths in Israel'],
    ]);
  });
});

describe('interrupt-and-prevent lesson: the steps', () => {
  it('have unique ids and end on the completion screen', () => {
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

  // Heavily scripted: one card, one control, or one card menu in every step.
  it('allow exactly one thing in every do step, and expect something', () => {
    for (const step of lesson.steps) {
      if (step.kind !== 'do') continue;
      const things = new Set([
        ...(step.allow.moves ?? []).map((m) => `card ${m.card.seat}:${m.card.name}`),
        ...(step.allow.menu ?? []).map((m) => `menu ${m.card.seat}:${m.card.name}`),
        ...(step.allow.controls ?? []),
      ]);
      expect(things.size, step.id).toBe(1);
      expect(step.expect.length, step.id).toBeGreaterThan(0);
    }
  });

  // The card menu, introduced here (the site owner, 2026-11-28).
  it('open the card menu three times: Bottom of Deck, Cruel Taskmaster\'s ability, the "Negated" note, each with the gesture hint', () => {
    const menus = lesson.steps.flatMap((s) =>
      s.kind === 'do' ? (s.allow.menu ?? []).map((m) => [s.id, m.card.name, m.from.zone, m.item, s.bubble.hint]) : [],
    );
    expect(menus).toEqual([
      ['underdeck', 'Benaiah', 'battle', 'bottom-of-deck', 'card-menu'],
      ['taskmaster-ability', 'Cruel Taskmaster', 'battle', 'ability', 'card-menu'],
      ['negate-raiders', 'Philistine Raiders', 'territory', 'negated', 'card-menu'],
    ]);
    const hinted = lesson.steps.filter((s) => bubblesOf(s).some((b) => b.hint)).map((s) => s.id);
    expect(hinted).toEqual(['underdeck', 'taskmaster-ability', 'negate-raiders']);
    // Each line names the menu and the item, and the hint says how to open it.
    for (const id of ['underdeck', 'taskmaster-ability', 'negate-raiders']) {
      const step = lesson.steps.find((s) => s.id === id)!;
      if (step.kind !== 'do') throw new Error('a do step');
      for (const line of [step.bubble.text, ...step.notThatOne]) expect(line, id).toMatch(/card menu/);
    }
    expect(text('underdeck')).toMatch(/choose Bottom of Deck/);
    // The item as the menu words it (abilityLabel).
    expect(text('taskmaster-ability')).toContain("choose Discard top 2 cards of opponent's deck");
    expect(text('negate-raiders')).toMatch(/choose Negated/);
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

  // A step that acts out an ability or a rule, or only tidies a territory,
  // decides nothing: the "thinking" sign has nothing to say.
  it('mark as an ability\'s effect exactly the steps where the opponent decides nothing', () => {
    const effects = lesson.steps.filter((s) => s.kind === 'opponent' && s.abilityEffect).map((s) => s.id);
    expect(effects).toEqual([
      'sword-prevented', 'dagger-paused', 'opp-draws', 'pause-over', 'keep-dagger',
      'stones-paused', 'bounced', 'after-bounce', 'opp-has-soul', 'equip-jawbone',
    ]);
    const effectTypes = ['setNote', 'moveCard', 'equip', 'fromDeck'];
    for (const step of lesson.steps) {
      if (step.kind !== 'opponent' || !step.abilityEffect) continue;
      for (const a of step.actions) expect(effectTypes, step.id).toContain(a.type);
    }
  });

  // A turn change is three beats: the opponent ends its turn in a step of its
  // own, then "your turn", with the cards just drawn ringed.
  it('change turns in three beats: the opponent ends, then the cards the learner drew are ringed', () => {
    const ends = lesson.steps.flatMap((s, i) => (s.kind === 'opponent' && s.actions.some((a) => a.type === 'endTurn') ? [i] : []));
    expect(ends.map((i) => lesson.steps[i].id)).toEqual(['opp-ends-2', 'opp-ends-4', 'opp-ends-6']);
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

  it('ask for the Egyptian Chariots\' draw at the Draw button', () => {
    const step = lesson.steps.find((s) => s.id === 'draw-in-pause')!;
    if (step.kind !== 'do') throw new Error('draw-in-pause is a do step');
    expect(step.bubble.pointAt).toEqual({ kind: 'control', control: 'draw' });
    expect(step.allow).toEqual({ controls: ['draw'] });
    expect(step.draws).toBe(2);
    for (const line of [step.bubble.text, ...step.notThatOne]) {
      expect(line).toMatch(/Choose Draw/);
      expect(line).not.toMatch(/deck/i);
    }
  });

  it('wait for Next after the opponent puts a card in its territory, and nowhere else but a turn\'s end', () => {
    const waits = lesson.steps.flatMap((s) => (s.kind === 'opponent' && s.waitForNext ? [[s.id, s.waitForNext]] : []));
    expect(waits).toEqual([['opp-ends-2', 'before'], ['opp-ends-4', 'before'], ['opp-prepares-6', 'after'], ['opp-ends-6', 'before']]);
    for (const step of lesson.steps) {
      if (step.kind !== 'opponent') continue;
      expect(step.waitForNext === 'after', step.id).toBe(step.actions.some((a) => a.type === 'playToTerritory'));
    }
  });

  // The stamps: "Prevented" on turn 1, "Interrupted" twice, and the learner's
  // own "Negated" from the card menu on turn 7. A stamp on a card that stays
  // in play is taken off; one on a card that leaves goes with it.
  it('stamp "Prevented" once and "Interrupted" twice, and take off the one on a card that stays', () => {
    const notes = lesson.steps.flatMap((s) =>
      s.kind === 'opponent' ? s.actions.flatMap((a) => (a.type === 'setNote' ? [[s.id, a.card.name, a.text]] : [])) : [],
    );
    expect(notes).toEqual([
      ['sword-prevented', 'Sword', 'Prevented'],
      ['dagger-paused', "Ehud's Dagger", 'Interrupted'],
      ['pause-over', "Ehud's Dagger", ''],
      ['stones-paused', 'Five Smooth Stones', 'Interrupted'],
    ]);
  });

  // A weapon that gets a stamp lies loose, so the stamp shows; any other
  // weapon played on a warrior is put on him (see the top of the script).
  it('put each weapon on its warrior, except the ones that are stamped', () => {
    const equips = lesson.steps.flatMap((s) =>
      s.kind === 'opponent' ? s.actions.flatMap((a) => (a.type === 'equip' ? [[s.id, a.weapon.name, a.on.name]] : [])) : [],
    );
    expect(equips).toEqual([
      // Tucked behind Benaiah and the Giant, so the learner can reach them.
      ['opp-plays-spear', "Jashobeam's Spear", 'Benaiah'],
      ['opp-interrupts', 'Philistine Chariots', 'The Twelve-Fingered Giant'],
      ['keep-dagger', "Ehud's Dagger", 'Gideon'],
      ['opp-prepares-6', 'Shields of Gold', 'David'],
      ['equip-jawbone', 'Jawbone of a Donkey', 'Samson'],
    ]);
    // The Dagger goes on Gideon only after its pause is over.
    expect(ids.indexOf('keep-dagger')).toBeGreaterThan(ids.indexOf('pause-over'));
    expect(ids.indexOf('keep-dagger')).toBeLessThan(ids.indexOf('win-3'));
  });

  it('give their own banner line to the steps that need one, short enough for a phone', () => {
    const banners = lesson.steps.filter((s) => s.banner !== undefined).map((s) => [s.id, s.banner]);
    expect(banners).toEqual([
      ['their-chance', 'Special Initiative: Opponent'],
      ['dagger-aims', 'Special Initiative: Opponent'],
      ['opp-interrupts', 'Special Initiative: Opponent'],
      ['read-interrupt', 'Special Initiative: Opponent'],
      ['dagger-paused', 'Battle interrupted'],
      ['opp-draws', 'Battle interrupted'],
      ['opp-finds-nothing', 'Battle interrupted'],
      ['pause-over', "Ehud's Dagger finishes"],
      ['interrupt-lesson', "Ehud's Dagger finishes"],
      ['discard-giant', "Ehud's Dagger finishes"],
      ['opp-plays-stones', 'Special Initiative: You'],
      ['your-chance', 'Special Initiative: You'],
      ['play-interrupt', 'Special Initiative: You'],
      ['stones-paused', 'Battle interrupted'],
      ['draw-in-pause', 'Battle interrupted'],
      ['read-sword', 'Battle interrupted'],
      ['play-sword', 'Battle interrupted'],
      ['read-target', 'Battle interrupted'],
      ['sword-aims', 'Special Initiative: Opponent'],
      ['discard-asahel', 'Battle interrupted'],
      ['opp-plays-bounce', 'Special Initiative: You'],
      ['read-bounce', 'Special Initiative: You'],
      ['bounced', 'Special Initiative: You'],
      ['jawbone-ability', 'Jawbone: you choose'],
      ['negate-raiders', 'Jawbone: you choose'],
    ]);
    for (const [id, banner] of banners) expect(banner!.length, id).toBeLessThanOrEqual(30);
  });

  it('name the characters an ability takes out of a battle', () => {
    expect(lesson.steps.filter((s) => s.leavesBattleByAbility).map((s) => [s.id, s.leavesBattleByAbility!.map((r) => r.name)])).toEqual([
      ['underdeck', ['Benaiah']],
      ['discard-giant', ['The Twelve-Fingered Giant']],
      ['discard-asahel', ['Asahel']],
      ['bounced', ['Deborah the Judge', 'Samson']],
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
});

describe('interrupt-and-prevent lesson: BaboonyTim\'s lines', () => {
  const steps = [...lesson.steps, { id: 'stopped', kind: 'say', bubbles: [lesson.stopped] } as Step];
  // A card's own words, read out, count as one sentence.
  const abilities = cards.map((c) => c.ability).filter((a) => a.includes('. '));

  it('are one or two short sentences', () => {
    for (const step of steps) {
      for (const line of linesOf(step)) {
        const spoken = abilities.reduce((l, a) => l.replace(a, 'X.'), line);
        const sentences = spoken.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim() !== '');
        expect(sentences.length, `${step.id}: ${line}`).toBeLessThanOrEqual(2);
        expect(line.length, `${step.id}: ${line}`).toBeLessThanOrEqual(125);
      }
    }
  });

  it('name the outcome, not the gesture', () => {
    for (const step of steps) {
      for (const line of linesOf(step)) expect(line, step.id).not.toMatch(/\b(drag(?!on)|drop|click|tap|press|swipe|hover)/i);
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
    const shortNames = ['Deborah', 'Taskmaster', 'Chariots', 'Stones', 'Raiders', 'Giant', 'Dagger', 'Jawbone', 'Wise Men', 'Servants', 'Shields', 'Spear'];
    let naming = 0;
    for (const step of steps) {
      if (step.kind === 'complete') continue;
      const lines = step.kind === 'do'
        ? [step.bubble, ...[...step.notThatOne, ...(step.notThisCard ?? []).map((n) => n.line)].map((t) => ({ ...step.bubble, text: t }))]
        : bubblesOf(step);
      for (const b of lines) {
        if (![...names, ...shortNames].some((n) => b.text.includes(n))) continue;
        naming++;
        const shown = b.preview ?? (b.pointAt?.kind === 'card' ? b.pointAt.card : undefined);
        expect(shown, `${step.id}: ${b.text}`).toBeDefined();
      }
    }
    expect(naming).toBeGreaterThan(80);
  });

  it('point at the banner over the battle when the line is about who has the initiative', () => {
    for (const step of lesson.steps) {
      for (const b of bubblesOf(step)) {
        if (b.pointAt?.kind === 'battleTotals') expect(b.text, step.id).not.toMatch(/initiative/i);
        if (b.pointAt?.kind === 'battleBanner') expect(b.text, step.id).toMatch(/initiative|one chance/i);
      }
    }
  });

  it('never have a number "reach" another, or a card played "straight away"', () => {
    for (const step of steps) {
      for (const line of linesOf(step)) {
        expect(line, step.id).not.toMatch(/\breach/i);
        expect(line, step.id).not.toMatch(/straight away/i);
      }
      if (step.kind !== 'opponent') continue;
      const kinds = step.actions.map((a) => a.type);
      expect(kinds.includes('block') && kinds.includes('playEnhancement'), step.id).toBe(false);
    }
  });

  it('ring the card the next step asks for only in the last bubble before it', () => {
    lesson.steps.forEach((step, i) => {
      const next = lesson.steps[i + 1];
      if (step.kind !== 'say' || next?.kind !== 'do') return;
      const wanted = (next.allow.moves ?? []).map((m) => `${m.card.seat}:${m.card.name}`);
      step.bubbles.slice(0, -1).forEach((b) => {
        const ringed = b.pointAt?.kind === 'card' ? [b.pointAt.card] : b.pointAt?.kind === 'cards' ? b.pointAt.cards : [];
        for (const ref of ringed) expect(wanted, `${step.id}: ${b.text}`).not.toContain(`${ref.seat}:${ref.name}`);
      });
    });
  });

  it('use a mood the mascot has frames for, and are typed out well before the script moves on', () => {
    for (const step of steps) {
      for (const b of bubblesOf(step)) {
        expect(['happy', 'question', 'surprised', 'sad'], step.id).toContain(b.mood);
        if (step.kind !== 'complete') expect(planSpeech(b.text).durationMs, b.text).toBeLessThanOrEqual(readingTimeMs(b.text) - 500);
      }
    }
  });

  // The learner's first two-brigade card: matching brigade takes one shared
  // brigade (REG p. 97). A player's suggestion, 2026-12-03.
  it('say a two-brigade enhancement only has to match one, before Sword is played', () => {
    expect(text('read-sword')).toContain('Sword has two brigades, pale green and black. It only needs to match one of them.');
  });

  // What the lesson is for: prevent, interrupt, the three modifiers and the
  // link between a negate made ahead of time and a prevent (the site owner,
  // 2026-11-28).
  it('teach prevent, interrupt, and what each "cannot be" guards against', () => {
    expect(text('read-prevent')).toMatch(/Preventing means stopping an ability before it starts/);
    expect(text('prevented-stays')).toMatch(/its numbers still count/);
    expect(text('dagger-paused')).toMatch(/Interrupting means pausing/);
    expect(text('interrupt-lesson')).toMatch(/An interrupt is only a pause/);
    // A paused enhancement whose character leaves battle never comes back (the
    // site owner, 2026-11-28: discard their hero, not the Stones).
    expect(text('read-target')).toMatch(/A paused enhancement can't come back if there's no character in battle who can use it/);
    expect(text('asahel-gone')).toMatch(/left battle during the pause, so the Stones played on him can't come back/);
    // Cannot be prevented: nothing played before it.
    expect(text('read-cbp')).toMatch(/no prevent played before it can stop it/);
    // Cannot be interrupted: nothing played after it, and a negate on it fails.
    expect(text('read-cbi')).toMatch(/no interrupt or negate played after him/);
    expect(text('no-negate')).toMatch(/a negate played after Jonathan couldn't stop him/);
    expect(text('negate-ahead')).toMatch(/if Raiders said "Cannot be prevented", the Jawbone couldn't have stopped it/);
    expect(text('negate-ahead')).toMatch(/"Cannot be interrupted" wouldn't have helped them\. The Jawbone came before Raiders went into battle, not after/);
    // Cannot be negated: every Dominant.
    expect(text('why-dominant')).toMatch(/Dominants can't be negated/);
    // A negate made before an ability starts works as a prevent.
    expect(text('negate-ahead')).toMatch(/A negate made before an ability starts works just like a prevent/);
    // Bounce, and the hand it goes to.
    expect(text('read-bounce')).toMatch(/Bouncing a card means sending it back to its owner's hand/);
    expect(text('bounce-not-discard')).toMatch(/A bounced card isn't discarded/);
    // Special Initiative, named in the second lesson, used here.
    for (const id of ['their-chance', 'dagger-aims', 'your-chance', 'sword-aims', 'read-bounce']) expect(text(id), id).toMatch(/Special Initiative/);
    // It comes before the card it would save goes, and takes an enhancement.
    expect(ids.indexOf('their-chance')).toBeLessThan(ids.indexOf('underdeck'));
    expect(ids.indexOf('sword-aims')).toBeLessThan(ids.indexOf('discard-asahel'));
    expect(text('their-chance')).toMatch(/one chance to play an enhancement that interrupts or negates. A Dominant can't be played then/);
    expect(text('your-chance')).toMatch(/one chance to play an enhancement that interrupts or negates/);
  });

  // The site owner's turn 6 (2026-11-28): a band the learner cannot
  // profitably block, with a character that prevents Evil Characters.
  it('let Jonathan\'s band through on turn 6, and say why', () => {
    expect(ids.slice(ids.indexOf('opp-prepares-6'), ids.indexOf('turn-7'))).toEqual([
      'opp-prepares-6', 'read-equip', 'opp-attacks-6', 'opp-bands-6', 'numbers-6', 'no-negate', 'concede-6', 'give-soul', 'opp-has-soul', 'opp-ends-6',
    ]);
    expect(text('numbers-6')).toMatch(/Prevent Evil Characters means any Evil Character .* that blocks has its ability stopped before it starts/);
    expect(text('no-negate')).toMatch(/Blocking would only lose you a card/);
  });

  // His turn 7: a weapon that negates an evil card goes on Samson, he attacks,
  // the negate takes one of their Evil Characters in their territory, and its
  // ability is prevented when it blocks.
  it('negate Philistine Raiders ahead of time on turn 7, before they block', () => {
    expect(ids.slice(ids.indexOf('place-samson'), ids.indexOf('numbers-7'))).toEqual([
      'place-samson', 'read-jawbone', 'give-jawbone', 'equip-jawbone', 'attack-7', 'jawbone-ability', 'negate-raiders', 'why-raiders', 'opp-blocks-7', 'negate-ahead',
    ]);
    // The learner picks (Tim, 2026-12-28): the question names no card and rings all three.
    const pick = lesson.steps.find((s) => s.id === 'negate-raiders')!;
    if (pick.kind !== 'do') throw new Error('a do step');
    expect(pick.bubble.text).not.toMatch(/Raiders|Archer|Servants/);
    expect(pick.bubble.pointAt).toEqual({ kind: 'cards', cards: ['Philistine Raiders', 'Philistine Archer', 'Servants of Achish'].map((name) => ({ seat: 1, name })) });
    expect(pick.notThisCard!.map((n) => n.card.name).sort()).toEqual(['Philistine Archer', 'Servants of Achish']);
    expect(ability('Philistine Archer')).toBe('May band to a Philistine.');
    expect(text('equip-jawbone')).toMatch(/Giving him a weapon doesn't use it: its ability happens when he enters battle/);
  });

  it('say the target at the start, name a moment from the last lesson, and end on "Good game"', () => {
    const opening = text('welcome');
    expect(opening).toContain('the first person to rescue 4 Lost Souls wins');
    expect(opening).toContain('Last lesson taught about banding and negating');
    expect(text('outro')).toMatch(/Good game!$/);
    expect(text('outro')).toMatch(/Dominants/);
  });

  it('end the game with Son of God, as the first two lessons do', () => {
    expect(ids.slice(ids.indexOf('soul-3'))).toEqual([
      'soul-3', 'why-dominant', 'play-son-of-god', 'take-soul', 'discard-dominant', 'outro', 'done',
    ]);
    expect(text('soul-1')).toMatch(/One rescued, three to go/);
    expect(text('soul-2')).toMatch(/Two rescued, two to go/);
    expect(text('why-dominant')).toMatch(/Three souls rescued, and one to go/);
    expect(text('why-dominant')).toContain('Its special ability says: Rescue a Lost Soul.');
    const take = lesson.steps.find((s) => s.id === 'take-soul')!;
    if (take.kind !== 'do') throw new Error('take-soul is a do step');
    expect(take.expect).toEqual([{ type: 'souls', seat: 0, count: 4 }]);
    expect(text('done')).toBe('Four Lost Souls rescued. You won again!');
  });
});
