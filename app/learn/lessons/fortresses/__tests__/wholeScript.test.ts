// Plays the Fortresses lesson against the in-memory table model, to the end,
// doing what the learner chooses at each choice and letting the script play
// the opponent. Every route of every choice is played at least once:
//   - turn 1: Joab or Asahel, from the hand or the territory;
//   - turn 2: Prison Keepers, Herod Archelaus, or no block;
//   - turn 3: David's Staff or Five Smooth Stones from the Reserve, and Joab,
//     Asahel or Hushai attacking;
//   - turn 4: no attack after Prison Keepers blocked; otherwise Prison
//     Keepers, Herod Archelaus (if still in hand), or no block;
//   - turn 5: the Staff again, the Stones after the Staff, or the Staff after
//     the Stones; Goliath or Lahmi blocking.
// On every play it checks the design's "Deck constraints" one by one, and
// that what BaboonyTim says is true of the table when he says it.

import { describe, expect, it } from 'vitest';
import { expectedDeck, findCard, nextBubble, noteMiss, runLesson, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { parseSavedPosition, resumeProgress, toSavedPosition } from '../../../runner/lessonResume';
import { reserveSearchMenus, SEARCH_RESERVE, seatCards } from '../../../runner/seatCards';
import { createTableModel, type TableModel } from '../../../runner/tableModel';
import { battleLayoutProblems, losing, territoryRowProblems, withBattleChecks, type BattleChecks } from '../../../runner/__tests__/battleChecks';
import { playLesson, type LearnerChoice, type PlayOptions } from '../../../runner/__tests__/playLesson';
import type { CardRef, Seat } from '../../types';
import { judgeGatedCall, type GateTableView } from '@/app/play/lesson/lessonGate';
import { fortressesLesson as lesson } from '../lesson';

const LEARNER: Seat = lesson.learnerSeat;
const OPPONENT: Seat = LEARNER === 0 ? 1 : 0;

const mine = (name: string): CardRef => ({ seat: LEARNER, name });
const theirs = (name: string): CardRef => ({ seat: OPPONENT, name });
const myBattle = { zone: 'battle', seat: LEARNER } as const;
const myHand = { zone: 'hand', seat: LEARNER } as const;

const namesIn = (model: TableModel, zone: string, seat: Seat) =>
  model.cards().filter((c) => c.zone === zone && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);
const hand = (model: TableModel, seat: Seat) => model.cards().filter((c) => c.zone === 'hand' && c.ownerSeat === seat);
const held = (model: TableModel, seat: Seat, type: string) => hand(model, seat).filter((c) => c.def.type === type).map((c) => c.def.name).sort();
const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;
const faceDown = (model: TableModel, ref: CardRef) => !!at(model, ref).isFlipped;
/** A card's numbers, from the lesson's own card data. */
const numbers = (seat: Seat, name: string) => {
  const c = seatCards(lesson.seats[seat]).find((d) => d.name === name)!;
  return `${Number(c.strength)}/${Number(c.toughness)}`;
};
const plus = (a: string, b: string) => a.split('/').map((n, i) => Number(n) + Number(b.split('/')[i])).join('/');

/** Each side's numbers added up, as the foot of the battle zone shows them: the learner's, then the opponent's. */
function totals(model: TableModel): string {
  const side = (seat: Seat) => {
    const inBattle = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === seat);
    const sum = (key: 'strength' | 'toughness') => inBattle.reduce((n, c) => n + Number(c.def[key] || 0), 0);
    return `${sum('strength')}/${sum('toughness')}`;
  };
  return `${side(LEARNER)} v ${side(OPPONENT)}`;
}

/** The steps the learner saw, in order, each once. */
const shown = (trace: RunnerOutput[]) => trace.map((t) => t.stepId).filter((id, i, all) => id !== all[i - 1]);

const PRISONER = 'Lost Soul "Prisoner" [Isaiah 42:7]';
const CAPTIVE = 'Lost Soul "Captive" [II Timothy 2:26]';
const LOST_BOY = 'Lost Soul "Lost Boy" [Ezekiel 34:12]';
const SHEPHERDS = 'Lost Soul "Shepherds" [I Samuel 25:7]';
const WIDOW = 'Lost Soul "Widow" [I Kings 17:12]';
const SHUT_DOOR = 'Lost Soul "Shut Door" [Luke 13:25]';
const HELP = 'Help for David';
const DEDICATED = 'Dedicated to the Lord';
const STAFF = "David's Staff";
const STONES = 'Five Smooth Stones';
const NO_USE = ['Hands Held Up', "Samson's Strength", "Jacob's Ladder"];
const LEARNER_DECK_LEFT = ['Strength', 'Royal Parade'];
const OPPONENT_DECK_LEFT = ['Joshua', 'Seventy Elders'];

type Hero = 'Joab' | 'Asahel' | 'Hushai';
type Evil = 'Prison Keepers' | 'Herod Archelaus';
type Block = 'keepers' | 'archelaus' | 'none';
type Pick = 'staff' | 'stones';

interface Plan {
  name: string;
  /** Turn 1's attacker, and whether both Heroes stay in the hand first. */
  t1: 'Joab' | 'Asahel';
  t1FromHand?: true;
  t2: Block;
  /** Turn 3's pick from the Reserve, and the attacker. */
  pick3: Pick;
  t3: Hero;
  /** Turn 4's block, on the plays where Moses attacks again (turn 2 lost a soul). */
  t4?: Block;
  /** Turn 5's pick (the Staff is all that's left after turn 3's Stones), and the attacker. */
  pick5: Pick;
  t5: Hero;
  /** The Heroes stay in the hand in turn 5's Preparation. */
  t5FromHand?: true;
  /** A Hero put down as turn 1 ends (Hushai, just drawn). */
  down1?: Hero[];
  /** The Heroes stay in the hand in turn 3's Preparation. */
  t3FromHand?: true;
  /** Evil Characters put down in turn 3's Preparation, as turn 3 ends, and in turn 5's Preparation. */
  prep3?: Evil[];
  down3?: (Hero | Evil)[];
  prep5?: Evil[];
}

const MAIN: Plan = { name: 'the main route', t1: 'Joab', t1FromHand: true, t2: 'keepers', pick3: 'staff', t3: 'Joab', pick5: 'staff', t5: 'Joab' };

