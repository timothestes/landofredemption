// Plays the Picking your fight lesson against the in-memory table model, to
// the end, on every route of every choice:
//   - turn 1: Strength or Royal Parade first on Boaz;
//   - turns 2 and 4: Pharaoh's Butler blocks, or nobody;
//   - turn 3: Philistine Governors chosen, or Egyptian Guards first (the trap);
//   - turn 5: Caleb borrowed, or Moses where he got through on turn 4.
// On every play it checks the comment on the decks in lesson.ts, and that
// what BaboonyTim says is true of the table when he says it.

import { describe, expect, it } from 'vitest';
import { expectedDeck, findCard, noteMiss, runLesson, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { parseSavedPosition, resumeProgress, toSavedPosition } from '../../../runner/lessonResume';
import { createTableModel, type TableModel } from '../../../runner/tableModel';
import { battleLayoutProblems, losing, territoryRowProblems, withBattleChecks } from '../../../runner/__tests__/battleChecks';
import { battleRow, playLesson, type LearnerChoice } from '../../../runner/__tests__/playLesson';
import { withRulesCheck } from '../../../runner/__tests__/rulesCheck';
import type { CardRef, Seat } from '../../types';
import { pickingYourFightLesson as lesson } from '../lesson';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;
const mine = (name: string): CardRef => ({ seat: LEARNER, name });
const theirs = (name: string): CardRef => ({ seat: OPPONENT, name });
const myBattle = { zone: 'battle', seat: LEARNER } as const;
const theirBattle = { zone: 'battle', seat: OPPONENT } as const;

const namesIn = (model: TableModel, zone: string, seat: Seat) =>
  model.cards().filter((c) => c.zone === zone && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);
const heldOf = (model: TableModel, seat: Seat, type: string) =>
  model.cards().filter((c) => c.zone === 'hand' && c.ownerSeat === seat && c.def.type === type).map((c) => c.def.name).sort();
const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;

/** Each side's numbers added up, by the side a card fights on, whoever owns it. */
function totals(model: TableModel): string {
  const side = (seat: Seat) => {
    const row = battleRow(model, seat);
    const sum = (key: 'strength' | 'toughness') => row.reduce((n, c) => n + Number(c.def[key] || 0), 0);
    return `${sum('strength')}/${sum('toughness')}`;
  };
  return `${side(LEARNER)} v ${side(OPPONENT)}`;
}

interface Plan {
  first: 'gold' | 'purple';
  t2: 'butler' | 'none';
  trap: boolean;
  t4: 'butler' | 'none';
  friend: 'caleb' | 'moses';
  /** The Heroes stay in the hand before each attack. */
  fromHand: boolean;
}

/** Every route: Moses can be borrowed only where nobody blocked him. */
const PLANS: Plan[] = (['gold', 'purple'] as const).flatMap((first) =>
  (['butler', 'none'] as const).flatMap((t2) =>
    [false, true].flatMap((trap) =>
      ([['butler', 'caleb'], ['none', 'caleb'], ['none', 'moses']] as const).map(([t4, friend]) => (
        { first, t2, trap, t4, friend, fromHand: trap }
      )))));
const MAIN: Plan = { first: 'gold', t2: 'butler', trap: false, t4: 'butler', friend: 'caleb', fromHand: false };
const label = (p: Plan) => Object.entries(p).map(([k, v]) => `${k} ${v}`).join(', ');

function chooseFor(p: Plan): Record<string, LearnerChoice> {
  const block = (b: Plan['t2']): LearnerChoice => (b === 'butler' ? { card: mine("Pharaoh's Butler"), to: myBattle } : { control: 'battle-lost' });
  const stay: Record<string, LearnerChoice> = p.fromHand
    ? { 't1-to-battle': { control: 'phase-bar' }, 't3-to-battle': { control: 'phase-bar' }, 't5-to-battle': { control: 'phase-bar' } }
    : {};
  return {
    ...stay,
    't1-enhance': { card: mine(p.first === 'gold' ? 'Strength' : 'Royal Parade'), to: myBattle },
    't2-blocker': block(p.t2),
    // The trap comes back to this step, and the second pick is `pickAgain`'s.
    't3-choose': { card: theirs(p.trap ? 'Egyptian Guards' : 'Philistine Governors'), to: theirBattle },
    't4-blocker': block(p.t4),
    't5-band': { card: theirs(p.friend === 'caleb' ? 'Caleb' : 'Moses'), to: myBattle },
  };
}

class Stop extends Error {}

/** Plays `plan`. After the trap's rewind the learner picks Philistine Governors. */
async function play(plan: Plan, onOutput: (o: RunnerOutput, model: TableModel) => void = () => {}, more: { byHand?: boolean; model?: TableModel } = {}) {
  const model = more.model ?? createTableModel(lesson);
  const choose = chooseFor(plan);
  const { out } = await playLesson(lesson, model, {
    byHand: more.byHand,
    choose,
    onOutput: (o) => {
      if (o.stepId === 't3-guards-why') choose['t3-choose'] = { card: theirs('Philistine Governors'), to: theirBattle };
      onOutput(o, model);
    },
  });
  return { out, model };
}

const theirSouls = (p: Plan) => (p.t2 === 'none' ? 1 : 0) + (p.t4 === 'none' ? 1 : 0);

describe('Picking your fight: the whole script', () => {
  it.each(PLANS.map((p) => [label(p), p] as const))('plays to five souls: %s', async (_, plan) => {
    const checks = withBattleChecks(lesson, createTableModel(lesson));
    const rules = withRulesCheck(checks.model);
    const seen = new Set<string>();
    const { out, model } = await play(plan, (o, m) => {
      checks.see(o);
      rules.see(o);
      const id = o.stepId ?? '';
      if (o.status === 'do' && o.next.kind === 'wait') {
        for (const seat of [LEARNER, OPPONENT]) {
          expect(namesIn(m, 'deck', seat), `${id}, seat ${seat}`).toEqual(expectedDeck(lesson, o.progress.stepIndex, seat, o.progress.routes));
        }
      }
      // A preview never shows a card hidden in a hand or a deck, unless the line names it.
      const preview = o.tutor?.preview;
      if (preview) {
        const c = at(m, preview);
        const hidden = c.zone === 'deck' || (c.zone === 'hand' && c.ownerSeat === OPPONENT);
        if (hidden) expect(o.tutor!.text, id).toContain(preview.name.replace('Philistine ', ''));
      }
      if (id === '' || seen.has(id)) return;
      seen.add(id);

      // The decks' promises: "they've nothing to play", and nobody holds an answer.
      if (!id.startsWith('t1') && id !== 'welcome') {
        expect([...heldOf(m, OPPONENT, 'EE'), ...heldOf(m, OPPONENT, 'GE'), ...heldOf(m, OPPONENT, 'Dominant')], id).toEqual([]);
        for (const name of heldOf(m, LEARNER, 'GE')) expect(name, id).toBe('Hands Held Up');
      }
      for (const c of m.cards().filter((x) => x.zone === 'hand' && x.def.type !== 'Dominant')) {
        expect(c.def.ability, `${id}: ${c.def.name}`).not.toMatch(/interrupt|negate|prevent/i);
      }

      const lines: Record<string, () => void> = {
        't1-attack': () => expect(namesIn(m, 'land-of-bondage', OPPONENT)).toHaveLength(2),
        't1-numbers': () => { expect(totals(m)).toBe('6/6 v 6/8'); expect(checks.initiative()).toEqual(losing(LEARNER)); },
        't1-gold-numbers': () => { expect(totals(m)).toBe('10/10 v 6/8'); expect(checks.initiative()).toEqual(losing(OPPONENT)); },
        't1-purple-numbers': () => { expect(totals(m)).toBe('9/9 v 6/8'); expect(checks.initiative()).toEqual(losing(OPPONENT)); },
        't1-gold-second': () => {
          expect(totals(m)).toBe('10/10 v 10/10');
          expect(checks.initiative(OPPONENT)).toMatchObject({ kind: 'initiative', seat: '0', reason: 'mutual-destruction' });
        },
        't1-purple-second': () => { expect(totals(m)).toBe('9/9 v 10/10'); expect(checks.initiative()).toEqual(losing(LEARNER)); },
        't1-win': () => { expect(totals(m)).toBe('13/13 v 10/10'); expect(heldOf(m, OPPONENT, 'EE')).toEqual([]); },
        't2-attack': () => expect(namesIn(m, 'territory', OPPONENT).sort()).toEqual(['Aaron', 'Egyptian Guards', 'Goliath', 'Philistine Governors']),
        't2-small': () => { expect(totals(m)).toBe('0/0 v 8/8'); expect(heldOf(m, LEARNER, 'Evil Character')).toEqual(["Pharaoh's Butler"]); },
        't2-spears': () => { expect(totals(m)).toBe('1/2 v 8/8'); expect(checks.initiative()).toEqual(losing(LEARNER)); },
        't2-special': () => expect(namesIn(m, 'discard', OPPONENT)).toContain('Bezalel'),
        't2-end': () => expect(at(m, theirs('Caleb')).zone).toBe('territory'),
        't3-win': () => { expect(totals(m)).toBe('8/5 v 2/4'); expect(checks.initiative()).toEqual(losing(OPPONENT)); },
        't4-souls': () => expect(namesIn(m, 'land-of-bondage', OPPONENT)).toHaveLength(3),
        't4-no-straw': () => { expect(totals(m)).toBe('1/2 v 10/10'); expect(checks.initiative()).toEqual(losing(LEARNER)); },
        't4-compare': () => expect(namesIn(m, 'deck', OPPONENT)[0]).toBe('Moses'),
        't5-start': () => {
          expect(heldOf(m, OPPONENT, 'Evil Character')).toEqual([]);
          const heroes = m.cards().filter((c) => c.zone === 'territory' && c.ownerSeat === OPPONENT && c.def.type === 'Hero').map((c) => c.def.name).sort();
          expect(heroes).toEqual(plan.t4 === 'none' ? ['Aaron', 'Caleb', 'Moses'] : ['Aaron', 'Caleb']);
          // "None of your Heroes can beat him alone."
          for (const c of m.cards().filter((x) => x.homeSeat === LEARNER && x.def.type === 'Hero')) expect(Number(c.def.strength), c.def.name).toBeLessThan(12);
        },
        't5-caleb-together': () => expect(totals(m)).toBe('13/12 v 0/0'),
        't5-caleb-tie': () => {
          expect(totals(m)).toBe('13/12 v 12/12');
          expect(checks.initiative(OPPONENT)).toMatchObject({ kind: 'initiative', seat: '0', reason: 'mutual-destruction' });
        },
        't5-caleb-win': () => { expect(totals(m)).toBe('16/15 v 12/12'); expect(checks.initiative()).toEqual(losing(OPPONENT)); },
        't5-moses-together': () => expect(totals(m)).toBe('15/14 v 0/0'),
        't5-moses-win': () => { expect(totals(m)).toBe('15/14 v 12/12'); expect(checks.initiative()).toEqual(losing(OPPONENT)); },
        // Home to its owner, and its owner's still.
        't5-caleb-home': () => expect(at(m, theirs('Caleb'))).toMatchObject({ zone: 'territory', ownerSeat: OPPONENT }),
        't5-moses-home': () => expect(at(m, theirs('Moses'))).toMatchObject({ zone: 'territory', ownerSeat: OPPONENT }),
        't5-son-of-god': () => { expect(m.snapshot().phase).toBe('discard'); expect(namesIn(m, 'land-of-bondage', OPPONENT)).toHaveLength(2); },
      };
      lines[id]?.();
      if (/^t[1-5]-end(-turn)?$/.test(id)) {
        for (const seat of [LEARNER, OPPONENT]) expect(namesIn(m, 'hand', seat).length, `${id}, seat ${seat}`).toBeLessThanOrEqual(8);
      }
    }, { model: checks.model });

    expect(checks.problems).toEqual([]);
    // The AI opponent's rules, from the cards alone, agree with all five battles.
    expect(rules.battles.map((b) => [b.result, ...b.why])).toEqual(Array(5).fill(['legal']));
    expect(out.status).toBe('complete');
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(5);
    expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(theirSouls(plan));
    expect(checks.defeated).toEqual(['Philistine Charioteers', 'Philistine Governors', 'Goliath']);
    expect(seen.has('t3-guards-why')).toBe(plan.trap);
    expect(out.progress.routes).toMatchObject({ 't1-first': plan.first, 't2-block': plan.t2, 't4-block': plan.t4, 't5-friend': plan.friend });
  });

  it('lays every battle and territory out in order when the learner lets go of each card by hand', async () => {
    for (const plan of PLANS) {
      const untidy: string[] = [];
      const { out } = await play(plan, (o, m) => {
        if (o.next.kind !== 'repair') untidy.push(...battleLayoutProblems(m).map((p) => `${o.stepId}: ${p}`));
        if (o.next.kind === 'wait') for (const seat of [LEARNER, OPPONENT]) untidy.push(...territoryRowProblems(m, seat).map((p) => `${o.stepId}: ${p}`));
      }, { byHand: true });
      expect(out.status, label(plan)).toBe('complete');
      expect([...new Set(untidy)], label(plan)).toEqual([]);
    }
  });

  it('points at the battle zone when asking for an attacker, with a soul at stake in the preview', async () => {
    const seen: string[] = [];
    await play(MAIN, (o, m) => {
      if (!/^t[135]-attack$/.test(o.stepId ?? '') || o.status !== 'do' || o.next.kind !== 'wait') return;
      seen.push(o.stepId!);
      expect(o.highlight).toMatchObject({ kind: 'zone', zone: 'battle' });
      expect(namesIn(m, 'land-of-bondage', OPPONENT)).toContain(o.tutor!.preview!.name);
    });
    expect([...new Set(seen)]).toEqual(['t1-attack', 't3-attack', 't5-attack']);
  });
});

/** Plays to `stepId` with its gate open. */
async function reachedAt(stepId: string, plan: Plan = MAIN) {
  let reached: RunnerOutput | null = null;
  const model = createTableModel(lesson);
  await play(plan, (o) => {
    if (o.stepId === stepId && o.status === 'do' && o.next.kind === 'wait') {
      reached = o;
      throw new Stop();
    }
  }, { model }).catch((e) => { if (!(e instanceof Stop)) throw e; });
  if (!reached) throw new Error(`never reached ${stepId}`);
  const out = reached as RunnerOutput;
  const said = (ref: CardRef) => runLesson(lesson, noteMiss(out.progress, at(model, ref).id), model.snapshot()).tutor!.text;
  return { model, out, said, offers: out.gate.moves.map((m) => m.cardName).sort() };
}

describe('Picking your fight: the choices', () => {
  it('lets Ehud choose Governors or Guards, and says why not Goliath', async () => {
    const { offers, said } = await reachedAt('t3-choose');
    expect(offers).toEqual(['Egyptian Guards', 'Philistine Governors']);
    expect(said(theirs('Goliath'))).toBe("Not Goliath! Ehud's strength 8 can't beat his toughness 12.");
  });

  it('offers Caleb to Barak, Moses too once he got through, and never Aaron', async () => {
    const blocked = await reachedAt('t5-band');
    expect(blocked.offers).toEqual(['Caleb']);
    expect(blocked.said(theirs('Aaron'))).toMatch(/^Aaron only makes you 11 \/ 9/);
    expect((await reachedAt('t5-band', { ...MAIN, t4: 'none' })).offers).toEqual(['Caleb', 'Moses']);
  });

  it('steers a learner who still holds Egyptian Spears to No Straw! on turn 4', async () => {
    const { offers, said } = await reachedAt('t4-no-straw', { ...MAIN, t2: 'none' });
    expect(offers).toEqual(['No Straw!']);
    expect(said(mine('Egyptian Spears'))).toMatch(/^Egyptian Spears would send Moses home/);
  });

  it('finishes after a reload with a borrowed Hero in battle', async () => {
    const { model, out } = await reachedAt('t5-caleb-hands');
    const game = { code: 'ABC234', gameId: '77' };
    const start = resumeProgress(lesson, game, parseSavedPosition(JSON.stringify(toSavedPosition(lesson, game, out.progress, 1000))))!;
    const rest = await playLesson(lesson, model, { start });
    expect(rest.out.status).toBe('complete');
  });
});
