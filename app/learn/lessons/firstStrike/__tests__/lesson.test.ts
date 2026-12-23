// The First strike and paralyze drill: its cards, and the whole script played
// against the in-memory table model, straight through and by way of the trap.

import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { expectedDeck, findCard, noteMiss, runLesson, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { parseSavedPosition, resumeProgress, toSavedPosition } from '../../../runner/lessonResume';
import { createTableModel, type TableModel } from '../../../runner/tableModel';
import { battleLayoutProblems, losing, territoryRowProblems, withBattleChecks } from '../../../runner/__tests__/battleChecks';
import { battleRow, playLesson } from '../../../runner/__tests__/playLesson';
import { COURSE } from '../../registry';
import type { CardRef, Seat } from '../../types';
import { firstStrikeLesson as lesson } from '../lesson';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;
const mine = (name: string): CardRef => ({ seat: LEARNER, name });
const theirs = (name: string): CardRef => ({ seat: OPPONENT, name });
const HORSEMEN = "Pharaoh's Horsemen";
const OXGOAD = "Shamgar's Oxgoad";

const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;
const namesIn = (model: TableModel, zone: string, seat: Seat) =>
  model.cards().filter((c) => c.zone === zone && c.ownerSeat === seat).map((c) => c.def.name);

/** Each side's numbers added up, with the weapon tucked behind its warrior. */
function totals(model: TableModel): string {
  const side = (seat: Seat) => {
    const row = battleRow(model, seat);
    const all = [...row, ...model.cards().filter((c) => row.some((r) => r.id === c.attachedTo))];
    const sum = (key: 'strength' | 'toughness') => all.reduce((n, c) => n + Number(c.def[key] || 0), 0);
    return `${sum('strength')}/${sum('toughness')}`;
  };
  return `${side(LEARNER)} v ${side(OPPONENT)}`;
}

/** Plays the drill. `trap`: Pharaoh's Horsemen are paralyzed first, and Goliath after the rewind. */
async function play(
  { trap = false, byHand = false, model = createTableModel(lesson), onOutput = () => {} }:
  { trap?: boolean; byHand?: boolean; model?: TableModel; onOutput?: (o: RunnerOutput, m: TableModel) => void } = {},
) {
  let sprung = false;
  const { out } = await playLesson(lesson, model, {
    byHand,
    onOutput: (o) => {
      // The test learner writes the first note the gate lists: turn the list round once.
      if (trap && !sprung && o.stepId === 't1-paralyze' && o.next.kind === 'wait' && o.gate.notes.length > 0) {
        sprung = true;
        o.gate.notes.reverse();
      }
      onOutput(o, model);
    },
  });
  return { out, model };
}

describe('First strike and paralyze: its cards and place', () => {
  const card = (name: string) => lesson.seats.flatMap((s) => s.deck).find((c) => c.name === name)!;

  it('still have the numbers and words he says', () => {
    const numbers = Object.fromEntries(['Elhanan', 'Goliath', HORSEMEN, 'Gideon', OXGOAD, "Samson's Strength"]
      .map((n) => [n, `${card(n).strength}/${card(n).toughness}`]));
    expect(numbers).toEqual({
      Elhanan: '10/10', Goliath: '12/12', [HORSEMEN]: '7/6', Gideon: '6/6', [OXGOAD]: '6/0', "Samson's Strength": '3/1',
    });
    expect(card('Elhanan').ability).toBe('Paralyze an Evil Character.');
    expect(card(HORSEMEN).ability).toBe('Draw 2 cards.');
    expect(card(OXGOAD).ability).toBe('Hero has first strike.');
    expect(card('Christian Martyr').ability).toBe('Discard a Hero.');
    for (const n of [OXGOAD, "Samson's Strength"]) expect(card(n).brigade, n).toBe(card('Gideon').brigade);
    for (const c of lesson.seats.flatMap((s) => s.deck)) expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
  });

  it('is the ninth lesson, the first advanced one', () => {
    expect(COURSE[8]).toMatchObject({ lesson, title: 'First strike and paralyze', level: 'advanced' });
    expect(COURSE.findIndex((e) => e.level === 'advanced')).toBe(8);
  });

  it('has unique step ids, and two or three lines for a wrong move', () => {
    expect(new Set(lesson.steps.map((s) => s.id)).size).toBe(lesson.steps.length);
    for (const s of lesson.steps) if (s.kind === 'do') expect([2, 3], s.id).toContain(s.notThatOne.length);
  });
});

describe('First strike and paralyze: the whole script', () => {
  it.each([['straight through', false], ['by way of the trap', true]] as const)('plays to four souls against two, %s', async (_, trap) => {
    const checks = withBattleChecks(lesson, createTableModel(lesson));
    const seen: string[] = [];
    const { out, model } = await play({ trap, model: checks.model, onOutput: (o, m) => {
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

      // The decks' promises: every blocker is on the table, and they've nothing to play.
      for (const c of m.cards().filter((x) => x.zone === 'hand' && x.ownerSeat === OPPONENT)) {
        expect(['Hero', 'Evil Character', 'EE'], `${id}: ${c.def.name}`).not.toContain(c.def.type);
      }
      const theirDominants = m.cards().filter((x) => x.zone === 'hand' && x.ownerSeat === OPPONENT && x.def.type === 'Dominant').map((c) => c.def.name);
      if (id !== 't2-martyr') expect(theirDominants, id).toEqual([]);
      if (id.startsWith('t1')) expect(m.cards().filter((x) => x.zone === 'hand' && x.ownerSeat === LEARNER).map((c) => c.def.type)).not.toContain('Hero');

      const lines: Record<string, () => void> = {
        't1-trap-block': () => expect(at(m, theirs(HORSEMEN)).note).toBe('Paralyzed'),
        't1-trap-why': () => { expect(totals(m)).toBe('10/10 v 12/12'); expect(checks.initiative()).toEqual(losing(LEARNER)); },
        't1-nobody': () => {
          expect(at(m, theirs('Goliath'))).toMatchObject({ zone: 'territory', note: 'Paralyzed' });
          expect(at(m, theirs(HORSEMEN))).toMatchObject({ zone: 'territory', note: '' });
        },
        't2-still': () => {
          expect(at(m, mine('Elhanan')).zone).toBe('discard');
          expect(at(m, theirs('Goliath')).note).toBe('Paralyzed');
        },
        't3-start': () => expect(namesIn(m, 'hand', LEARNER)).toEqual(expect.arrayContaining(['Gideon', OXGOAD, "Samson's Strength"])),
        't3-numbers': () => {
          expect(totals(m)).toBe('6/6 v 7/6');
          expect(checks.initiative(OPPONENT)).toMatchObject({ seat: '0', reason: 'mutual-destruction' });
        },
        't3-first-strike': () => {
          expect(totals(m)).toBe('12/6 v 7/6');
          // The numbers alone still say both fall, which is why the banner is the script's.
          expect(checks.initiative(LEARNER)).toMatchObject({ reason: 'mutual-destruction' });
          expect(o.banner).toBe('Initiative: Opponent (losing)');
        },
        't3-keep': () => {
          expect(at(m, mine('Gideon')).zone).toBe('territory');
          expect(at(m, mine(OXGOAD))).toMatchObject({ zone: 'territory', attachedTo: at(m, mine('Gideon')).id });
          expect(at(m, theirs(HORSEMEN)).zone).toBe('discard');
        },
      };
      lines[id]?.();
    } });

    expect(checks.problems).toEqual([]);
    expect(checks.defeated).toEqual([HORSEMEN]);
    expect(out.status).toBe('complete');
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(2);
    expect(seen.filter((id) => id === 't1-paralyze')).toHaveLength(trap ? 2 : 1);
    expect(seen.includes('t1-trap-why')).toBe(trap);
  });

  it('lays every battle and territory out in order when the learner lets go of each card by hand', async () => {
    const untidy: string[] = [];
    await play({ trap: true, byHand: true, onOutput: (o, m) => {
      if (o.next.kind !== 'repair') untidy.push(...battleLayoutProblems(m).map((p) => `${o.stepId}: ${p}`));
      if (o.next.kind === 'wait') for (const seat of [LEARNER, OPPONENT]) untidy.push(...territoryRowProblems(m, seat).map((p) => `${o.stepId}: ${p}`));
    } });
    expect([...new Set(untidy)]).toEqual([]);
  });

  class Stop extends Error {}
  async function reachedAt(stepId: string, trap = false) {
    const model = createTableModel(lesson);
    let reached: RunnerOutput | undefined;
    await play({ trap, model, onOutput: (o) => {
      if (o.stepId === stepId && o.next.kind === 'wait') { reached = o; throw new Stop(); }
    } }).catch((e) => { if (!(e instanceof Stop)) throw e; });
    if (!reached) throw new Error(`never reached ${stepId}`);
    return { model, out: reached };
  }

  it("offers only the Oxgoad on turn 3, and says why not Samson's Strength", async () => {
    const { model, out } = await reachedAt('t3-enhance');
    expect(out.gate.moves.map((m) => m.cardName)).toEqual([OXGOAD]);
    const said = runLesson(lesson, noteMiss(out.progress, at(model, mine("Samson's Strength")).id), model.snapshot()).tutor!.text;
    expect(said).toMatch(/9 \/ 7.*Both would still fall/);
  });

  it('finishes after a reload in the middle of the trap', async () => {
    const { model, out } = await reachedAt('t1-trap-why', true);
    const game = { code: 'ABC234', gameId: '77' };
    const start = resumeProgress(lesson, game, parseSavedPosition(JSON.stringify(toSavedPosition(lesson, game, out.progress, 1000))))!;
    const rest = await playLesson(lesson, model, { start });
    expect(rest.out.status).toBe('complete');
    expect(at(model, theirs('Goliath')).note).toBe('Paralyzed');
  });
});