const PLANS: Plan[] = [
  { ...MAIN, name: 'the main route: Joab, Prison Keepers, the Staff twice, no attack on turn 4' },
  {
    name: 'Asahel, Herod Archelaus, the Stones, Hushai; Prison Keepers on turn 4; the Staff on Lahmi',
    t1: 'Asahel', t2: 'archelaus', pick3: 'stones', t3: 'Hushai', t4: 'keepers', pick5: 'staff', t5: 'Asahel',
  },
  {
    name: 'no block on turn 2, the Staff, Asahel; Herod Archelaus on turn 4; the Stones on Goliath, Hushai from the hand',
    t1: 'Joab', t2: 'none', pick3: 'staff', t3: 'Asahel', t4: 'archelaus', pick5: 'stones', t5: 'Hushai', t5FromHand: true,
  },
  {
    name: 'no block on turns 2 and 4, the Stones, then the Staff on Lahmi',
    t1: 'Joab', t1FromHand: true, t2: 'none', pick3: 'stones', t3: 'Joab', t4: 'none', pick5: 'staff', t5: 'Joab',
  },
  {
    name: 'Herod Archelaus on turn 2 and no block on turn 4, the Staff, then the Stones on Goliath',
    t1: 'Asahel', t2: 'archelaus', pick3: 'staff', t3: 'Joab', t4: 'none', pick5: 'stones', t5: 'Asahel',
  },
  { ...MAIN, name: 'the main route with the Stones on turn 5', pick5: 'stones' },
  { ...MAIN, name: 'no block on turn 2, then Prison Keepers on turn 4', t2: 'none', t4: 'keepers' },
  // Tim's own play, 12/09: Herod Archelaus and Hushai still in hand as turn 3 ends, and put down there.
  {
    ...MAIN,
    name: 'Herod Archelaus and Hushai put down as turn 3 ends, after the Stones',
    t1FromHand: undefined, pick3: 'stones', t3FromHand: true, down3: ['Herod Archelaus', 'Hushai'],
  },
  {
    name: 'no block on turn 2, then Prison Keepers put down in turn 3: no attack on turn 4',
    t1: 'Joab', t2: 'none', pick3: 'staff', t3: 'Joab', prep3: ['Prison Keepers'], pick5: 'staff', t5: 'Joab',
  },
  {
    name: 'Herod Archelaus put down in turn 3, and blocking from the territory on turn 4',
    t1: 'Asahel', t2: 'none', pick3: 'stones', t3: 'Asahel', prep3: ['Herod Archelaus'], t4: 'archelaus', pick5: 'staff', t5: 'Joab',
  },
  {
    name: 'Hushai put down as turn 1 ends, Prison Keepers as turn 3 ends, Herod Archelaus on turn 5',
    t1: 'Asahel', down1: ['Hushai'], t2: 'none', pick3: 'staff', t3: 'Hushai', down3: ['Prison Keepers'], pick5: 'stones', t5: 'Hushai', prep5: ['Herod Archelaus'],
  },
];

/** Turn 5's blocker: Goliath if the Staff sent him back to their hand, Lahmi if the Stones discarded him. */
const blocker = (p: Plan) => (p.pick3 === 'staff' ? 'Goliath' : 'Lahmi');
/** Joab and Asahel are warriors, who keep a weapon. Hushai is not. */
const warrior = (h: Hero) => h !== 'Hushai';
/** The warrior who took the Stones home on turn 3, if one did. */
const carrier3 = (p: Plan) => (p.pick3 === 'stones' && warrior(p.t3) ? p.t3 : null);
/** He attacks again on turn 5, and the Stones go into battle with him. */
const armed5 = (p: Plan) => carrier3(p) === p.t5;
/** Where Five Smooth Stones ends: on a warrior at home, in the discard pile, or never taken. */
const stonesEnd = (p: Plan) => (carrier3(p) || (p.pick5 === 'stones' && warrior(p.t5)) ? 'territory'
  : p.pick3 === 'stones' || p.pick5 === 'stones' ? 'discard' : 'reserve');
/** Every time `name` is put down by choice, not after a block. */
const putDown = (p: Plan, name: Evil) => [...(p.prep3 ?? []), ...(p.down3 ?? []), ...(p.prep5 ?? [])].includes(name);
/** Moses stays home on turn 4 if they can see Prison Keepers: after turn 2's block, or put down on turn 3. */
const mosesAttacksAgain = (p: Plan) => p.t2 !== 'keepers' && ![...(p.prep3 ?? []), ...(p.down3 ?? [])].includes('Prison Keepers');

/** What the test learner picks at each choice, by step id. */
function chooseFor(p: Plan): Record<string, LearnerChoice> {
  const c: Record<string, LearnerChoice> = {};
  const block = (b: Block): LearnerChoice => (b === 'keepers' ? { card: mine('Prison Keepers'), to: myBattle }
    : b === 'archelaus' ? { card: mine('Herod Archelaus'), to: myBattle }
      : { control: 'battle-lost' });
  const pick = (k: Pick): LearnerChoice => ({ card: mine(k === 'staff' ? STAFF : STONES), to: myHand });
  // Left alone, the test learner puts every character it may in the territory
  // first: every Hero, and nobody else unless the plan says so.
  const heroes = ['Joab', 'Asahel', 'Hushai'].map(mine);
  const prep = (fromHand: true | undefined, evil: Evil[] = []): LearnerChoice =>
    (fromHand ? { control: 'phase-bar' } : { only: [...heroes, ...evil.map(mine)] });
  if (p.t1FromHand) c['t1-to-battle'] = { control: 'phase-bar' };
  c['t1-attack'] = { card: mine(p.t1), to: myBattle };
  c['t1-end-turn'] = { only: (p.down1 ?? []).map(mine) };
  c['t2-blocker'] = block(p.t2);
  c['t3-search'] = pick(p.pick3);
  c['t3-to-battle'] = prep(p.t3FromHand, p.prep3);
  c['t3-attack'] = { card: mine(p.t3), to: myBattle };
  c['t3-end-turn'] = { only: (p.down3 ?? []).map(mine) };
  if (mosesAttacksAgain(p)) c['t4-blocker'] = block(p.t4!);
  c[`t5-search-after-${p.pick3}`] = pick(p.pick5);
  c['t5-to-battle'] = prep(p.t5FromHand, p.prep5);
  c['t5-attack'] = { card: mine(p.t5), to: myBattle };
  return c;
}

const T1 = [
  'welcome', 't1-reserve-pile', 't1-reserve', 't1-upkeep', 't1-preparation', 't1-storehouse-intro', 't1-storehouse', 't1-fortress', 't1-ark-intro', 't1-ark', 't1-ark-up', 't1-ark-active',
  't1-to-battle', 't1-attack', 't1-block', 't1-prevented', 't1-ark-prevents', 't1-numbers', 't1-hands', 't1-enhance', 't1-draw', 't1-drawn', 't1-win', 't1-soul', 't1-end-turn',
];
const blockSteps = (turn: 't2' | 't4', b: Block) => ({
  keepers: ['keepers-held', 'keepers-pass', 'keepers-yours', 'keepers-over'],
  archelaus: ['archelaus-prevented', 'archelaus-off', 'archelaus-discard', 'archelaus-lost', 'archelaus-soul', 'archelaus-keepers'],
  none: ['none-soul', 'none-keepers'],
})[b].map((id) => `${turn}-${id}`);
const T3 = ['t3-start', 't3-upkeep', 't3-storehouse', 't3-search', 't3-upkeep-triggers', 't3-preparation', 't3-fleece', 't3-to-battle', 't3-attack', 't3-block', 't3-why', 't3-initiative', 't3-outpost', 't3-goliath'];
const T5_END = ['t5-win', 't5-soul', 't5-son-of-god', 't5-rescue', 't5-son-discarded', 't5-new-jerusalem', 't5-rescue-last', 't5-new-jerusalem-discarded', 'outro', 'done'];

function stepsFor(p: Plan): string[] {
  return [
    ...T1,
    't2-prepares', 't2-attack', 't2-ark', 't2-blocker', ...blockSteps('t2', p.t2), 't2-outpost', 't2-fortress', 't2-end',
    ...T3,
    ...(p.pick3 === 'staff'
      ? ['t3-staff-play', 't3-staff-reserve', 't3-staff-bounce']
      : ['t3-stones-play', ...(carrier3(p) ? [`t3-stones-carried-${p.t3.toLowerCase()}`] : []), 't3-stones-discard']),
    't3-win', 't3-soul',
    p.pick3 === 'staff' ? 't3-staff-cost' : carrier3(p) ? `t3-stones-kept-${p.t3.toLowerCase()}` : 't3-stones-lost',
    't3-end-turn',
    't4-prepares', 't4-altar', 't4-shown',
    ...(mosesAttacksAgain(p) ? ['t4-attack', 't4-blocker', ...blockSteps('t4', p.t4!)] : ['t4-stays']),
    't4-end',
    't5-start', 't5-upkeep', `t5-search-after-${p.pick3}`, 't5-preparation', 't5-plan', 't5-to-battle', 't5-attack',
    ...(armed5(p) ? ['t5-stones-again'] : []),
    ...(p.pick3 === 'staff' ? ['t5-block-goliath'] : ['t5-block-lahmi', 't5-lahmi']),
    't5-kept-back', 't5-dedicated', 't5-fleece-up', 't5-ark-down', 't5-fleece-soul', 't5-three',
    ...(p.pick5 === 'staff'
      ? ['t5-staff-play', 't5-staff-reserve', 't5-staff-special', `t5-bounce-${blocker(p).toLowerCase()}`]
      : ['t5-stones-play', ...(warrior(p.t5) ? [`t5-stones-carried-${p.t5.toLowerCase()}`] : []), 't5-stones-special', 't5-stones-discard']),
    ...T5_END,
  ];
}

