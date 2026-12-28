// The Mass banding drill: its cards, and the whole script played against the
// in-memory table model by every choice the learner has.

import { describe, expect, it } from 'vitest';
import { gateHidesBattleButtons } from '@/app/play/lesson/lessonGate';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { expectedDeck, findCard, noteMiss, runLesson, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { parseSavedPosition, resumeProgress, toSavedPosition } from '../../../runner/lessonResume';
import { createTableModel, type TableModel } from '../../../runner/tableModel';
import { battleLayoutProblems, initiative, losing, territoryRowProblems, withBattleChecks } from '../../../runner/__tests__/battleChecks';
import { battleRow, playLesson, type LearnerChoice } from '../../../runner/__tests__/playLesson';
import type { Screen } from '../../../runner/__tests__/tidyTable';
import { COURSE } from '../../registry';
import type { CardRef, Seat } from '../../types';
import { massBandingLesson as lesson } from '../lesson';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;
const mine = (name: string): CardRef => ({ seat: LEARNER, name });
const theirs = (name: string): CardRef => ({ seat: OPPONENT, name });
const HANNAH = 'Hannah, Mother of Samuel';
const JEPHTHAH = 'Jephthah, the Rash';
const DEBORAH = 'Deborah the Judge';
const GIANT = 'The Twelve-Fingered Giant';
const ACHISH = 'King Achish';
const JUDGES = [JEPHTHAH, 'Gideon', 'Eli'];
const BAND = [DEBORAH, 'Jair', 'Samson'];

const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;
const inHand = (model: TableModel, seat: Seat) => model.cards().filter((c) => c.zone === 'hand' && c.ownerSeat === seat).map((c) => c.def);

function totals(model: TableModel): string {
  const side = (seat: Seat) => {
    const sum = (key: 'strength' | 'toughness') => battleRow(model, seat).reduce((n, c) => n + Number(c.def[key] || 0), 0);
    return `${sum('strength')}/${sum('toughness')}`;
  };
  return `${side(LEARNER)} v ${side(OPPONENT)}`;
}

interface Way {
  judges?: string[];
  third?: boolean;
  blocker?: string;
  /** Who is left facing King Achish, in turn: Samson first springs the trap. */
  left?: string[];
}

async function play(
  { judges = [JEPHTHAH, 'Gideon'], third = false, blocker = GIANT, left = [DEBORAH] }: Way,
  { model = createTableModel(lesson), byHand = false, screen, onOutput = () => {} }:
  { model?: TableModel; byHand?: boolean; screen?: Screen; onOutput?: (o: RunnerOutput, m: TableModel) => void } = {},
) {
  const sendHome = (stays: string): LearnerChoice => ({ only: BAND.filter((n) => n !== stays).map(theirs) });
  const choose: Record<string, LearnerChoice> = {
    't1-band': { only: [mine(judges[0])] },
    't1-second': { only: [mine(judges[1])] },
    't2-block': { only: [mine(blocker)] },
    't1-third': third ? { only: JUDGES.map(mine) } : 'next',
    ...(blocker === ACHISH ? { 't2-choose': sendHome(left[0]) } : {}),
  };
  const { out } = await playLesson(lesson, model, {
    byHand, screen, choose,
    onOutput: (o) => {
      if (o.stepId === 't2-trap-why') choose['t2-choose'] = sendHome(left[1]);
      onOutput(o, model);
    },
  });
  return { out, model };
}

const PAIRS = [[JEPHTHAH, 'Gideon'], [JEPHTHAH, 'Eli'], ['Gideon', 'Eli']];
const WAYS: Way[] = [
  ...PAIRS.flatMap((judges) => [{ judges }, { judges, third: true }]),
  { blocker: ACHISH, left: [DEBORAH] },
  { blocker: ACHISH, left: ['Jair'] },
  { blocker: ACHISH, left: ['Samson', DEBORAH] },
  { blocker: ACHISH, left: ['Samson', 'Jair'], third: true },
];

describe('Mass banding: its cards and place', () => {
  const card = (name: string) => lesson.seats.flatMap((s) => s.deck).find((c) => c.name === name)!;

  it('still have the numbers and words he says', () => {
    const names = [HANNAH, ...JUDGES, 'As One Man', ACHISH, GIANT, 'Goliath', ...BAND];
    expect(names.map((n) => `${card(n).name} ${card(n).strength}/${card(n).toughness}`)).toEqual([
      `${HANNAH} 2/2`, `${JEPHTHAH} 7/4`, 'Gideon 6/6', 'Eli 8/8', 'As One Man 2/2', `${ACHISH} 8/7`, `${GIANT} 6/12`,
      'Goliath 12/12', `${DEBORAH} 4/4`, 'Jair 5/4', 'Samson 10/10',
    ]);
    expect(card('As One Man').ability).toBe('Hero may band to up to 3 Judges.');
    expect(card(ACHISH).ability).toBe('Withdraw all but one hero in battle.');
    expect(card(GIANT).ability).toBe('Negate band abilities.');
    expect(card(DEBORAH).ability).toBe('May band to a Judge.');
    expect(card('Jair').ability).toMatch(/^STAR: .*May band to a Judge\.$/);
    // Who is a Judge: the three to bring in, and the two banded to. Hannah is not.
    for (const n of [...JUDGES, 'Jair', 'Samson']) expect(card(n).identifier, n).toMatch(/\bJudge\b/);
    expect(card(HANNAH).identifier).not.toMatch(/Judge/);
    // The Judges she brings have no ability of their own to talk about.
    for (const n of [HANNAH, ...JUDGES]) expect(card(n).ability, n).toBe('');
    expect(card('As One Man').brigade).toBe(card(HANNAH).brigade);
    for (const c of lesson.seats.flatMap((s) => s.deck)) expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
  });

  it('is the tenth lesson', () => {
    expect(COURSE[9]).toMatchObject({ lesson, title: 'Mass banding', level: 'advanced' });
  });

  it('has unique step ids, and two or three lines for a wrong move', () => {
    expect(new Set(lesson.steps.map((s) => s.id)).size).toBe(lesson.steps.length);
    for (const s of lesson.steps) if (s.kind === 'do') expect([2, 3], s.id).toContain(s.notThatOne.length);
  });
});

describe('Mass banding: the whole script', () => {
  it.each(WAYS.map((w) => [JSON.stringify(w), w] as const))('plays to three souls against two: %s', async (_, way) => {
    const checks = withBattleChecks(lesson, createTableModel(lesson));
    const seen: string[] = [];
    const { out, model } = await play(way, { model: checks.model, onOutput: (o, m) => {
      checks.see(o);
      const id = o.stepId ?? '';
      if (o.status === 'do' && o.next.kind === 'wait') {
        for (const seat of [LEARNER, OPPONENT]) {
          const deck = m.cards().filter((c) => c.zone === 'deck' && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex);
          expect(deck.map((c) => c.def.name), id).toEqual(expectedDeck(lesson, o.progress.stepIndex, seat, o.progress.routes));
        }
      }
      if (o.status === 'loading' || seen[seen.length - 1] === id) return;
      seen.push(id);

      // The outermost of three opposing cards stands where the battle buttons are.
      if (battleRow(m, OPPONENT).length > 2) expect(gateHidesBattleButtons({ ...o.gate, battleButtonsWhenAsked: lesson.battleButtonsWhenAsked }), id).toBe(true);

      // The decks' promises: they've nothing to play in either battle.
      for (const c of inHand(m, OPPONENT)) {
        expect(['Evil Character', 'EE', 'Dominant'], `${id}: ${c.name}`).not.toContain(c.type);
        if (c.type === 'GE') expect(c.brigade, `${id}: ${c.name}`).not.toMatch(/Gold/);
      }

      const lines: Record<string, () => void> = {
        't1-to-battle': () => expect(at(m, mine('Eli')).zone).toBe('hand'),
        't1-play': () => { expect(totals(m)).toBe('2/2 v 12/12'); expect(checks.initiative()).toEqual(losing(LEARNER)); },
        't1-band': () => expect(totals(m)).toBe('4/4 v 12/12'),
        't1-third': () => expect(checks.initiative()).toEqual(losing(OPPONENT)),
        't1-win': () => {
          expect(battleRow(m, LEARNER).filter((c) => c.def.type === 'Hero')).toHaveLength(way.third ? 4 : 3);
          if (way.third) expect(totals(m)).toBe('25/22 v 12/12');
          expect(checks.initiative()).toEqual(losing(OPPONENT));
        },
        't2-attack': () => expect(at(m, theirs('Goliath')).zone).toBe('discard'),
        't2-numbers': () => {
          expect(totals(m)).toBe('0/0 v 19/18');
          for (const n of [GIANT, ACHISH]) expect(at(m, mine(n)).zone).not.toBe('discard');
        },
        't2-giant-wins': () => { expect(totals(m)).toBe('6/12 v 4/4'); expect(checks.initiative()).toEqual(losing(OPPONENT)); },
        't2-trap-why': () => { expect(totals(m)).toBe('8/7 v 10/10'); expect(checks.initiative()).toEqual(losing(LEARNER)); },
        't2-achish-deborah': () => { expect(totals(m)).toBe('8/7 v 4/4'); expect(checks.initiative()).toEqual(losing(OPPONENT)); },
        't2-achish-jair': () => { expect(totals(m)).toBe('8/7 v 5/4'); expect(checks.initiative()).toEqual(losing(OPPONENT)); },
        't2-lesson': () => {
          const fell = way.blocker === ACHISH ? way.left!.at(-1)! : DEBORAH;
          for (const n of BAND) expect(at(m, theirs(n)), n).toMatchObject({ zone: n === fell ? 'discard' : 'territory', ownerSeat: OPPONENT });
          expect(m.cards().filter((c) => c.zone === 'land-of-bondage' && c.ownerSeat === LEARNER)).toHaveLength(1);
        },
      };
      lines[id]?.();
    } });

    expect(checks.problems).toEqual([]);
    expect(checks.defeated).toEqual(['Goliath', way.blocker === ACHISH ? way.left!.at(-1) : DEBORAH]);
    expect(out.status).toBe('complete');
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(3);
    expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(2);
    expect(seen.includes('t2-trap-why')).toBe(way.left?.[0] === 'Samson');
    expect(seen.includes('t2-giant-home')).toBe(way.blocker !== ACHISH);
  });

  it.each(['desktop', 'phone'] as Screen[])('lays every battle and territory out in order when the learner lets go of each card by hand (%s)', async (screen) => {
    const untidy: string[] = [];
    for (const way of [{ third: true, blocker: ACHISH, left: ['Samson', 'Jair'] }, { judges: PAIRS[2], third: true }]) {
      await play(way, { byHand: true, screen, onOutput: (o, m) => {
        if (o.next.kind === 'wait') {
          untidy.push(...battleLayoutProblems(m).map((p) => `${o.stepId}: ${p}`));
          // A phone's territory is one card tall, with no second row to be in.
          if (screen === 'desktop') for (const seat of [LEARNER, OPPONENT]) untidy.push(...territoryRowProblems(m, seat).map((p) => `${o.stepId}: ${p}`));
        }
      } });
    }
    expect([...new Set(untidy)]).toEqual([]);
  });

  class Stop extends Error {}
  async function reachedAt(stepId: string, way: Way = {}, until: (m: TableModel) => boolean = () => true) {
    const model = createTableModel(lesson);
    let reached: RunnerOutput | undefined;
    await play(way, { model, onOutput: (o) => {
      if (o.stepId === stepId && o.next.kind === 'wait' && until(model)) { reached = o; throw new Stop(); }
    } }).catch((e) => { if (!(e instanceof Stop)) throw e; });
    if (!reached) throw new Error(`never reached ${stepId}`);
    return { model, out: reached };
  }

  it.each([[JEPHTHAH, '11/8'], ['Gideon', '10/10'], ['Eli', '12/12']])('asks for more when only %s has joined Hannah', async (judge, numbers) => {
    const others = JUDGES.filter((n) => n !== judge);
    const { model, out } = await reachedAt('t1-second', { judges: [judge, others[0]] });
    expect(totals(model)).toBe(`${numbers} v 12/12`);
    expect(initiative(model, LEARNER)).not.toEqual(losing(OPPONENT));
    expect(out.gate.moves.map((m) => m.cardName).sort()).toEqual([...others].sort());
  });

  it('keeps the Judges back for the band when one is tried first', async () => {
    const { model, out } = await reachedAt('t1-attack');
    expect(out.gate.moves.map((m) => m.cardName)).toEqual([HANNAH]);
    const said = runLesson(lesson, noteMiss(out.progress, at(model, mine('Gideon')).id), model.snapshot()).tutor!.text;
    expect(said).toMatch(/He's a Judge/);
  });

  it('finishes after a reload in the middle of the trap', async () => {
    const { model, out } = await reachedAt('t2-trap-why', { blocker: ACHISH, left: ['Samson', 'Jair'] });
    const game = { code: 'ABC234', gameId: '77' };
    const start = resumeProgress(lesson, game, parseSavedPosition(JSON.stringify(toSavedPosition(lesson, game, out.progress, 1000))))!;
    const rest = await playLesson(lesson, model, { start, choose: { 't2-choose': { only: [theirs(DEBORAH), theirs('Samson')] } } });
    expect(rest.out.status).toBe('complete');
    expect(at(model, theirs('Jair')).zone).toBe('discard');
  });
});
