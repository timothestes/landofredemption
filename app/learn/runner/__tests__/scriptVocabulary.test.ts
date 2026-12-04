// The parts of the script vocabulary a second lesson needs: places in battle
// that do not stack, a note on a card, a card moved for an ability (with the
// "Opponent is thinking" sign off), End Battle as a learner's control, a
// step's own banner line, and a character that leaves battle by an ability.
// Played on the in-memory table model, like the runner's other tests.

import { describe, expect, it } from 'vitest';
import { isNegatedNote } from '../../../shared/utils/negatedStamp';
import type { Lesson, LessonCard, LessonCardType, Step } from '../../lessons/types';
import { freeBattleSlot } from '../battleSlots';
import {
  failLesson,
  findCard,
  finishOpponentStep,
  isControlLive,
  runLesson,
  startProgress,
  type LessonProgress,
  type RunnerOutput,
} from '../lessonRunner';
import { parseSavedPosition, resumeProgress, toSavedPosition } from '../lessonResume';
import { runOpponentAction, runRepairs, type LessonReducers } from '../opponentDriver';
import { createTableModel, type TableModel } from '../tableModel';
import { withBattleChecks } from './battleChecks';
import { learnerActs, playLesson } from './playLesson';

// Cards written out here, so this file does not depend on any lesson's cast.
const card = (name: string, type: LessonCardType, strength: string, toughness: string): LessonCard => ({
  key: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  type,
  brigade: type === 'Hero' || type === 'GE' ? 'Gold' : 'Black',
  strength,
  toughness,
  alignment: type === 'Hero' || type === 'GE' ? 'Good' : type === 'Lost Soul' ? 'Neutral' : 'Evil',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const SAMSON = card('Samson', 'Hero', '10', '10');
const DEBORAH = card('Deborah', 'Hero', '4', '4');
const STRENGTH = card('Strength', 'GE', '4', '4');
const HONEY = card('Honey', 'GE', '2', '2');
const SOUL = card('Lost Soul "Widow"', 'Lost Soul', '', '');
const GIANT = card('Giant', 'Evil Character', '6', '12');
const ARCHER = card('Archer', 'Evil Character', '3', '5');
const SWORD = card('Sword', 'EE', '3', '4');

const samson = { seat: 0, name: SAMSON.name } as const;
const deborah = { seat: 0, name: DEBORAH.name } as const;
const strength = { seat: 0, name: STRENGTH.name } as const;
const honey = { seat: 0, name: HONEY.name } as const;
const giant = { seat: 1, name: GIANT.name } as const;
const archer = { seat: 1, name: ARCHER.name } as const;
const sword = { seat: 1, name: SWORD.name } as const;

const myHand = { zone: 'hand', seat: 0 } as const;
const myTerritory = { zone: 'territory', seat: 0 } as const;
const myBattle = { zone: 'battle', seat: 0 } as const;

// Deborah attacks and brings Samson. The Giant blocks and negates the band:
// Samson goes home. Strength makes it a stalemate, and the learner ends it.
const band: Lesson = {
  id: 'band',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [SAMSON, DEBORAH, STRENGTH, HONEY], handSize: 4 },
    { displayName: 'Opponent', deck: [SOUL, GIANT, ARCHER, SWORD], handSize: 3 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'place',
      kind: 'do',
      phase: 'preparation',
      bubble: { text: 'Put Samson in your territory.', mood: 'question' },
      allow: { moves: [{ card: samson, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: samson, zone: 'territory', seat: 0 }],
      notThatOne: ['Samson.'],
    },
    {
      id: 'attack',
      kind: 'do',
      phase: 'battle',
      bubble: { text: 'Deborah attacks.', mood: 'question' },
      allow: { moves: [{ card: deborah, from: myHand, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: deborah, side: 0 }],
      notThatOne: ['Deborah.'],
    },
    {
      id: 'band',
      kind: 'do',
      bubble: { text: 'She brings Samson.', mood: 'question' },
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: samson, side: 0 }],
      notThatOne: ['Samson.'],
    },
    {
      id: 'block',
      kind: 'opponent',
      bubble: { text: 'The Giant blocks.', mood: 'surprised' },
      actions: [{ type: 'block', character: giant }],
    },
    {
      id: 'negated',
      kind: 'opponent',
      abilityEffect: true,
      banner: 'Band negated',
      leavesBattleByAbility: [samson],
      bubble: { text: 'The band is negated. Samson goes home.', mood: 'sad' },
      actions: [
        { type: 'setNote', card: deborah, text: 'Negated' },
        { type: 'moveCard', card: samson, to: myTerritory },
      ],
    },
    {
      id: 'strength',
      kind: 'do',
      bubble: { text: 'Play Strength.', mood: 'question' },
      allow: { moves: [{ card: strength, from: myHand, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: strength, side: 0 }],
      notThatOne: ['Strength.'],
    },
    {
      id: 'end',
      kind: 'do',
      bubble: { text: 'Nobody wins. End the battle.', mood: 'question', pointAt: { kind: 'control', control: 'end-battle' } },
      allow: { controls: ['end-battle'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: ['End the battle.'],
    },
    {
      id: 'clear',
      kind: 'opponent',
      abilityEffect: true,
      actions: [{ type: 'setNote', card: deborah, text: '' }],
    },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [], note: '' },
  ],
};

const withStep = (lesson: Lesson, id: string, change: (step: Step) => Step): Lesson => ({
  ...lesson,
  steps: lesson.steps.map((s) => (s.id === id ? change(s) : s)),
});

const at = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!;
/** A card's width as the model's table has it. */
const cardWidth = (model: TableModel) => model.snapshot().battleCardRelW;

class Stop extends Error {}

/** A call the game server took that has not shown on the table yet. */
const sentButNotSeen = () => Promise.resolve();

/** The model and the runner's answer once `stepId` is waiting on the learner. */
async function playTo(lesson: Lesson, stepId: string): Promise<{ model: TableModel; out: RunnerOutput }> {
  const model = createTableModel(lesson);
  let reached: RunnerOutput | null = null;
  await playLesson(lesson, model, {
    onOutput: (out) => {
      if (!reached && out.stepId === stepId && out.next.kind === 'wait') {
        reached = out;
        throw new Stop();
      }
    },
  }).catch((e) => {
    if (!(e instanceof Stop)) throw e;
  });
  if (!reached) throw new Error(`never reached ${stepId}`);
  return { model, out: reached };
}

/** Carries out whatever the runner asks for until it waits on the learner. */
async function settle(lesson: Lesson, model: TableModel, progress: LessonProgress, reducers: LessonReducers = model): Promise<RunnerOutput> {
  for (let i = 0; i < 50; i++) {
    const out = runLesson(lesson, progress, model.snapshot());
    progress = out.progress;
    if (out.next.kind === 'wait') return out;
    if (out.next.kind === 'linger') {
      progress = finishOpponentStep(lesson, progress);
      continue;
    }
    const result =
      out.next.kind === 'repair'
        ? await runRepairs(out.next.repairs, reducers)
        : await runOpponentAction(out.next.action, reducers);
    if (result.status === 'rejected') progress = failLesson(progress, result.failure);
  }
  throw new Error('did not settle');
}

describe('the whole of a lesson that uses the new parts', () => {
  it('plays to the end with nothing to put right', async () => {
    const { model, see, defeated, byAbility, problems } = withBattleChecks(band, createTableModel(band));
    const { out, trace } = await playLesson(band, model, { onOutput: see });
    expect(problems).toEqual([]);
    expect(out.status).toBe('complete');
    expect([...new Set(trace.map((t) => t.stepId))]).toEqual(band.steps.map((s) => s.id));
    expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);
    // Samson left by the negated band, not by the numbers; nobody was defeated.
    expect(byAbility).toEqual(['Samson']);
    expect(defeated).toEqual([]);
    // The stalemate rescued nobody and everyone went home.
    expect(at(model, samson).zone).toBe('territory');
    expect(at(model, deborah).zone).toBe('territory');
    expect(at(model, giant).zone).toBe('territory');
    expect(at(model, strength).zone).toBe('discard');
    expect(model.cards().filter((c) => c.zone === 'land-of-redemption')).toEqual([]);
  });
});

describe('places in battle', () => {
  it('puts the opponent\'s band in a row, and its enhancement on the character the script names', async () => {
    const two = withStep(band, 'block', (s) => ({
      ...s,
      actions: [
        { type: 'block', character: giant },
        { type: 'block', character: archer },
        { type: 'playEnhancement', card: sword, on: archer },
      ],
    } as Step));
    const { model } = await playTo(two, 'strength');
    const [theGiant, theArcher, theSword] = [giant, archer, sword].map((ref) => at(model, ref));
    const xs = [theGiant, theArcher, theSword].map((c) => c.posX as number);
    const width = cardWidth(model);
    // The characters: the first free place each time, counting out from the
    // middle, side by side and at one height.
    expect(xs[0]).toBe(freeBattleSlot([], width).x);
    expect(xs[1]).toBe(freeBattleSlot([xs[0]], width).x);
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(width);
    expect(xs[1] - xs[0]).toBeLessThan(width * 1.2);
    expect(theArcher.posY).toBe(theGiant.posY);
    // Sword: on the Archer, at his height, a third of a card further out.
    expect(theSword.posY).toBe(theArcher.posY);
    expect(xs[2] - xs[1]).toBeCloseTo(width / 3, 3);
    // Played after him, so the table draws it on top of him.
    expect(theSword.zoneIndex).toBeGreaterThan(theArcher.zoneIndex);
    // All three fight for the opponent: the side the totals count them on.
    for (const ref of [giant, archer, sword]) expect(at(model, ref)).toMatchObject({ zone: 'battle', ownerSeat: 1 });
  });

  it('still takes a position the script gives', async () => {
    const placed = withStep(band, 'block', (s) => ({ ...s, actions: [{ type: 'block', character: giant, at: { x: 0.8, y: 0.05 } }] } as Step));
    const { model } = await playTo(placed, 'strength');
    expect(at(model, giant).posX).toBe(0.8);
  });

  it('slides a character the learner put on top of another to the place beside it, without comment, before moving on', async () => {
    const { model, out } = await playTo(band, 'band');
    const deborahX = at(model, deborah).posX as number;
    // A tap on the same spot twice: Samson lands exactly on Deborah.
    await model.moveCard(at(model, samson).id, 'battle', String(deborahX), '0.05', null);

    const repair = runLesson(band, out.progress, model.snapshot());
    expect(repair.stepId).toBe('band');
    expect(repair.next).toMatchObject({ kind: 'repair', silent: true });
    expect(repair.tutor!.text).toBe('She brings Samson.');
    expect(repair.progress.missCount).toBe(0);
    expect(repair.gate).toEqual({ moves: [], controls: [], menus: [], notes: [] });
    if (repair.next.kind !== 'repair') throw new Error('expected a repair');

    await runRepairs(repair.next.repairs, model);
    const samsonX = at(model, samson).posX as number;
    // Beside her, a little further out, and covering no part of her.
    expect(samsonX - deborahX).toBeGreaterThanOrEqual(cardWidth(model));
    expect(samsonX - deborahX).toBeLessThan(cardWidth(model) * 1.5);
    expect(at(model, samson)).toMatchObject({ zone: 'battle', ownerSeat: 0 });
    // Deborah was not touched.
    expect(at(model, deborah).posX).toBe(deborahX);
    // Now the step is done.
    expect(runLesson(band, repair.progress, model.snapshot()).stepId).toBe('block');
  });

  // A character left across the corner of another is tidied too, not only one
  // that hides more than half of it. (An enhancement is another matter: it
  // belongs on its character, see below.)
  it('slides a character that overlaps its neighbour only a little to the place beside it, too', async () => {
    const { model, out } = await playTo(band, 'band');
    const deborahX = at(model, deborah).posX as number;
    // Set down across Deborah's corner, and higher up the battle zone.
    await model.moveCard(at(model, samson).id, 'battle', String(deborahX + cardWidth(model) * 0.7), '0.3', null);
    const repair = runLesson(band, out.progress, model.snapshot());
    expect(repair.stepId).toBe('band');
    expect(repair.next).toMatchObject({ kind: 'repair', silent: true });
    if (repair.next.kind !== 'repair') throw new Error('expected a repair');
    await runRepairs(repair.next.repairs, model);
    expect((at(model, samson).posX as number) - deborahX).toBeGreaterThanOrEqual(cardWidth(model));
    expect(at(model, samson).posY).toBe(at(model, deborah).posY);
    expect(runLesson(band, repair.progress, model.snapshot()).stepId).toBe('block');
  });

  // The site owner (2026-11-28): banded Heroes "should visually exist on the
  // same axis". A card let go of clear of its neighbour, but higher or lower
  // or further off, is brought into the row as well.
  it('brings a card set down clear of its neighbour into the row, level with it', async () => {
    const { model, out } = await playTo(band, 'band');
    const deborahX = at(model, deborah).posX as number;
    await model.moveCard(at(model, samson).id, 'battle', String(deborahX + cardWidth(model) * 1.6), '0.33', null);
    const repair = runLesson(band, out.progress, model.snapshot());
    expect(repair).toMatchObject({ stepId: 'band', next: { kind: 'repair', silent: true } });
    expect(repair.progress.missCount).toBe(0);
    if (repair.next.kind !== 'repair') throw new Error('expected a repair');
    await runRepairs(repair.next.repairs, model);
    expect(at(model, samson).posX).toBe(freeBattleSlot([deborahX], cardWidth(model)).x);
    expect(at(model, samson).posY).toBe(at(model, deborah).posY);
    // One slide, and the step is done.
    expect(runLesson(band, repair.progress, model.snapshot()).stepId).toBe('block');
  });

  it('leaves alone a card that is already in its place', async () => {
    const { model, out } = await playTo(band, 'band');
    const place = freeBattleSlot([at(model, deborah).posX as number], cardWidth(model));
    await model.moveCard(at(model, samson).id, 'battle', String(place.x), String(place.y), null);
    expect(runLesson(band, out.progress, model.snapshot()).stepId).toBe('block');
  });

  // The site owner (2026-11-28): "Enhancements are usually played to stack
  // directly ontop of characters, only ofset by a little."
  it('puts an enhancement on its character wherever on their half the learner lets go of it', async () => {
    const width = cardWidth(createTableModel(band));
    for (const [x, y] of [['0.6', '0.2'], ['0.62', '0.4'], ['0.85', '0.3'], ['0.55', '0.05']]) {
      const { model, out } = await playTo(band, 'strength');
      const hero = at(model, deborah);
      await model.moveCard(at(model, strength).id, 'battle', x, y, null);
      const repair = runLesson(band, out.progress, model.snapshot());
      expect(repair, `dropped at ${x}, ${y}`).toMatchObject({ stepId: 'strength', next: { kind: 'repair', silent: true } });
      expect(repair.tutor!.text).toBe('Play Strength.');
      expect(repair.progress.missCount).toBe(0);

      const after = await settle(band, model, out.progress);
      expect(after.stepId).toBe('end');
      const played = at(model, strength);
      // On her, at her height, a third of a card further out: most of it
      // over her, and her inner third (her corner box) left showing.
      expect(played.posY).toBe(hero.posY);
      expect((played.posX as number) - (hero.posX as number)).toBeCloseTo(width / 3, 3);
      // Moved last, so the table draws it on top of her.
      expect(played.zoneIndex).toBeGreaterThan(hero.zoneIndex);
      // She was not touched.
      expect(at(model, deborah)).toMatchObject({ posX: hero.posX, posY: hero.posY });
    }
  });

  it('puts a second enhancement a third of a card beyond the first', async () => {
    const twoEnhancements = withStep(band, 'end', (s) => ({
      ...s,
      bubble: { text: 'Play Honey.', mood: 'question' },
      allow: { moves: [{ card: honey, from: myHand, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: honey, side: 0 }],
    } as Step));
    const { model, out } = await playTo(twoEnhancements, 'end');
    // Dropped straight onto the Hero, on top of both cards.
    await model.moveCard(at(model, honey).id, 'battle', String(at(model, deborah).posX), '0.1', null);
    await settle(twoEnhancements, model, out.progress);
    const [hero, first, second] = [deborah, strength, honey].map((ref) => at(model, ref));
    const width = cardWidth(model);
    expect([first.posY, second.posY]).toEqual([hero.posY, hero.posY]);
    expect((first.posX as number) - (hero.posX as number)).toBeCloseTo(width / 3, 3);
    expect((second.posX as number) - (hero.posX as number)).toBeCloseTo((2 * width) / 3, 3);
    // Each lies on the one before it.
    expect(first.zoneIndex).toBeGreaterThan(hero.zoneIndex);
    expect(second.zoneIndex).toBeGreaterThan(first.zoneIndex);
  });

  it('puts the next character of a band beyond the cards lying on the first', async () => {
    const lateBand = withStep(band, 'end', (s) => ({
      ...s,
      bubble: { text: 'Samson comes back.', mood: 'question' },
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: samson, side: 0 }],
    } as Step));
    const { model, out } = await playTo(lateBand, 'end');
    await model.moveCard(at(model, samson).id, 'battle', '0.61', '0.3', null);
    await settle(lateBand, model, out.progress);
    // Clear of Strength, which lies on Deborah, and level with her.
    expect((at(model, samson).posX as number) - (at(model, strength).posX as number)).toBeGreaterThanOrEqual(cardWidth(model));
    expect(at(model, samson).posY).toBe(at(model, deborah).posY);
  });

  it('gives a card dropped on the wrong half a free place, not the one a card is on', async () => {
    const { model, out } = await playTo(band, 'band');
    const deborahX = at(model, deborah).posX as number;
    await model.moveCard(at(model, samson).id, 'battle', '0.1', '0.05', null);
    const repair = runLesson(band, out.progress, model.snapshot());
    expect(repair.next).toMatchObject({ kind: 'repair', silent: true });
    if (repair.next.kind !== 'repair') throw new Error('expected a repair');

    await runRepairs(repair.next.repairs, model);
    const samsonX = at(model, samson).posX as number;
    expect(samsonX).toBeGreaterThanOrEqual(0.5);
    expect(Math.abs(samsonX - deborahX)).toBeGreaterThanOrEqual(cardWidth(model));
    expect(runLesson(band, repair.progress, model.snapshot()).stepId).toBe('block');
  });

  it('does not go round in circles when a side has no room left', async () => {
    const { model, out } = await playTo(band, 'band');
    const deborahX = at(model, deborah).posX as number;
    await model.moveCard(at(model, samson).id, 'battle', String(deborahX), '0.05', null);
    // Cards so wide that one fills the half: there is nowhere better to go.
    const cramped = { ...model.snapshot(), battleCardRelW: 0.35 };
    const next = runLesson(band, out.progress, cramped);
    expect(next.next.kind).not.toBe('repair');
    expect(next.stepId).toBe('block');
  });

  it('has the test learner put each card in its place, with nothing to tidy', async () => {
    const twoEnhancements = withStep(band, 'end', (s) => ({
      ...s,
      bubble: { text: 'Play Honey.', mood: 'question' },
      allow: { moves: [{ card: honey, from: myHand, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: honey, side: 0 }],
    } as Step));
    const { model, out } = await playTo(twoEnhancements, 'end');
    await learnerActs(model, out.gate);
    const xs = [deborah, strength, honey].map((ref) => at(model, ref).posX as number);
    expect(new Set(xs).size).toBe(3);
    // And the runner finds nothing out of place.
    expect(runLesson(twoEnhancements, out.progress, model.snapshot()).next.kind).not.toBe('repair');
  });

  it('plays to the end when the learner lets go of every card by hand, tidying each without comment', async () => {
    const { model, see, problems } = withBattleChecks(band, createTableModel(band));
    const { out, trace } = await playLesson(band, model, { onOutput: see, byHand: true });
    expect(problems).toEqual([]);
    expect(out.status).toBe('complete');
    const repairs = trace.filter((t) => t.next.kind === 'repair');
    // One slide for each of the three cards put into battle, and no more.
    expect(repairs.map((t) => t.stepId)).toEqual(['attack', 'band', 'strength']);
    for (const t of repairs) {
      expect(t.next).toMatchObject({ silent: true, repairs: [{ type: 'returnCard', toZone: 'battle', toSeat: 0 }] });
      expect(t.progress.missCount).toBe(0);
    }
  });
});

describe('a note on a card', () => {
  it('is written by the script, seen on the table, and not written twice', async () => {
    const { model, out: atBand } = await playTo(band, 'band');
    await learnerActs(model, atBand.gate);
    const notes: string[] = [];
    const counting: LessonReducers = {
      ...model,
      setNote: (cardId, text) => { notes.push(text); return model.setNote(cardId, text); },
    };
    const out = await settle(band, model, atBand.progress, counting);
    expect(out.stepId).toBe('strength');
    expect(notes).toEqual(['Negated']);
    expect(at(model, deborah).note).toBe('Negated');
    expect(at(model, samson).note).toBe('');
  });

  it('stays on a card that goes home from battle, until the script clears it', async () => {
    const { model, out } = await playTo(band, 'end');
    expect(at(model, deborah)).toMatchObject({ zone: 'battle', note: 'Negated' });
    await learnerActs(model, out.gate);
    expect(at(model, deborah)).toMatchObject({ zone: 'territory', note: 'Negated' });
    const done = await settle(band, model, out.progress);
    expect(done.status).toBe('complete');
    expect(at(model, deborah).note).toBe('');
  });

  it('is cleared by a note of no text: sent once, and the card then has none', async () => {
    const { model, out } = await playTo(band, 'end');
    await learnerActs(model, out.gate);
    expect(at(model, deborah).note).toBe('Negated');
    expect(model.snapshot().cards.filter((c) => isNegatedNote(c.note)).map((c) => c.id)).toEqual([at(model, deborah).id]);

    // The runner asks for exactly this, on the card that stayed in play.
    const asked = runLesson(band, out.progress, model.snapshot());
    expect(asked.stepId).toBe('clear');
    expect(asked.next).toEqual({
      kind: 'opponent',
      action: { type: 'setNote', cardId: at(model, deborah).id, text: '' },
      first: false,
    });

    const sent: string[] = [];
    const counting: LessonReducers = {
      ...model,
      setNote: (cardId, text) => { sent.push(text); return model.setNote(cardId, text); },
    };
    const done = await settle(band, model, out.progress, counting);
    expect(done.status).toBe('complete');
    expect(sent).toEqual(['']);
    expect(at(model, deborah)).toMatchObject({ zone: 'territory', note: '' });
    // No card on the table has a note left, so the table stamps nothing.
    expect(model.snapshot().cards.filter((c) => isNegatedNote(c.note))).toEqual([]);
  });

  it('is not cleared twice: a card with no note already counts as cleared', async () => {
    // The same lesson, but nothing ever writes the note.
    const neverNoted = withStep(band, 'negated', (s) => ({
      ...s,
      actions: [{ type: 'moveCard', card: samson, to: myTerritory }],
    } as Step));
    const { model, out } = await playTo(neverNoted, 'end');
    await learnerActs(model, out.gate);
    const done = await settle(neverNoted, model, out.progress, {
      ...model,
      setNote: () => Promise.reject(new Error('there was nothing to clear')),
    });
    expect(done.status).toBe('complete');
  });

  it('is dropped by the table when the card leaves play', async () => {
    const { model } = await playTo(band, 'strength');
    const id = at(model, deborah).id;
    await model.moveCard(id, 'discard', '', '', 0);
    expect(at(model, deborah)).toMatchObject({ zone: 'discard', note: '' });
  });

  it('is trimmed, and refused over 40 characters, as the game server does', async () => {
    const model = createTableModel(band);
    const id = at(model, samson).id;
    await model.setNote(id, '  Prevented ');
    expect(at(model, samson).note).toBe('Prevented');
    await expect(model.setNote(id, 'x'.repeat(41))).rejects.toThrow('Note too long');
    expect(at(model, samson).note).toBe('Prevented');
  });

  it('counts as written when the script\'s text only differs by the spaces the table trims', async () => {
    const spaced = withStep(band, 'negated', (s) => ({
      ...s,
      actions: [{ type: 'setNote', card: deborah, text: ' Negated ' }, { type: 'moveCard', card: samson, to: myTerritory }],
    } as Step));
    const { model } = await playTo(spaced, 'strength');
    expect(at(model, deborah).note).toBe('Negated');
  });
});

describe('a card moved for an ability', () => {
  it('goes back to the spot in the territory it entered the battle from', async () => {
    const { model: before } = await playTo(band, 'band');
    const home = at(before, samson);
    expect(home.zone).toBe('territory');

    const { model } = await playTo(band, 'strength');
    expect(at(model, samson)).toMatchObject({ zone: 'territory', ownerSeat: 0, posX: home.posX, posY: home.posY });
  });

  it('takes the position the script gives instead', async () => {
    const placed = withStep(band, 'negated', (s) => ({
      ...s,
      actions: [{ type: 'moveCard', card: samson, to: myTerritory, at: { x: 0.7, y: 0.6 } }],
    } as Step));
    const { model } = await playTo(placed, 'strength');
    expect(at(model, samson)).toMatchObject({ zone: 'territory', posX: 0.7, posY: 0.6 });
  });

  it('goes into battle on its owner\'s side, in a free place, and stays its owner\'s', async () => {
    // The opponent's ability pulls the learner's Samson into the fight.
    const pulled = withStep(
      withStep(band, 'band', (s) => ({ ...s, kind: 'say', bubbles: [{ text: 'Samson stays home.', mood: 'happy' }] } as Step)),
      'negated',
      (s) => ({ ...s, leavesBattleByAbility: undefined, actions: [{ type: 'moveCard', card: samson, to: { zone: 'battle', seat: 0 } }] } as Step),
    );
    const { model } = await playTo(pulled, 'strength');
    expect(at(model, samson)).toMatchObject({ zone: 'battle', ownerSeat: 0 });
    const gap = Math.abs((at(model, samson).posX as number) - (at(model, deborah).posX as number));
    expect(gap).toBeGreaterThanOrEqual(cardWidth(model));
  });

  it('can put a card in a hand or a discard pile, with no position', async () => {
    const toHand = withStep(band, 'negated', (s) => ({ ...s, actions: [{ type: 'moveCard', card: samson, to: myHand }] } as Step));
    const { model } = await playTo(toHand, 'strength');
    expect(at(model, samson)).toMatchObject({ zone: 'hand', ownerSeat: 0, posX: null });

    const toDiscard = withStep(band, 'negated', (s) => ({
      ...s,
      // The pile is the card's own, whichever seat the script names.
      actions: [{ type: 'moveCard', card: samson, to: { zone: 'discard', seat: 1 } }],
    } as Step));
    const { model: second } = await playTo(toDiscard, 'strength');
    expect(at(second, samson)).toMatchObject({ zone: 'discard', ownerSeat: 0 });
  });

  it('is not sent again for a card that is already there', async () => {
    const { model, out: atBand } = await playTo(band, 'band');
    await learnerActs(model, atBand.gate);
    let out = await settle(band, model, atBand.progress, { ...model, moveCard: sentButNotSeen });
    // The runner is waiting to see Samson move. Someone else moves him.
    expect(out.stepId).toBe('negated');
    await model.moveCard(at(model, samson).id, 'territory', '0.2', '0.2', 0);
    out = await settle(band, model, out.progress, { ...model, moveCard: () => Promise.reject(new Error('sent twice')) });
    expect(out.stepId).toBe('strength');
    expect(out.status).toBe('do');
  });
});

describe('a step that acts out an ability', () => {
  it('never says the opponent is thinking, and skips the long pause before a decision', async () => {
    const model = createTableModel(band);
    const seen = new Map<string, RunnerOutput[]>();
    await playLesson(band, model, {
      onOutput: (o) => seen.set(o.stepId ?? '', [...(seen.get(o.stepId ?? '') ?? []), o]),
    });

    // The opponent's own move: thinking, and the long pause first.
    const block = seen.get('block')!;
    expect(block.some((o) => o.thinking)).toBe(true);
    expect(block.find((o) => o.next.kind === 'opponent')!.next).toMatchObject({ first: true });

    for (const id of ['negated', 'clear']) {
      const outs = seen.get(id)!;
      expect(outs.length, id).toBeGreaterThan(0);
      expect(outs.every((o) => o.status === 'opponent' && !o.thinking), id).toBe(true);
      const sent = outs.filter((o) => o.next.kind === 'opponent');
      expect(sent.length, id).toBeGreaterThan(0);
      for (const o of sent) expect(o.next, id).toMatchObject({ first: false });
    }
  });

  it('says its line when its first action lands, like any opponent step', async () => {
    const { model, out: atBand } = await playTo(band, 'band');
    await learnerActs(model, atBand.gate);
    // Up to the first action of `negated`, not yet carried out.
    let out = await settle(band, model, atBand.progress, { ...model, setNote: sentButNotSeen });
    expect(out.stepId).toBe('negated');
    expect(out.tutor).toBeNull();
    await model.setNote(at(model, deborah).id, 'Negated');
    out = runLesson(band, out.progress, model.snapshot());
    expect(out.tutor!.text).toBe('The band is negated. Samson goes home.');
    expect(out.thinking).toBe(false);
  });
});

describe('End Battle as the learner\'s control', () => {
  it('is switched on by the step, pointed at, and ends the battle with no winner', async () => {
    const { model, out } = await playTo(band, 'end');
    expect(model.snapshot().battleState).toBe('active');
    expect(out.gate).toEqual({ moves: [], controls: ['end-battle'], menus: [], notes: [] });
    expect(isControlLive(out.gate, 'end-battle')).toBe(true);
    expect(isControlLive(out.gate, 'win-battle')).toBe(false);
    expect(out.highlight).toEqual({ kind: 'control', control: 'end-battle' });

    await learnerActs(model, out.gate);
    expect(model.snapshot().battleState).toBe('');
    expect(model.cards().filter((c) => c.zone === 'land-of-redemption')).toEqual([]);
    expect(runLesson(band, out.progress, model.snapshot()).stepId).toBe('clear');
  });
});

describe('a step\'s own banner line', () => {
  it('is given for that step only, on every answer, whatever kind of step it is', async () => {
    const lesson = withStep(band, 'strength', (s) => ({ ...s, banner: 'Initiative: You' }));
    const model = createTableModel(lesson);
    const banners = new Map<string, Set<string | null>>();
    await playLesson(lesson, model, {
      onOutput: (o) => banners.set(o.stepId ?? '', new Set([...(banners.get(o.stepId ?? '') ?? []), o.banner])),
    });
    expect([...banners.get('negated')!]).toEqual(['Band negated']);
    expect([...banners.get('strength')!]).toEqual(['Initiative: You']);
    for (const id of ['place', 'attack', 'band', 'block', 'end', 'clear', 'done']) {
      expect([...banners.get(id)!], id).toEqual([null]);
    }
  });

  it('goes when the lesson stops', async () => {
    const { model, out: atBand } = await playTo(band, 'band');
    await learnerActs(model, atBand.gate);
    const out = await settle(band, model, atBand.progress, { ...model, setNote: () => Promise.reject(new Error('no')) });
    expect(out.status).toBe('stopped');
    expect(out.stepId).toBe('negated');
    expect(out.banner).toBeNull();
    expect(out.failure).toEqual({ action: 'setNote', reducer: 'setNote', message: 'no' });
  });
});

describe('a character that leaves battle by an ability', () => {
  it('is let through by the battle check only in a step that names it', async () => {
    const undeclared = withStep(band, 'negated', (s) => ({ ...s, leavesBattleByAbility: undefined }));
    const { model, see, problems, byAbility } = withBattleChecks(undeclared, createTableModel(undeclared));
    // The check refuses the move, as the game server would refuse a call: the lesson stops there.
    const { out } = await playLesson(undeclared, model, { onOutput: see });
    expect(out).toMatchObject({ status: 'stopped', stepId: 'negated' });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^negated: Samson left the battle for territory/);
    expect(byAbility).toEqual([]);

    // Named in another step, it is still refused in this one.
    const elsewhere = withStep(undeclared, 'block', (s) => ({ ...s, leavesBattleByAbility: [samson] }));
    const second = withBattleChecks(elsewhere, createTableModel(elsewhere));
    await playLesson(elsewhere, second.model, { onOutput: second.see });
    expect(second.problems).toHaveLength(1);
  });

  it('still holds a discard to the numbers when the step names a different card', async () => {
    // Deborah (4/4) is discarded while the Giant (6/12) has her losing: fine.
    const beaten = withStep(band, 'negated', (s) => ({
      ...s,
      actions: [{ type: 'moveCard', card: samson, to: myTerritory }, { type: 'discard', card: deborah }],
    } as Step));
    const first = withBattleChecks(beaten, createTableModel(beaten));
    await playLesson(beaten, first.model, { onOutput: first.see });
    expect(first.problems).toEqual([]);
    expect(first.byAbility).toEqual(['Samson']);
    expect(first.defeated).toEqual(['Deborah']);

    // The Giant is discarded while he is winning: the check refuses it.
    const wrong = withStep(band, 'negated', (s) => ({
      ...s,
      actions: [{ type: 'moveCard', card: samson, to: myTerritory }, { type: 'discard', card: giant }],
    } as Step));
    const second = withBattleChecks(wrong, createTableModel(wrong));
    const { out } = await playLesson(wrong, second.model, { onOutput: second.see });
    expect(out.status).toBe('stopped');
    expect(second.problems).toHaveLength(1);
    expect(second.problems[0]).toMatch(/^negated: Giant was discarded from battle, but the numbers do not have it losing/);
    expect(second.defeated).toEqual([]);
  });

  it('lets a declared discard through when the numbers would not', async () => {
    const byAbility = withStep(band, 'negated', (s) => ({
      ...s,
      leavesBattleByAbility: [samson, giant],
      actions: [{ type: 'moveCard', card: samson, to: myTerritory }, { type: 'discard', card: giant }],
    } as Step));
    const checks = withBattleChecks(byAbility, createTableModel(byAbility));
    await playLesson(byAbility, checks.model, { onOutput: checks.see });
    expect(checks.problems).toEqual([]);
    expect(checks.byAbility).toEqual(['Samson', 'Giant']);
    expect(checks.defeated).toEqual([]);
  });
});