/** The route each branch took, as the lesson ends. A branch never reached took none. */
function routesFor(p: Plan): Record<string, string> {
  return {
    't2-block': p.t2,
    't3-pick': p.pick3,
    ...(p.pick3 === 'stones' ? { 't3-carrier': p.t3.toLowerCase() } : {}),
    't4-moses': mosesAttacksAgain(p) ? 'attacks' : 'stays',
    ...(mosesAttacksAgain(p) ? { 't4-block': p.t4! } : {}),
    't5-pick': p.pick5,
    ...(p.pick3 === 'stones' ? { 't5-armed': armed5(p) ? 'carried' : 'main' } : {}),
    ...(p.pick5 === 'staff' ? { 't5-bounce': blocker(p).toLowerCase() } : { 't5-carrier': warrior(p.t5) ? p.t5.toLowerCase() : 'main' }),
  };
}

/** The opponent's souls: one for each block that let Moses through. */
const theirSouls = (p: Plan) => (p.t2 === 'keepers' ? 0 : 1) + (mosesAttacksAgain(p) && p.t4 !== 'keepers' ? 1 : 0);

/** Characters beaten by the numbers and discarded from a battle, in order. */
function defeatedFor(p: Plan): string[] {
  return [
    'Philistine Raiders',
    ...(p.t2 === 'archelaus' ? ['Herod Archelaus'] : []),
    'Philistine Governors',
    ...(p.t4 === 'archelaus' ? ['Herod Archelaus'] : []),
  ];
}

interface Played {
  out: RunnerOutput;
  trace: RunnerOutput[];
  checks: BattleChecks;
  model: TableModel;
  /** Both hands as each turn ends: [learner, opponent]. */
  hands: Map<string, [number, number]>;
  /** The table's phase as each Dominant was played, and as its soul was rescued. */
  dominantPhases: string[];
}

