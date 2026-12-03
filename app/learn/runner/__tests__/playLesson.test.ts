// The whole-script harness itself: playLesson's `choose` (the learner's pick at
// a `do` step, by step id) and withBattleChecks' lone-hero protection and its
// watch on characters put under a deck. Toy lessons on the in-memory table.

import { describe, expect, it } from 'vitest';
import type { CardRef, Lesson, LessonCard, LessonCardType, Step } from '../../lessons/types';
import { findCard, type RunnerOutput } from '../lessonRunner';
import { createTableModel, type TableModel } from '../tableModel';
import { losing, withBattleChecks } from './battleChecks';
import { playLesson } from './playLesson';

const card = (name: string, type: LessonCardType, strength: string, toughness: string): LessonCard => ({
  key: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  type,
  brigade: type === 'Hero' || type === 'GE' ? 'Gold' : 'Black',
  strength,
  toughness,
  alignment: type === 'Hero' || type === 'GE' ? 'Good' : 'Evil',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const JOAB = card('Joab', 'Hero', '6', '6');
const ABISHAI = card('Abishai', 'Hero', '3', '3');
const COURAGE = card('Courage', 'GE', '3', '0');
const DEEP = card('Deep', 'Hero', '1', '1');
const PHARAOH = card('Pharaoh', 'Evil Character', '6', '6');
const GUARD = card('Guard', 'Evil Character', '7', '7');

const mine = (c: LessonCard): CardRef => ({ seat: 0, name: c.name });
const theirs = (c: LessonCard): CardRef => ({ seat: 1, name: c.name });
const myHand = { zone: 'hand', seat: 0 } as const;
const myBattle = { zone: 'battle', seat: 0 } as const;
const inBattle = (c: LessonCard) => ({ type: 'cardInBattle', card: mine(c), side: 0 }) as const;
const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;

const say = (id: string, extra: Partial<Step> = {}): Step =>
  ({ id, kind: 'say', bubbles: [{ text: id, mood: 'happy' }], ...extra }) as Step;

// ---------------------------------------------------------------------------
// choose
// ---------------------------------------------------------------------------

/** Joab attacks, the Guard blocks, and the learner plays Courage or bands in Abishai (the first move). */
const choosing = (optional = false): Lesson => ({
  id: 'choosing',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [JOAB, ABISHAI, COURAGE, DEEP], handSize: 3 },
    { displayName: 'Opponent', deck: [GUARD], handSize: 1 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'attack',
      kind: 'do',
      bubble: { text: 'Attack with Joab.', mood: 'question', pointAt: { kind: 'card', card: mine(JOAB) } },
      allow: { moves: [{ card: mine(JOAB), from: myHand, to: myBattle }] },
      expect: [inBattle(JOAB)],
      notThatOne: ['Joab.'],
    },
    { id: 'block', kind: 'opponent', bubble: { text: 'The Guard blocks.', mood: 'surprised' }, actions: [{ type: 'block', character: theirs(GUARD) }] },
    {
      id: 'enhance',
      kind: 'do',
      ...(optional ? { optional: true as const } : {}),
      bubble: { text: 'Play Courage, or band in Abishai.', mood: 'question' },
      allow: {
        moves: [
          { card: mine(ABISHAI), from: myHand, to: myBattle },
          { card: mine(COURAGE), from: myHand, to: myBattle },
        ],
      },
      expect: [{ type: 'anyOf', of: [inBattle(ABISHAI), inBattle(COURAGE)] }],
      notThatOne: ['Courage or Abishai.'],
    },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
});

describe('playLesson choose', () => {
  it('without a choice the learner takes the first move the gate allows', async () => {
    const lesson = choosing();
    const model = createTableModel(lesson);
    await playLesson(lesson, model);
    expect(at(model, mine(ABISHAI)).zone).toBe('battle');
    expect(at(model, mine(COURAGE)).zone).toBe('hand');
  });

  it('choose drives a do step to the named move', async () => {
    const lesson = choosing();
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model, {
      choose: { enhance: { card: mine(COURAGE), to: myBattle } },
    });
    expect(out.status).toBe('complete');
    expect(at(model, mine(COURAGE)).zone).toBe('battle');
    expect(at(model, mine(ABISHAI)).zone).toBe('hand');
  });

  it('choose throws on a move the gate refuses', async () => {
    const lesson = choosing();
    // A card the step does not allow.
    await expect(
      playLesson(lesson, createTableModel(lesson), { choose: { enhance: { card: mine(DEEP), to: myBattle } } }),
    ).rejects.toThrow('choice not allowed at enhance');
    // An allowed card to a zone the step does not allow.
    await expect(
      playLesson(lesson, createTableModel(lesson), {
        choose: { enhance: { card: mine(COURAGE), to: { zone: 'territory', seat: 0 } } },
      }),
    ).rejects.toThrow('choice not allowed at enhance');
    // A control the step does not switch on, and Next on a step that has none.
    await expect(
      playLesson(lesson, createTableModel(lesson), { choose: { enhance: { control: 'end-turn' } } }),
    ).rejects.toThrow('choice not allowed at enhance');
    await expect(playLesson(lesson, createTableModel(lesson), { choose: { enhance: 'next' } })).rejects.toThrow(
      'choice not allowed at enhance',
    );
  });

  it("choose 'next' passes up an optional step, and a move there is still a move", async () => {
    const lesson = choosing(true);
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model, { choose: { enhance: 'next' } });
    expect(out.status).toBe('complete');
    expect(at(model, mine(ABISHAI)).zone).toBe('hand');
    expect(at(model, mine(COURAGE)).zone).toBe('hand');

    const again = createTableModel(lesson);
    await playLesson(lesson, again, { choose: { enhance: { card: mine(COURAGE), to: myBattle } } });
    expect(at(again, mine(COURAGE)).zone).toBe('battle');
  });

  // A key that never fires is a typo'd id, or a step on a route that was not
  // taken: either way the test is not playing the route it says it is.
  it('choose throws at the end of the lesson when a key was never used', async () => {
    const lesson = choosing();
    await expect(
      playLesson(lesson, createTableModel(lesson), { choose: { enhanse: { card: mine(COURAGE), to: myBattle } } }),
    ).rejects.toThrow('choose keys never used: enhanse');
    // Used and unused together: only the unused one is named.
    await expect(
      playLesson(lesson, createTableModel(lesson), {
        choose: { enhance: { card: mine(COURAGE), to: myBattle }, 'not-a-step': 'next' },
      }),
    ).rejects.toThrow(/^choose keys never used: not-a-step$/);
    // A 'next' taken on an optional step counts as used.
    const optional = choosing(true);
    const { out } = await playLesson(optional, createTableModel(optional), { choose: { enhance: 'next' } });
    expect(out.status).toBe('complete');
  });

  it('choose names a control the gate has live, not the first', async () => {
    const lesson: Lesson = {
      ...choosing(),
      steps: [
        ...choosing().steps.slice(0, 3),
        {
          id: 'turn',
          kind: 'do',
          bubble: { text: 'Draw, or end your turn.', mood: 'question' },
          allow: { controls: ['draw', 'end-turn'] },
          expect: [{ type: 'turn', seat: 1 }],
          notThatOne: ['End turn.'],
        } as Step,
        { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
      ],
    };
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model, { choose: { turn: { control: 'end-turn' } } });
    expect(out.status).toBe('complete');
    expect(model.snapshot().turnSeat).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// withBattleChecks: lone-hero protection
// ---------------------------------------------------------------------------

const battleLesson = (steps: Step[] = [say('start')]): Lesson => ({
  id: 'battle',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [JOAB, ABISHAI, COURAGE, DEEP], handSize: 4 },
    { displayName: 'Opponent', deck: [PHARAOH], handSize: 1 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps,
});

/** The cards, in the battle: Joab attacks and Pharaoh blocks, then whatever else. */
async function inTheBattle(model: TableModel, ...others: LessonCard[]) {
  await model.enterBattle(at(model, mine(JOAB)).id, '0.6', '0.3');
  await model.enterBattle(at(model, theirs(PHARAOH)).id, '0.6', '0.3');
  let x = 0.7;
  for (const c of others) await model.enterBattle(at(model, mine(c)).id, String((x += 0.1)), c.type === 'Hero' ? '0.3' : '0.27');
}

const PROTECTED = { loneHeroProtected: [PHARAOH.name] };
const toDiscard = (model: TableModel, ref: CardRef) => model.moveCard(at(model, ref).id, 'discard', '', '', null);

describe('withBattleChecks lone-hero protection', () => {
  it('battle check accepts a lone Hero who cannot beat a lone-hero-protected blocker', async () => {
    const lesson = battleLesson();
    // Joab 6/6 and Pharaoh 6/6: on the numbers alone a mutual destruction.
    const plain = withBattleChecks(lesson, createTableModel(lesson));
    await inTheBattle(plain.model);
    expect(plain.initiative(0)).toMatchObject({ reason: 'mutual-destruction' });

    // Pharaoh is protected, so Joab's 6 counts for nothing and it is Joab who is losing.
    const checks = withBattleChecks(lesson, createTableModel(lesson), PROTECTED);
    await inTheBattle(checks.model);
    expect(checks.initiative()).toEqual(losing(0));
    await toDiscard(checks.model, mine(JOAB));
    expect(checks.defeated).toEqual(['Joab']);
    expect(checks.problems).toEqual([]);
  });

  it('battle check refuses to discard the protected blocker while the Hero is alone', async () => {
    const lesson = battleLesson();
    // Unprotected, 6 against 6 is a tie and Pharaoh goes with Joab.
    const plain = withBattleChecks(lesson, createTableModel(lesson));
    await inTheBattle(plain.model);
    await toDiscard(plain.model, theirs(PHARAOH));
    expect(plain.defeated).toEqual(['Pharaoh']);

    const checks = withBattleChecks(lesson, createTableModel(lesson), PROTECTED);
    await inTheBattle(checks.model);
    await expect(toDiscard(checks.model, theirs(PHARAOH))).rejects.toThrow(/Pharaoh was discarded from battle/);
    expect(checks.problems).toHaveLength(1);
  });

  it("an enhancement does not help the lone Hero: it counts as zero too", async () => {
    const lesson = battleLesson();
    const plain = withBattleChecks(lesson, createTableModel(lesson));
    await inTheBattle(plain.model, COURAGE);
    // Joab 6 and Courage 3 against 6/6: nine strength gets through Pharaoh, so on the numbers Joab's side is not losing.
    expect(plain.initiative(0)).not.toEqual(losing(0));

    const checks = withBattleChecks(lesson, createTableModel(lesson), PROTECTED);
    await inTheBattle(checks.model, COURAGE);
    expect(checks.initiative()).toEqual(losing(0));
  });

  it('a second Hero lifts the protection and all the strength counts', async () => {
    const lesson = battleLesson();
    const checks = withBattleChecks(lesson, createTableModel(lesson), PROTECTED);
    await inTheBattle(checks.model, ABISHAI);
    // 6 + 3 against 6/6: Pharaoh cannot get through 9 toughness, and Joab and Abishai can get through him.
    expect(checks.initiative()).toEqual(losing(1));
    await toDiscard(checks.model, theirs(PHARAOH));
    expect(checks.defeated).toEqual(['Pharaoh']);
    expect(checks.problems).toEqual([]);
  });

  it('the protection is for the named characters only', async () => {
    const lesson = battleLesson();
    const checks = withBattleChecks(lesson, createTableModel(lesson), { loneHeroProtected: ['Herod'] });
    await inTheBattle(checks.model);
    expect(checks.initiative(0)).toMatchObject({ reason: 'mutual-destruction' });
  });
});

// ---------------------------------------------------------------------------
// withBattleChecks: under a deck
// ---------------------------------------------------------------------------

describe('withBattleChecks underdecks', () => {
  const steps = [
    say('undeclared'),
    say('declared', { leavesBattleByAbility: [mine(JOAB)] }),
    { id: 'rewinding', kind: 'rewind', to: 'undeclared' } as Step,
  ];
  const seeing = (checks: { see: (o: RunnerOutput) => void }, stepId: string) => checks.see({ stepId } as RunnerOutput);

  for (const [name, put] of [
    ['bottom', (m: TableModel, id: string) => m.moveCardToBottomOfDeck(id)],
    ['top', (m: TableModel, id: string) => m.moveCardToTopOfDeck(id)],
  ] as const) {
    it(`a character put under the deck (${name}) out of an open battle needs its step to name it`, async () => {
      const lesson = battleLesson(steps);
      const checks = withBattleChecks(lesson, createTableModel(lesson));
      await inTheBattle(checks.model);
      seeing(checks, 'undeclared');
      await expect(put(checks.model, at(checks.model, mine(JOAB)).id)).rejects.toThrow(/Joab left the battle for deck/);
      expect(checks.problems).toHaveLength(1);
      expect(at(checks.model, mine(JOAB)).zone).toBe('battle');

      seeing(checks, 'declared');
      await put(checks.model, at(checks.model, mine(JOAB)).id);
      expect(at(checks.model, mine(JOAB)).zone).toBe('deck');
      expect(checks.byAbility).toEqual(['Joab']);
    });
  }

  it('a card that is not a character, and a card not in battle, go under the deck unchecked', async () => {
    const lesson = battleLesson(steps);
    const checks = withBattleChecks(lesson, createTableModel(lesson));
    await inTheBattle(checks.model, COURAGE);
    seeing(checks, 'undeclared');
    await checks.model.moveCardToBottomOfDeck(at(checks.model, mine(COURAGE)).id);
    await checks.model.moveCardToBottomOfDeck(at(checks.model, mine(DEEP)).id);
    expect(checks.problems).toEqual([]);
  });

  it("a rewind's repairs are exempt", async () => {
    const lesson = battleLesson(steps);
    const checks = withBattleChecks(lesson, createTableModel(lesson));
    await inTheBattle(checks.model);
    seeing(checks, 'rewinding');
    await checks.model.moveCardToTopOfDeck(at(checks.model, mine(JOAB)).id);
    expect(at(checks.model, mine(JOAB)).zone).toBe('deck');
    expect(checks.problems).toEqual([]);
  });
});