describe('the learner acting out an ability on the opponent\'s character', () => {
  // The learner's card says "Discard an evil character": the learner puts the
  // opponent's Giant, in battle, into a discard pile. Either pile is allowed,
  // because on a phone the learner's own side is the one offered first; the
  // table sends a discarded card to its owner's pile whichever was meant.
  const theirBattle = { zone: 'battle', seat: 1 } as const;
  const dagger = withStep(band, 'strength', (s) => ({
    ...s,
    leavesBattleByAbility: [giant],
    bubble: { text: 'Discard the Giant.', mood: 'question', pointAt: { kind: 'card', card: giant } },
    allow: {
      moves: [
        { card: giant, from: theirBattle, to: { zone: 'discard', seat: 1 } },
        { card: giant, from: theirBattle, to: { zone: 'discard', seat: 0 } },
      ],
    },
    expect: [{ type: 'cardInZone', card: giant, zone: 'discard', seat: 1 }],
  } as Step));

  it('opens the gate for the opponent\'s card, to either discard pile', async () => {
    const { model, out } = await playTo(dagger, 'strength');
    const id = at(model, giant).id;
    expect(out.gate).toEqual({
      moves: [{ cardId: id, cardName: 'Giant', to: [{ zone: 'discard', seat: 1 }, { zone: 'discard', seat: 0 }] }],
      controls: [],
      menus: [],
      notes: [],
    });
    expect(out.highlight).toEqual({ kind: 'card', cardId: id, card: giant });
  });

  it.each([['the opponent\'s pile', 1], ['the learner\'s own pile', 0]] as const)(
    'moves on when the card is dropped on %s, and it lands in its owner\'s pile',
    async (_, seat) => {
      const { model, out } = await playTo(dagger, 'strength');
      await model.moveCard(at(model, giant).id, 'discard', '', '', seat);
      expect(at(model, giant)).toMatchObject({ zone: 'discard', ownerSeat: 1 });
      const next = runLesson(dagger, out.progress, model.snapshot());
      expect(next.stepId).toBe('end');
      expect(next.next.kind).not.toBe('repair');
    },
  );

  it('plays through the battle check, which counts it as an ability and not a defeat', async () => {
    const checks = withBattleChecks(dagger, createTableModel(dagger));
    const { out } = await playLesson(dagger, checks.model, { onOutput: checks.see });
    expect(checks.problems).toEqual([]);
    expect(out.status).toBe('complete');
    expect(checks.byAbility).toEqual(['Samson', 'Giant']);
    expect(checks.defeated).toEqual([]);
  });

  it('is refused by the battle check when the step does not say an ability did it', async () => {
    // The Giant (6/12) is beating Deborah (4/4): the numbers do not discard him.
    const unsaid = withStep(dagger, 'strength', (s) => ({ ...s, leavesBattleByAbility: undefined }));
    const checks = withBattleChecks(unsaid, createTableModel(unsaid));
    await expect(playLesson(unsaid, checks.model, { onOutput: checks.see })).rejects.toThrow(/Giant was discarded from battle/);
    expect(checks.problems).toHaveLength(1);
  });

  it('puts the card back if the learner takes it anywhere else', async () => {
    const { model, out } = await playTo(dagger, 'strength');
    await model.moveCard(at(model, giant).id, 'territory', '0.2', '0.2', 1);
    const repair = runLesson(dagger, out.progress, model.snapshot());
    expect(repair.next).toMatchObject({ kind: 'repair', silent: false });
    await settle(dagger, model, out.progress);
    expect(at(model, giant)).toMatchObject({ zone: 'battle', ownerSeat: 1 });
  });
});