async function play(plan: Plan, more: Partial<PlayOptions> = {}): Promise<Played> {
  const checks = withBattleChecks(lesson, createTableModel(lesson));
  const { model } = checks;
  const seen = new Set<string>();
  const hands = new Map<string, [number, number]>();
  const dominantPhases: string[] = [];
  const handsNow = (): [number, number] => [hand(model, LEARNER).length, hand(model, OPPONENT).length];
  const theirBondage = () => namesIn(model, 'land-of-bondage', OPPONENT);
  const theirBlockers = () => model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === OPPONENT).map((c) => c.def.name);

  const result = await playLesson(lesson, model, {
    choose: chooseFor(plan),
    ...more,
    onOutput: (o) => {
      checks.see(o);
      // The card preview never shows a card the learner cannot see (in a
      // deck, or in their hand or Reserve) unless the line names it: the one
      // exception is the card their Altar takes, which they have to show.
      const preview = o.tutor?.preview;
      if (preview) {
        const shownCard = at(model, preview);
        expect(shownCard, `${o.stepId}: ${preview.name}`).toBeDefined();
        const hidden = shownCard.zone === 'deck' || (shownCard.ownerSeat === OPPONENT && ['hand', 'reserve'].includes(shownCard.zone));
        const named = (o.tutor?.text ?? '').includes(preview.name.replace(/^Philistine /, ''));
        if (hidden && !named) expect(`${o.stepId}: ${preview.name}`).toBe('t4-shown: Ishbibenob');
      }
      if (o.highlight?.kind === 'battleTotals') {
        expect(model.snapshot().battleState, o.stepId ?? '').toBe('active');
        expect(model.cards().some((c) => c.zone === 'battle'), o.stepId ?? '').toBe(true);
      }
      // Both decks are where the script has them, on the routes taken so far.
      if (o.status === 'do' && o.next.kind === 'wait') {
        for (const seat of [LEARNER, OPPONENT]) {
          expect(namesIn(model, 'deck', seat), `${o.stepId}, seat ${seat}`).toEqual(expectedDeck(lesson, o.progress.stepIndex, seat, o.progress.routes));
        }
      }

      // The design's "Deck constraints" that hold all game, at every answer.
      const where = o.stepId ?? '';
      // They hold no enhancement at all: nothing to play in any battle, and nothing Moses can use.
      expect([...held(model, OPPONENT, 'EE'), ...held(model, OPPONENT, 'GE')], where).toEqual([]);
      expect(held(model, OPPONENT, 'Dominant'), where).toEqual([]);
      // Neither hand holds a band ability.
      for (const c of [...hand(model, LEARNER), ...hand(model, OPPONENT)]) expect(c.def.ability, `${where}: ${c.def.name}`).not.toMatch(/band/i);
      // The learner's good enhancements: Help for David, the Reserve picks, Dedicated to the Lord, and the three with no use.
      for (const name of held(model, LEARNER, 'GE')) expect([HELP, STAFF, STONES, DEDICATED, ...NO_USE], where).toContain(name);
      for (const name of held(model, LEARNER, 'Dominant')) expect(['Son of God', 'New Jerusalem'], where).toContain(name);
      // No Hero of the learner's outside the Reserve is bigger than 6 / 6.
      for (const c of model.cards().filter((c) => c.homeSeat === LEARNER && c.def.type === 'Hero' && c.zone !== 'reserve')) {
        expect(Math.max(Number(c.def.strength), Number(c.def.toughness)), `${where}: ${c.def.name}`).toBeLessThanOrEqual(6);
      }
      // Their Heroes: Moses, and plain White ones under strength 10.
      for (const c of model.cards().filter((c) => c.ownerSeat === OPPONENT && ['hand', 'territory', 'battle'].includes(c.zone) && c.def.type === 'Hero')) {
        expect(c.def, where).toMatchObject({ brigade: 'White', ability: '' });
        expect(Number(c.def.strength), `${where}: ${c.def.name}`).toBeLessThan(c.def.name === 'Moses' ? 12 : 10);
      }
      // The learner draws no Lost Soul after the deal: the two dealt are all they ever have.
      expect(model.cards().filter((c) => c.homeSeat === LEARNER && c.def.type === 'Lost Soul' && c.zone !== 'deck').map((c) => c.def.name).sort(), where).toEqual([CAPTIVE, PRISONER]);

      // A Dominant lands, and its soul is rescued, in the Discard Phase.
      for (const name of ['Son of God', 'New Jerusalem']) {
        if (at(model, mine(name)).zone === 'territory') dominantPhases.push(model.snapshot().phase);
      }

      if (o.stepId === null || seen.has(o.stepId)) return;
      seen.add(o.stepId);
      const id = o.stepId;
      const attacker = id.startsWith('t1') ? plan.t1 : id.startsWith('t3') ? plan.t3 : plan.t5;
      // On turn 5 a warrior who kept the Stones brings their 2 / 0 with him.
      const hero = id.startsWith('t5') && armed5(plan) ? plus(numbers(LEARNER, attacker), numbers(LEARNER, STONES)) : numbers(LEARNER, attacker);

      // What BaboonyTim says has to be true of the table at that moment.
      // Turn 1.
      if (id === 'welcome') {
        expect(handsNow()).toEqual([8, 8]);
        expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([PRISONER, CAPTIVE]);
        // Their Land of Bondage holds a soul at the start of turn 1.
        expect(theirBondage()).toEqual([LOST_BOY]);
        expect(namesIn(model, 'reserve', LEARNER)).toEqual([STAFF, STONES, 'Abishai', 'Shields of Gold']);
        expect(namesIn(model, 'reserve', OPPONENT)).toEqual(['Goliath', 'Ishbibenob', 'Servants of Achish']);
        expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, phase: 'draw' });
      }
      if (id === 't1-fortress') expect(model.snapshot().phase).toBe('preparation');
      if (id === 't1-ark-up') expect(faceDown(model, mine('Ark of the Covenant'))).toBe(true);
      if (id === 't1-ark-active') expect(faceDown(model, mine('Ark of the Covenant'))).toBe(false);
      if (id === 't1-block') {
        // Raiders are the biggest Evil Character they hold on turn 1.
        expect(held(model, OPPONENT, 'Evil Character')).toEqual(['Philistine Governors', 'Philistine Raiders']);
        expect(namesIn(model, 'territory', OPPONENT)).toEqual([]);
      }
      if (id === 't1-prevented') {
        // "That could've been your Storehouse": a good card in a territory (a Hero
        // put down beside it is another), and the Ark is up.
        expect(at(model, mine('Storehouse')).zone).toBe('territory');
        expect(faceDown(model, mine('Ark of the Covenant'))).toBe(false);
      }
      if (id === 't1-numbers') {
        // The Ark's prevent is marked on Raiders.
        expect(at(model, theirs('Philistine Raiders')).note).toBe('Prevented');
        // "Their strength 7 beats Joab's toughness 6 or Asahel's 5. It's your move": losing, or both falling with their card played last.
        expect(totals(model)).toBe(`${hero} v 7/6`);
        expect(['6', '5']).toContain(hero.split('/')[1]);
        const now = checks.initiative(OPPONENT);
        expect(now).toMatchObject({ kind: 'initiative', seat: String(LEARNER) });
      }
      if (id === 't1-hands' || id === 't1-enhance') {
        // "They hold seven cards, and you hold five at most." Hand advantage is theirs when Help for David is played.
        const [myCards, theirCards] = handsNow();
        expect(theirCards).toBe(7);
        expect(myCards).toBe(plan.t1FromHand ? 5 : 4);
        expect(theirCards).toBeGreaterThan(myCards);
      }
      if (id === 't1-drawn') {
        expect(at(model, mine('Hushai')).zone).toBe('hand');
        expect(totals(model)).toBe(`${plus(hero, '3/3')} v 7/6`);
        expect(checks.initiative()).toEqual(losing(OPPONENT));
      }
      if (id === 't1-end-turn') {
        // Raiders' "Prevented" went with them to the discard pile.
        expect(at(model, theirs('Philistine Raiders'))).toMatchObject({ zone: 'discard', note: '' });
        expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([LOST_BOY]);
        expect(namesIn(model, 'discard', LEARNER)).toEqual([HELP]);
        expect(model.snapshot().phase).toBe('discard');
        hands.set('t1', handsNow());
      }

      // Turn 2.
      if (id === 't2-ark') {
        expect(totals(model)).toBe('0/0 v 10/10');
        expect(faceDown(model, mine('Ark of the Covenant'))).toBe(false);
        expect(held(model, LEARNER, 'Evil Character')).toEqual(['Herod Archelaus', 'Prison Keepers']);
        expect(namesIn(model, 'territory', OPPONENT)).toEqual(['Aaron']);
      }
      if (id === 't2-keepers-held' || id === 't4-keepers-held') {
        expect(totals(model)).toBe('6/12 v 10/10');
        expect(checks.initiative(LEARNER)).toEqual({ kind: 'initiative', seat: String(OPPONENT), reason: 'stalemate' });
      }
      if (id === 't2-archelaus-off' || id === 't4-archelaus-off') {
        // The Ark prevents his protection, marked on him, so the numbers count: he's losing.
        expect(at(model, mine('Herod Archelaus')).note).toBe('Prevented');
        expect(totals(model)).toBe('9/10 v 10/10');
        expect(checks.initiative()).toEqual(losing(LEARNER));
      }
      // Discarded, he leaves the note behind.
      if (id === 't2-archelaus-lost' || id === 't4-archelaus-lost') {
        expect(at(model, mine('Herod Archelaus'))).toMatchObject({ zone: 'discard', note: '' });
      }
      if (id === 't2-outpost') expect(model.snapshot().phase).toBe('discard');
      if (id === 't2-end') {
        expect(at(model, theirs('Philistine Outpost')).zone).toBe('territory');
        hands.set('t2', handsNow());
      }

      // Turn 3.
      if (id === 't3-start') {
        expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, phase: 'draw', battleState: '' });
        expect(hand(model, LEARNER).map((c) => c.def.name)).toEqual(expect.arrayContaining(['Wool Fleece', 'Hands Held Up', "Samson's Strength"]));
        // Their Land of Bondage holds a soul at the start of turn 3.
        expect(theirBondage()).toEqual([SHEPHERDS]);
      }
      if (id === 't3-storehouse') expect(model.snapshot().phase).toBe('upkeep');
      if (id === 't3-upkeep-triggers') {
        // Said once Storehouse's search is done, still in Upkeep.
        expect(at(model, mine(plan.pick3 === 'staff' ? STAFF : STONES)).zone).toBe('hand');
        expect(model.snapshot().phase).toBe('upkeep');
      }
      if (id === 't3-to-battle') {
        expect(at(model, mine('Wool Fleece'))).toMatchObject({ zone: 'territory', isFlipped: true });
        expect(faceDown(model, mine('Ark of the Covenant'))).toBe(false);
      }
      if (id === 't3-block') {
        // Governors are the only Evil Character they hold on turn 3.
        expect(held(model, OPPONENT, 'Evil Character')).toEqual(['Philistine Governors']);
      }
      if (id === 't3-why') {
        // Every attacker is winning, so the initiative is theirs.
        expect(totals(model)).toBe(`${hero} v 2/4`);
        expect(checks.initiative()).toEqual(losing(OPPONENT));
      }
      if (id === 't3-goliath') {
        expect(at(model, theirs('Philistine Outpost')).zone).toBe('discard');
        expect(totals(model)).toBe(`${hero} v 14/16`);
        expect(checks.initiative()).toEqual(losing(LEARNER));
        expect(faceDown(model, theirs('Goliath'))).toBe(false);
      }
      if (id === 't3-win') {
        // Only the Governors are left, and every attacker beats them.
        expect(theirBlockers()).toEqual(['Philistine Governors']);
        expect(checks.initiative()).toEqual(losing(OPPONENT));
        expect(at(model, theirs('Goliath')).zone).toBe(plan.pick3 === 'staff' ? 'hand' : 'discard');
      }
      if (id === 't3-staff-cost') expect(at(model, mine(STAFF)).zone).toBe('reserve');
      if (id === 't3-stones-lost') expect(at(model, mine(STONES)).zone).toBe('discard');
      // "He took Five Smooth Stones home with him": tucked behind the warrior, in the territory.
      if (id.startsWith('t3-stones-kept-')) {
        expect(at(model, mine(STONES))).toMatchObject({ zone: 'territory', attachedTo: at(model, mine(plan.t3)).id });
        expect(at(model, mine(plan.t3)).zone).toBe('territory');
      }
      // Tucked in the moment it is played, on either turn.
      if (id === 't3-stones-discard' || id === 't5-stones-special') {
        const by = id.startsWith('t3') ? plan.t3 : plan.t5;
        expect(at(model, mine(STONES))).toMatchObject({ zone: 'battle', attachedTo: warrior(by) ? at(model, mine(by)).id : '' });
      }
      // "Carried into battle ... no evil card in battle to discard."
      if (id === 't5-stones-again') {
        expect(at(model, mine(STONES))).toMatchObject({ zone: 'battle', attachedTo: at(model, mine(plan.t5)).id });
        expect(theirBlockers()).toEqual([]);
      }
      if (id === 't3-end-turn') {
        expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([LOST_BOY, SHEPHERDS]);
        hands.set('t3', handsNow());
      }

      // Turn 4.
      if (id === 't4-prepares') {
        // Lahmi came in their draw, with two souls.
        expect(held(model, OPPONENT, 'Evil Character')).toEqual(plan.pick3 === 'staff' ? ['Goliath', 'Lahmi'] : ['Lahmi']);
        expect(theirBondage()).toEqual([WIDOW, SHUT_DOOR]);
      }
      if (id === 't4-shown') {
        expect(at(model, theirs('Altar of Dagon'))).toMatchObject({ zone: 'territory', isFlipped: false });
        expect(at(model, theirs('Ishbibenob'))).toMatchObject({ zone: 'hand', isFlipped: false });
        expect(namesIn(model, 'territory', OPPONENT).sort()).toEqual(['Aaron', 'Altar of Dagon', 'Bezalel', 'Miriam', 'Moses']);
      }
      if (id === 't4-stays') expect(at(model, mine('Prison Keepers')).zone).toBe('territory');
      if (id === 't4-blocker') {
        expect(totals(model)).toBe('0/0 v 10/10');
        expect(at(model, mine('Prison Keepers')).zone).toBe('hand');
        // Herod Archelaus is on offer only if he didn't block on turn 2.
        expect(o.gate.moves.map((m) => m.cardName).sort()).toEqual(plan.t2 === 'none' ? ['Herod Archelaus', 'Prison Keepers'] : ['Prison Keepers']);
      }
      if (id === 't4-end') hands.set('t4', handsNow());

      // Turn 5.
      if (id === 't5-start') {
        // Exactly two souls in their Land of Bondage, and one more in their deck for the Fleece.
        expect(theirBondage()).toEqual([WIDOW, SHUT_DOOR]);
        expect(namesIn(model, 'deck', OPPONENT).filter((n) => n.startsWith('Lost Soul'))).toEqual([PRISONER]);
        expect(hand(model, LEARNER).map((c) => c.def.name)).toEqual(expect.arrayContaining([DEDICATED, 'New Jerusalem', "Jacob's Ladder"]));
      }
      if (id === `t5-search-after-${plan.pick3}`) {
        // What the learner has seen go to their hand.
        expect(held(model, OPPONENT, 'Evil Character')).toEqual(plan.pick3 === 'staff' ? ['Goliath', 'Ishbibenob', 'Lahmi'] : ['Ishbibenob', 'Lahmi']);
        expect(namesIn(model, 'reserve', LEARNER).sort()).toEqual(plan.pick3 === 'staff' ? ['Abishai', STAFF, STONES, 'Shields of Gold'].sort() : ['Abishai', STAFF, 'Shields of Gold'].sort());
      }
      if (id === 't5-plan') expect(model.snapshot().phase).toBe('preparation');
      if (id === 't5-kept-back') {
        // The Ark is face up when they block, and the blocker is Goliath or Lahmi, never Ishbibenob.
        expect(faceDown(model, mine('Ark of the Covenant'))).toBe(false);
        expect(faceDown(model, mine('Wool Fleece'))).toBe(true);
        expect(theirBlockers()).toEqual([blocker(plan)]);
        expect(at(model, theirs('Ishbibenob')).zone).toBe('hand');
        // The giants were the only Evil Characters they held.
        expect(held(model, OPPONENT, 'Evil Character')).toEqual(['Ishbibenob', 'Lahmi'].filter((n) => n !== blocker(plan)));
        expect(totals(model)).toBe(`${hero} v ${numbers(OPPONENT, blocker(plan))}`);
        expect(checks.initiative()).toEqual(losing(LEARNER));
        // Lahmi's prevented weapon search is marked on him, as Raiders' and Archelaus's are.
        expect(at(model, theirs(blocker(plan))).note).toBe(blocker(plan) === 'Lahmi' ? 'Prevented' : '');
      }
      if (id === 't5-fleece-up') {
        // Dedicated to the Lord is 1 / 1: still losing, so still the learner's move.
        expect(totals(model)).toBe(`${plus(hero, '1/1')} v ${numbers(OPPONENT, blocker(plan))}`);
        expect(checks.initiative()).toEqual(losing(LEARNER));
      }
      if (id === 't5-three') {
        // The Ark went face down after the activate card, and the Fleece's soul is out.
        expect(faceDown(model, mine('Ark of the Covenant'))).toBe(true);
        expect(faceDown(model, mine('Wool Fleece'))).toBe(false);
        expect(theirBondage()).toEqual([WIDOW, SHUT_DOOR, PRISONER]);
        expect(theirBlockers()).toEqual([blocker(plan)]);
      }
      if (id === 't5-staff-play' || id === 't5-stones-play') {
        // The Fleece is face up before the blocker is removed.
        expect(faceDown(model, mine('Wool Fleece'))).toBe(false);
        expect(theirBlockers()).toEqual([blocker(plan)]);
      }
      if (id === 't5-win') {
        expect(theirBlockers()).toEqual([]);
        expect(at(model, theirs(blocker(plan))).zone).toBe(plan.pick5 === 'staff' ? 'hand' : 'discard');
        // Out of play, the blocker leaves any note behind.
        expect(at(model, theirs(blocker(plan))).note).toBe('');
      }
      if (id === 't5-son-of-god') {
        expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(3);
        expect(model.snapshot().phase).toBe('discard');
      }
      if (id === 't5-new-jerusalem') {
        expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
        expect(model.snapshot().phase).toBe('discard');
        expect(at(model, mine('Son of God')).zone).toBe('discard');
      }
    },
  });
  return { ...result, checks, model, hands, dominantPhases };
}