describe('a reload in the middle of the new steps', () => {
  const game = { code: 'ABC123', gameId: '7' };
  /** What the browser stores, read back the way a reload reads it. */
  const reload = (lesson: Lesson, progress: LessonProgress) =>
    resumeProgress(lesson, game, parseSavedPosition(JSON.stringify(toSavedPosition(lesson, game, progress, 1000))));

  it('picks an ability step up after the action that already landed, and sends only the rest', async () => {
    const { model, out: atBand } = await playTo(band, 'band');
    await learnerActs(model, atBand.gate);
    // The note is written; the reload comes before Samson is moved.
    const before = await settle(band, model, atBand.progress, { ...model, moveCard: sentButNotSeen });
    expect(before.stepId).toBe('negated');
    expect(before.progress.actionIndex).toBe(1);

    const resumed = reload(band, before.progress)!;
    expect(resumed).toMatchObject({ stepIndex: before.progress.stepIndex, actionIndex: 1, actionSent: false });

    const sent: string[] = [];
    const recording: LessonReducers = {
      ...model,
      setNote: (cardId, text) => { sent.push('setNote'); return model.setNote(cardId, text); },
      moveCard: (...args) => { sent.push('moveCard'); return model.moveCard(...args); },
    };
    const first = runLesson(band, resumed, model.snapshot());
    // The step's line is up, its banner is back, and nobody is "thinking".
    expect(first).toMatchObject({ stepId: 'negated', banner: 'Band negated', thinking: false });
    expect(first.tutor!.text).toBe('The band is negated. Samson goes home.');
    const after = await settle(band, model, resumed, recording);
    expect(after.stepId).toBe('strength');
    expect(sent).toEqual(['moveCard']);
    expect(at(model, deborah).note).toBe('Negated');
    expect(at(model, samson).zone).toBe('territory');
  });

  it('finds an action that landed just before the reload, and does not send it again', async () => {
    const { model, out: atBand } = await playTo(band, 'band');
    await learnerActs(model, atBand.gate);
    // Saved before the runner saw the note on the table.
    const before = await settle(band, model, atBand.progress, { ...model, setNote: sentButNotSeen });
    expect(before.progress).toMatchObject({ actionIndex: 0, actionSent: true });
    await model.setNote(at(model, deborah).id, 'Negated');

    const after = await settle(band, model, reload(band, before.progress)!, {
      ...model,
      setNote: () => Promise.reject(new Error('sent twice')),
    });
    expect(after.stepId).toBe('strength');
  });

  it('comes back to the End Battle step with the control on and the note still on the card', async () => {
    const { model, out } = await playTo(band, 'end');
    const resumed = reload(band, out.progress)!;
    const again = runLesson(band, resumed, model.snapshot());
    expect(again.stepId).toBe('end');
    expect(again.gate).toEqual({ moves: [], controls: ['end-battle'], menus: [], notes: [] });
    expect(at(model, deborah).note).toBe('Negated');
    // The saved place needs nothing new: the banner and the sign come from the step.
    expect(Object.keys(toSavedPosition(band, game, out.progress, 1000)).sort()).toEqual(
      ['actionIndex', 'baseline', 'bubbleIndex', 'code', 'complete', 'gameId', 'lessonId', 'nextTapped', 'rewindBaselines', 'routes', 'savedAt', 'script', 'stepIndex', 'v'],
    );
  });

  it('keeps a place saved in a step whose card was slid off another', async () => {
    const { model, out } = await playTo(band, 'band');
    const deborahX = at(model, deborah).posX as number;
    await model.moveCard(at(model, samson).id, 'battle', String(deborahX), '0.05', null);
    // Reloaded with Samson still on top of Deborah: the runner slides him, then moves on.
    const resumed = reload(band, runLesson(band, out.progress, model.snapshot()).progress)!;
    expect(runLesson(band, resumed, model.snapshot()).next).toMatchObject({ kind: 'repair', silent: true });
    const after = await settle(band, model, resumed);
    expect(after.stepId).toBe('strength');
    expect(at(model, samson).posX).not.toBe(deborahX);
  });
});