/** Every route each branch took, across the whole play. */
const routesTaken = (trace: RunnerOutput[]) => trace.flatMap((o) => Object.entries(o.progress.routes));

describe('Fortresses lesson: the whole script', () => {
  for (const plan of PLANS) {
    it(`plays to the end: ${plan.name}`, async () => {
      const { out, trace, checks, model, hands, dominantPhases } = await play(plan);

      expect(checks.problems).toEqual([]);
      expect(out.status).toBe('complete');
      expect(out.progress.routes).toEqual(routesFor(plan));
      expect(shown(trace)).toEqual(stepsFor(plan));
      // Nothing needed putting right.
      expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);

      // Five souls: three battles, Son of God, New Jerusalem. Theirs by the blocks that let Moses through.
      expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(5);
      expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(theirSouls(plan));
      expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([LOST_BOY, SHEPHERDS, WIDOW, SHUT_DOOR, PRISONER]);
      expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(2 - theirSouls(plan));
      expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([]);
      // Both Dominants were played, and their souls rescued, in the Discard Phase.
      expect(at(model, mine('Son of God')).zone).toBe('discard');
      expect(at(model, mine('New Jerusalem')).zone).toBe('discard');
      expect(dominantPhases.length).toBeGreaterThan(1);
      expect([...new Set(dominantPhases)]).toEqual(['discard']);

      // Hands at the end of each turn: eight or fewer, both seats.
      expect([...hands.keys()]).toEqual(['t1', 't2', 't3', 't4']);
      for (const [turn, [learnerHand, theirHand]] of hands) {
        expect(learnerHand, turn).toBeLessThanOrEqual(8);
        expect(theirHand, turn).toBeLessThanOrEqual(8);
      }
      // Theirs is the script's own: 7 after each of the first two turns, then by turn 3's pick.
      expect([...hands.values()].map(([, theirHand]) => theirHand)).toEqual(plan.pick3 === 'staff' ? [7, 7, 7, 8] : [7, 7, 6, 7]);

      // Characters beaten by the numbers; the ones an ability took, said so.
      expect(checks.defeated).toEqual(defeatedFor(plan));
      expect(checks.byAbility).toEqual(['Goliath', ...(plan.pick3 === 'staff' ? ['Goliath'] : ['Lahmi'])]);

      // Their territory: the Heroes in a row, and their Altar. The Outpost was discarded.
      expect(namesIn(model, 'territory', OPPONENT).sort()).toEqual(['Aaron', 'Altar of Dagon', 'Bezalel', 'Miriam', 'Moses']);
      // The learner's: Storehouse, both Artifacts (the Fleece up, the Ark down), and whoever is home.
      const territory = namesIn(model, 'territory', LEARNER);
      expect(territory).toEqual(expect.arrayContaining(['Storehouse', 'Ark of the Covenant', 'Wool Fleece', plan.t1, plan.t3, plan.t5]));
      expect(territory.includes('Prison Keepers')).toBe(plan.t2 === 'keepers' || plan.t4 === 'keepers' || putDown(plan, 'Prison Keepers'));
      // Herod Archelaus is home only if he was put down and never lost a block.
      expect(territory.includes('Herod Archelaus')).toBe(putDown(plan, 'Herod Archelaus') && plan.t4 !== 'archelaus');
      expect(faceDown(model, mine('Ark of the Covenant'))).toBe(true);
      expect(faceDown(model, mine('Wool Fleece'))).toBe(false);
      // The Reserve: the Staff ends in it on every route, put back as its cost or left there on turn 5.
      expect(at(model, mine(STAFF)).zone).toBe('reserve');
      // The Stones: home on the warrior who played them, discarded with Hushai, or never taken.
      expect(at(model, mine(STONES)).zone).toBe(stonesEnd(plan));
      expect(at(model, theirs('Servants of Achish')).zone).toBe('reserve');

      // Both decks are left exactly as written: nothing drawn that shouldn't be.
      expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
      expect(namesIn(model, 'deck', OPPONENT)).toEqual(OPPONENT_DECK_LEFT);
    });
  }

  it('takes every route of every branch, across the plays', async () => {
    const seenRoutes = new Map<string, Set<string>>();
    const attackers = new Set<string>();
    for (const plan of PLANS) {
      const { trace } = await playLesson(lesson, createTableModel(lesson), { choose: chooseFor(plan) });
      for (const [branch, route] of routesTaken(trace)) seenRoutes.set(branch, (seenRoutes.get(branch) ?? new Set()).add(route));
      for (const name of [plan.t1, plan.t3, plan.t5]) attackers.add(name);
    }
    expect(Object.fromEntries([...seenRoutes].map(([branch, routes]) => [branch, [...routes].sort()]))).toEqual({
      't2-block': ['archelaus', 'keepers', 'none'],
      't3-pick': ['staff', 'stones'],
      't3-carrier': ['asahel', 'hushai', 'joab'],
      't4-moses': ['attacks', 'stays'],
      't4-block': ['archelaus', 'keepers', 'none'],
      't5-pick': ['staff', 'stones'],
      't5-armed': ['carried', 'main'],
      't5-bounce': ['goliath', 'lahmi'],
      // Hushai is no warrior: nothing is tucked, and turn 5 has no line for it.
      't5-carrier': ['asahel', 'joab', 'main'],
    });
    expect([...attackers].sort()).toEqual(['Asahel', 'Hushai', 'Joab']);
    // Each pick on turn 5 that turn 3 leaves open: the Staff again, the Stones after the Staff, the Staff after the Stones.
    expect([...new Set(PLANS.map((p) => `${p.pick3} then ${p.pick5}`))].sort()).toEqual(['staff then staff', 'staff then stones', 'stones then staff']);
  });

  it('lays every battle and territory out in order when the learner lets go of each card by hand', async () => {
    for (const plan of PLANS) {
      const model = createTableModel(lesson);
      const untidy: string[] = [];
      const { out } = await playLesson(lesson, model, {
        byHand: true,
        choose: chooseFor(plan),
        onOutput: (o) => {
          if (o.next.kind !== 'repair') untidy.push(...battleLayoutProblems(model).map((p) => `${o.stepId}: ${p}`));
          if (o.next.kind === 'wait' || o.next.kind === 'linger') {
            untidy.push(...territoryRowProblems(model, LEARNER, { hero: 0.05, evil: 0.45 }).map((p) => `${o.stepId}: ${p}`));
            untidy.push(...territoryRowProblems(model, OPPONENT, { hero: 0.3, evil: 0.63 }).map((p) => `${o.stepId}: ${p}`));
          }
        },
      });
      expect(out.status, plan.name).toBe('complete');
      expect([...new Set(untidy)], plan.name).toEqual([]);
    }
  });

  it('points at the battle zone when asking for an attacker, with a soul at stake in the preview, on every route', async () => {
    const attacks = ['t1-attack', 't3-attack', 't5-attack'];
    const seen = new Set<string>();
    const wrong: string[] = [];
    for (const plan of PLANS) {
      const model = createTableModel(lesson);
      await playLesson(lesson, model, {
        choose: chooseFor(plan),
        onOutput: (o) => {
          if (!o.stepId || !attacks.includes(o.stepId) || o.status !== 'do') return;
          seen.add(o.stepId);
          const h = o.highlight;
          const preview = o.tutor?.preview;
          const souls = model.cards().filter((c) => c.zone === 'land-of-bondage' && c.ownerSeat === OPPONENT).map((c) => c.def.name);
          if (h?.kind !== 'zone' || h.zone !== 'battle' || !preview || preview.seat !== OPPONENT || !souls.includes(preview.name)) {
            wrong.push(`${plan.name} ${o.stepId}: points at ${JSON.stringify(h)}, shows ${JSON.stringify(preview)}, souls there ${souls.join()}`);
          }
        },
      });
    }
    expect([...seen].sort()).toEqual(attacks);
    expect([...new Set(wrong)]).toEqual([]);
  });

  it("offers Search Reserve on Storehouse's menu once it is down, at every search, on every route", async () => {
    const searches = new Set<string>();
    const wrong: string[] = [];
    for (const plan of PLANS) {
      const model = createTableModel(lesson);
      await playLesson(lesson, model, {
        choose: chooseFor(plan),
        onOutput: (o) => {
          if (!o.stepId) return;
          const storehouse = model.cards().find((c) => c.def.name === 'Storehouse' && c.ownerSeat === LEARNER)!;
          const menus = reserveSearchMenus(lesson, model.snapshot().cards);
          const expected = storehouse.zone === 'territory' ? [{ cardId: storehouse.id, items: [SEARCH_RESERVE] }] : [];
          if (JSON.stringify(menus) !== JSON.stringify(expected)) wrong.push(`${plan.name} ${o.stepId}: ${JSON.stringify(menus)}`);
          if ((o.stepId === 't3-search' || o.stepId.startsWith('t5-search-after-')) && o.status === 'do') {
            searches.add(o.stepId);
            if (!menus.length) wrong.push(`${plan.name} ${o.stepId}: no Search Reserve`);
          }
        },
      });
    }
    expect([...searches].sort()).toEqual(['t3-search', 't5-search-after-staff', 't5-search-after-stones']);
    expect([...new Set(wrong)]).toEqual([]);
  });

  // The learner moves the bar on their own turns; the script moves theirs.
  it('keeps the turn bar on the phase each part of the turn is in', async () => {
    const model = createTableModel(lesson);
    const phaseAt = new Map<string, string>();
    await playLesson(lesson, model, {
      choose: chooseFor(PLANS[2]),
      onOutput: (o) => {
        if (o.stepId && o.next.kind === 'wait' && !phaseAt.has(o.stepId)) phaseAt.set(o.stepId, model.snapshot().phase);
      },
    });
    const expected = {
      welcome: 'draw',
      't1-reserve': 'draw',
      't1-upkeep': 'draw',
      't1-preparation': 'upkeep',
      't1-storehouse': 'preparation',
      't1-ark-up': 'preparation',
      't1-to-battle': 'preparation',
      't1-attack': 'battle',
      't1-enhance': 'battle',
      't1-end-turn': 'discard',
      't2-prepares': 'preparation',
      't2-blocker': 'battle',
      't2-outpost': 'discard',
      't3-start': 'draw',
      't3-upkeep': 'draw',
      't3-search': 'upkeep',
      't3-preparation': 'upkeep',
      't3-fleece': 'preparation',
      't3-to-battle': 'preparation',
      't3-attack': 'battle',
      't3-end-turn': 'discard',
      't4-prepares': 'preparation',
      't4-blocker': 'battle',
      't4-end': 'discard',
      't5-start': 'draw',
      't5-upkeep': 'draw',
      't5-search-after-staff': 'upkeep',
      't5-preparation': 'upkeep',
      't5-to-battle': 'preparation',
      't5-attack': 'battle',
      't5-dedicated': 'battle',
      't5-son-of-god': 'discard',
      't5-new-jerusalem': 'discard',
    };
    expect(Object.fromEntries(Object.keys(expected).map((id) => [id, phaseAt.get(id)]))).toEqual(expected);
  });

  it('still finishes when the learner draws a stray card before every step, on every route', async () => {
    for (const plan of PLANS) {
      const model = createTableModel(lesson);
      const { out } = await playLesson(lesson, model, {
        choose: chooseFor(plan),
        fumble: (o) => {
          expect(namesIn(model, 'deck', LEARNER), `${plan.name}: ${o.stepId}`).toEqual(expectedDeck(lesson, o.progress.stepIndex, LEARNER, o.progress.routes));
          // Help for David's own draw is the step's move: a stray one there is the same card.
          if (o.stepId !== 't1-draw') model.draw(LEARNER, 1);
        },
      });
      expect(out.status, plan.name).toBe('complete');
      expect(namesIn(model, 'deck', LEARNER), plan.name).toEqual(LEARNER_DECK_LEFT);
    }
  });
});

// ---------------------------------------------------------------------------
// Wrong moves, and a reload
// ---------------------------------------------------------------------------

class Stop extends Error {}

/** The `choose` keys for the steps at or after `stepId`: the others were made already. */
function chooseFrom(choose: Record<string, LearnerChoice>, stepId: string): Record<string, LearnerChoice> {
  const order = lesson.steps.map((s) => s.id);
  return Object.fromEntries(Object.entries(choose).filter(([id]) => order.indexOf(id) >= order.indexOf(stepId)));
}

/** Plays to `stepId`, with its gate open, on `plan`'s choices up to there. */
async function reachedAt(stepId: string, plan: Plan = MAIN) {
  const model = createTableModel(lesson);
  let reached: RunnerOutput | null = null;
  await playLesson(lesson, model, {
    choose: chooseFor(plan),
    onOutput: (o) => {
      if (o.stepId === stepId && o.status === 'do' && o.next.kind === 'wait') {
        reached = o;
        throw new Stop();
      }
    },
  }).catch((e) => {
    if (!(e instanceof Stop)) throw e;
  });
  if (!reached) throw new Error(`never reached ${stepId}`);
  const out = reached as RunnerOutput;
  const said = (card?: CardRef | string, reason?: Parameters<typeof noteMiss>[2]) => {
    const ref = typeof card === 'string' ? mine(card) : card;
    const cardId = ref ? at(model, ref).id : undefined;
    return runLesson(lesson, noteMiss(out.progress, cardId, reason), model.snapshot()).tutor!.text;
  };
  return { model, out, said };
}

describe('Fortresses lesson: what BaboonyTim says to a wrong move', () => {
  it('opens one phase at a time, and holds the bar while a set-up step waits', async () => {
    const upkeep = await reachedAt('t1-upkeep');
    expect(upkeep.out.gate.phases).toEqual(['upkeep']);
    expect(upkeep.said(undefined, 'phase-skip')).toBe('One phase at a time this game. Upkeep comes next.');
    const preparation = await reachedAt('t1-preparation');
    expect(preparation.out.gate.phases).toEqual(['preparation']);
    expect(preparation.said(undefined, 'phase-back')).toBe('A turn only moves forward.');
    // Storehouse and the Ark go down before Battle: the step's own line, ahead or back.
    for (const id of ['t1-storehouse', 't1-ark', 't1-ark-up', 't3-search', 't3-fleece', 't5-search-after-staff']) {
      const set = await reachedAt(id);
      expect(set.out.gate.phases, id).toEqual([]);
      const line = set.said(undefined, 'phase-skip');
      expect(line, id).not.toBe(set.out.tutor!.text);
      expect(set.said(undefined, 'phase-back'), id).toBe(line);
    }
    expect((await reachedAt('t3-search')).said(undefined, 'phase-skip')).toMatch(/^Storehouse's search comes first\./);
    const toBattle = await reachedAt('t3-to-battle');
    expect(toBattle.out.gate.phases).toEqual(['battle']);
    const enhance = await reachedAt('t1-enhance');
    expect(enhance.out.gate.phases).toBeUndefined();
    expect(enhance.said(undefined, 'phase-not-now')).toBe('Finish the battle first.');
  });

  it("answers a card taken from the Reserve, a flip the turn doesn't want, and a card played out of order", async () => {
    const look = await reachedAt('t1-reserve');
    expect(look.out.tutor!.showNext).toBe(true);
    expect(look.said(STAFF)).toMatch(/^A card only leaves your Reserve when a card's ability takes it\./);
    // Later on turn 1 the Reserve is closed to moves: a card taken out gets the rule and the step's instruction.
    for (const id of ['t1-to-battle', 't1-attack', 't1-enhance']) {
      const reached = await reachedAt(id);
      const reserveCards = ['Abishai', STAFF, STONES, 'Shields of Gold'];
      expect(reached.out.gate.moves.filter((m) => reserveCards.includes(m.cardName)), id).toEqual([]);
      expect(reached.said('Abishai'), id).toMatch(/^Abishai's in your Reserve, and only a card's ability can take him out\./);
      expect(reached.said(STONES), id).toMatch(/^Only a card's ability can take Five Smooth Stones out of your Reserve\./);
    }
    expect((await reachedAt('t1-attack')).said('Abishai')).toMatch(/Attack with Joab or Asahel\.$/);
    const search = await reachedAt('t3-search');
    expect(search.out.gate.moves.map((m) => m.cardName)).toEqual([STAFF, STONES]);
    expect(search.said('Abishai')).toMatch(/^Abishai's a big Hero/);
    expect(search.said('Shields of Gold')).toMatch(/^Shields of Gold adds numbers/);
    const fleece = await reachedAt('t3-to-battle');
    expect(fleece.said('Wool Fleece')).toBe("Turn the Fleece up and your Ark goes face down, so whoever comes out of their Reserve isn't prevented. Keep the Ark up.");
    expect(fleece.said('Ark of the Covenant')).toBe("Turn your Ark face down and whoever comes out of their Reserve isn't prevented. Keep it up.");
    const governors = await reachedAt('t3-stones-discard', PLANS[1]);
    expect(governors.said(theirs('Philistine Governors'))).toBe("Goliath's the one winning them this battle. Discard him.");
    // Turn 5 after the Stones: only the Staff is left to take.
    const afterStones = await reachedAt('t5-search-after-stones', PLANS[1]);
    expect(afterStones.out.gate.moves.map((m) => m.cardName)).toEqual([STAFF]);
    const dedicated = await reachedAt('t5-dedicated');
    expect(dedicated.said(STAFF)).toBe("Remove him and you're winning, and the winning player can't play an enhancement. Play Dedicated to the Lord first.");
    expect(dedicated.said('Son of God')).toBe('Finish the battle first. New Jerusalem only copies a Dominant played in the same phase.');
    const son = await reachedAt('t5-son-of-god');
    expect(son.said('New Jerusalem')).toBe("New Jerusalem copies a Dominant you've already played. Son of God goes first.");
  });

  it("lets Storehouse's search take one card, even when both are moved together", async () => {
    const search = await reachedAt('t3-search');
    const { model } = search;
    const view: GateTableView = {
      findCard: (id) => {
        const c = model.cards().find((x) => x.id === id);
        return c && { zone: c.zone, ownerSeat: c.ownerSeat };
      },
      seatOfPlayer: () => undefined,
      mySeat: LEARNER,
      battleAttackerSeat: '',
    };
    const both = [at(model, mine(STAFF)).id, at(model, mine(STONES)).id];
    // The Reserve window's "Move 2 cards to... Hand", or a group drag.
    const verdict = judgeGatedCall(search.out.gate, 'moveCardsBatch', [JSON.stringify(both), 'hand'], view);
    expect(verdict).toEqual({ allowed: false, denied: { kind: 'card', cardId: both[1] } });
    if (verdict.allowed) for (const id of both) await model.moveCard(id, 'hand', '', '', LEARNER);
    // Then a pick of one, and the lesson goes on with one of them in hand.
    let searched = false;
    await playLesson(lesson, model, {
      start: search.out.progress,
      choose: chooseFrom(chooseFor(MAIN), 't3-search'),
      onOutput: (o) => {
        if (o.stepId === 't3-upkeep-triggers') {
          searched = true;
          throw new Stop();
        }
      },
    }).catch((e) => {
      if (!(e instanceof Stop)) throw e;
    });
    expect(searched).toBe(true);
    expect(hand(model, LEARNER).map((c) => c.def.name).filter((n) => n === STAFF || n === STONES)).toEqual([STAFF]);
    expect(namesIn(model, 'reserve', LEARNER)).toContain(STONES);
  });

  // Tim, 12/09: "So take something that can remove a character." reads as the
  // instruction, and he opened his Reserve on it. The card is his to take there.
  it("lets Storehouse's search take its card a line early, from the line that points at the Reserve", async () => {
    const model = createTableModel(lesson);
    let reached: RunnerOutput | null = null;
    await playLesson(lesson, model, {
      choose: chooseFor(MAIN),
      onOutput: (o) => {
        if (o.stepId === 't3-storehouse' && o.next.kind === 'wait') {
          reached = o;
          throw new Stop();
        }
      },
    }).catch((e) => {
      if (!(e instanceof Stop)) throw e;
    });
    const first = reached as unknown as RunnerOutput;
    // Storehouse, then their Outpost: nothing to take yet.
    expect(first.gate.moves).toEqual([]);
    const second = runLesson(lesson, nextBubble(lesson, first.progress), model.snapshot());
    expect(second.gate.moves).toEqual([]);
    const third = runLesson(lesson, nextBubble(lesson, second.progress), model.snapshot());
    expect(third).toMatchObject({ stepId: 't3-storehouse', status: 'say', highlight: { kind: 'zone', zone: 'reserve', seat: LEARNER } });
    expect(third.tutor).toMatchObject({ text: "You can't see their Reserve. So take something that can remove a character.", showNext: true });
    expect(third.gate.moves.map((m) => m.cardName)).toEqual([STAFF, STONES]);
    expect(third.gate.moves.every((m) => m.to.length === 1 && m.to[0].zone === 'hand' && m.to[0].seat === LEARNER)).toBe(true);

    await model.moveCard(at(model, mine(STONES)).id, 'hand', '', '', LEARNER);
    const after = runLesson(lesson, third.progress, model.snapshot());
    // Past `t3-search`, on the route of the card taken.
    expect(after).toMatchObject({ stepId: 't3-upkeep-triggers', status: 'say' });
    expect(after.progress.routes['t3-pick']).toBe('stones');
  });

  // The other soul is the one New Jerusalem takes, whichever Son of God took.
  it('lets Son of God take either of their last two souls, and New Jerusalem the other', async () => {
    const rescue = await reachedAt('t5-rescue');
    const prisoner = at(rescue.model, theirs(PRISONER));
    expect(rescue.out.gate.moves.map((m) => m.cardName)).toEqual([SHUT_DOOR, PRISONER]);
    await rescue.model.moveCard(prisoner.id, 'land-of-redemption', '', '', LEARNER);
    const rest = await playLesson(lesson, rescue.model, { start: rescue.out.progress });
    expect(rest.out.status).toBe('complete');
    expect(namesIn(rescue.model, 'land-of-redemption', LEARNER)).toEqual([LOST_BOY, SHEPHERDS, WIDOW, PRISONER, SHUT_DOOR]);
  });
});

describe('Fortresses lesson: a reload', () => {
  // Turn 5's steps depend on turn 3's pick, a branch far behind them: the
  // saved position keeps that route, so the right blocker still comes.
  for (const plan of [MAIN, PLANS[1], PLANS[2]]) {
    it(`finishes after a reload in turn 5's Preparation: ${plan.name}`, async () => {
      const checks = withBattleChecks(lesson, createTableModel(lesson));
      let reached: RunnerOutput | null = null;
      await playLesson(lesson, checks.model, {
        choose: chooseFor(plan),
        onOutput: (o) => {
          checks.see(o);
          if (o.stepId === 't5-to-battle' && o.status === 'do' && o.next.kind === 'wait') {
            reached = o;
            throw new Stop();
          }
        },
      }).catch((e) => {
        if (!(e instanceof Stop)) throw e;
      });
      const before = reached as unknown as RunnerOutput;
      const game = { code: 'ABC234', gameId: '77' };
      const resumed = resumeProgress(lesson, game, parseSavedPosition(JSON.stringify(toSavedPosition(lesson, game, before.progress, 1000))));
      expect(resumed?.routes).toMatchObject({ 't3-pick': plan.pick3, 't5-pick': plan.pick5 });
      const trace: RunnerOutput[] = [];
      const rest = await playLesson(lesson, checks.model, {
        start: resumed!,
        choose: chooseFrom(chooseFor(plan), 't5-to-battle'),
        onOutput: (o) => { checks.see(o); trace.push(o); },
      });
      expect(rest.out.status).toBe('complete');
      expect(rest.out.progress.routes).toEqual(routesFor(plan));
      expect(shown(trace)).toEqual(stepsFor(plan).slice(stepsFor(plan).indexOf('t5-to-battle')));
      expect(checks.problems).toEqual([]);
    });
  }
});
