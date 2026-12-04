// Plays the Protect lesson against the in-memory table model, to the end,
// doing what the learner chooses at each choice and letting the script play
// the opponent. Every route of every choice is played at least once:
//   - turn 1: Joab or Sibbechai, from the hand or the territory; Loyalty of
//     Jonathan, or Royal Parade caught and taken back first;
//   - turn 2: the big blocker, the small one, or no block;
//   - turn 3: Bravery of David first, or Royal Parade first (the trap: Make
//     Bricks takes the Hero, and the table goes back), with either Hero;
//   - turn 4: Herod Archelaus, Herod Agrippa, either gray blocker, or none;
//   - turn 5: Joab or Sibbechai with Five Smooth Stones, or Gideon (from the
//     hand or the territory) with Strength, then Sling in the negate war.
// This is the test that catches a deck order that does not match the steps,
// and a line of BaboonyTim's that the table does not bear out.

import { describe, expect, it } from 'vitest';
import { judgeGatedCall, type GateTableView } from '@/app/play/lesson/lessonGate';
import { expectedDeck, findCard, noteMiss, runLesson, soulsRedeemed, type LessonProgress, type MissReason, type RunnerOutput } from '../../../runner/lessonRunner';
import { parseSavedPosition, resumeProgress, toSavedPosition } from '../../../runner/lessonResume';
import { createTableModel, type TableModel } from '../../../runner/tableModel';
import { battleLayoutProblems, initiative, losing, territoryRowProblems, withBattleChecks, type BattleChecks } from '../../../runner/__tests__/battleChecks';
import { learnerChooses, playLesson, type LearnerChoice, type PlayOptions } from '../../../runner/__tests__/playLesson';
import type { CardRef, Seat } from '../../types';
import { protectLesson as lesson } from '../lesson';

const LEARNER: Seat = lesson.learnerSeat;
const OPPONENT: Seat = LEARNER === 0 ? 1 : 0;

const mine = (name: string): CardRef => ({ seat: LEARNER, name });
const theirs = (name: string): CardRef => ({ seat: OPPONENT, name });
const myBattle = { zone: 'battle', seat: LEARNER } as const;

const namesIn = (model: TableModel, zone: string, seat: Seat) =>
  model.cards().filter((c) => c.zone === zone && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);
const hand = (model: TableModel, seat: Seat) => model.cards().filter((c) => c.zone === 'hand' && c.ownerSeat === seat);
const held = (model: TableModel, seat: Seat, type: string) => hand(model, seat).filter((c) => c.def.type === type).map((c) => c.def.name).sort();
const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;
/** A card's numbers, from the lesson's own card data. */
const numbers = (seat: Seat, name: string) => {
  const c = lesson.seats[seat].deck.find((d) => d.name === name)!;
  return { strength: Number(c.strength), toughness: Number(c.toughness) };
};

/** A learner's card's brigades, from the lesson's own card data: Sling is "Good Gold/Purple". */
const brigadesOf = (name: string) => lesson.seats[LEARNER].deck.find((d) => d.name === name)!.brigade.split('/');

/** Each side's numbers added up, as the foot of the battle zone shows them: the learner's, then the opponent's. */
function totals(model: TableModel): string {
  const side = (seat: Seat) => {
    const inBattle = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === seat);
    const sum = (key: 'strength' | 'toughness') => inBattle.reduce((n, c) => n + Number(c.def[key] || 0), 0);
    return `${sum('strength')}/${sum('toughness')}`;
  };
  return `${side(LEARNER)} v ${side(OPPONENT)}`;
}

/** Each side's numbers in battle, and theirs as they would be with Make Bricks played too. */
function withMakeBricks(model: TableModel) {
  const side = (seat: Seat) => {
    const inBattle = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === seat);
    return {
      strength: inBattle.reduce((n, c) => n + Number(c.def.strength || 0), 0),
      toughness: inBattle.reduce((n, c) => n + Number(c.def.toughness || 0), 0),
    };
  };
  const bricks = numbers(OPPONENT, 'Make Bricks');
  const theirs = side(OPPONENT);
  return { mine: side(LEARNER), theirs: { strength: theirs.strength + bricks.strength, toughness: theirs.toughness + bricks.toughness } };
}

/** The steps the learner saw, in order, each once. */
const shown = (trace: RunnerOutput[]) => trace.map((t) => t.stepId).filter((id, i, all) => id !== all[i - 1]);
/** The lines the learner heard, in order, each once. */
const heard = (trace: RunnerOutput[]) => trace.map((t) => t.tutor?.text).filter((t, i, all) => t !== undefined && t !== all[i - 1]);

const PHARAOH = 'Pharaoh, Hard Hearted';
const PROTECTED = { loneHeroProtected: [PHARAOH, 'Herod Archelaus'] };
const PRISONER = 'Lost Soul "Prisoner" [Isaiah 42:7]';
const CAPTIVE = 'Lost Soul "Captive" [II Timothy 2:26]';
const LOST_BOY = 'Lost Soul "Lost Boy" [Ezekiel 34:12]';
const SHEPHERDS = 'Lost Soul "Shepherds" [I Samuel 25:7]';
const WIDOW = 'Lost Soul "Widow" [I Kings 17:12]';
const SHUT_DOOR = 'Lost Soul "Shut Door" [Luke 13:25]';
const SWORD = "Ishbibenob's Sword";
const ARK = 'The Ark Is Taken';
/** The hidden cards a line may show in the preview when it names them, and where they lie hidden. */
const SHOWN_HIDDEN: Record<string, string> = { 'Christian Martyr': 'deck', 'Make Bricks': 'hand', [SWORD]: 'hand' };
const LEARNER_DECK_LEFT = ['Hushai', 'Eleazar', 'Benaiah'];
const OPPONENT_DECK_LEFT = ['Christian Martyr', 'Joshua', 'Zipporah'];

type Hero = 'Joab' | 'Sibbechai';
type Block2 = 'big' | 'small' | 'none';
type Block4 = 'archelaus' | 'agrippa' | 'big' | 'small' | 'none';

interface Plan {
  name: string;
  /** Turn 1's attacker, and whether both Heroes went in the territory first. */
  t1: Hero;
  t1FromHand?: true;
  /** Royal Parade first at turn 1's enhancement choice: the catch. */
  catch?: true;
  t2: Block2;
  t3: Hero;
  /** Royal Parade first at turn 3's enhancement choice: the trap. */
  trap?: true;
  t4: Block4;
  /** Turn 5's attacker, and whether Gideon goes in the territory in Preparation. Gideon plays Strength; Joab or Sibbechai, Five Smooth Stones. */
  t5: Hero | 'Gideon';
  gideonDown?: true;
}

const MAIN: Plan = { name: 'the main route', t1: 'Joab', t1FromHand: true, t2: 'big', t3: 'Joab', t4: 'archelaus', t5: 'Gideon' };

const PLANS: Plan[] = [
  { ...MAIN, name: 'the main route: Joab, Loyalty, the big blocker, Bravery first, Archelaus, Gideon with Strength' },
  {
    name: 'the catch and the trap: Sibbechai, Royal Parade first twice, the small blocker, then Prison Keepers on turn 4, and Joab with Five Smooth Stones',
    t1: 'Sibbechai', catch: true, t2: 'small', t3: 'Sibbechai', trap: true, t4: 'big', t5: 'Joab',
  },
  {
    name: 'no block on turn 2, the small blocker on turn 4, and Gideon from the territory with Strength',
    t1: 'Joab', t2: 'none', t3: 'Joab', t4: 'small', t5: 'Gideon', gideonDown: true,
  },
  { ...MAIN, name: 'the trap with Joab, then the main route', trap: true },
  { ...MAIN, name: 'Herod Agrippa on turn 4, and Joab with Five Smooth Stones', t4: 'agrippa', t5: 'Joab' },
  { ...MAIN, name: 'Prison Keepers from the territory on turn 4', t4: 'big' },
  { ...MAIN, name: 'Roman Spearman on turn 4, and Sibbechai with Five Smooth Stones, Gideon kept in the territory', t4: 'small', t5: 'Sibbechai', gideonDown: true },
  { ...MAIN, name: 'no block on turn 4, and Sibbechai with Five Smooth Stones', t4: 'none', t5: 'Sibbechai' },
];

/** What the test learner picks at each choice, by step id. */
function chooseFor(p: Plan): Record<string, LearnerChoice> {
  const c: Record<string, LearnerChoice> = {};
  // Left alone, the test learner puts both Heroes in the territory first.
  if (p.t1FromHand) c['t1-to-battle'] = { control: 'phase-bar' };
  c['t1-attack'] = { card: mine(p.t1), to: myBattle };
  c['t2-blocker'] = p.t2 === 'big' ? { card: mine('Prison Keepers'), to: myBattle }
    : p.t2 === 'small' ? { card: mine('Roman Spearman'), to: myBattle }
      : { control: 'battle-lost' };
  c['t3-attack'] = { card: mine(p.t3), to: myBattle };
  c['t4-blocker'] = p.t4 === 'archelaus' ? { card: mine('Herod Archelaus'), to: myBattle }
    : p.t4 === 'agrippa' ? { card: mine('Herod Agrippa'), to: myBattle }
      : p.t4 === 'big' ? { card: mine('Prison Keepers'), to: myBattle }
        : p.t4 === 'small' ? { card: mine('Roman Spearman'), to: myBattle }
          : { control: 'battle-lost' };
  // Left alone, the test learner puts Gideon in the territory first.
  if (!p.gideonDown) c['t5-to-battle'] = { control: 'phase-bar' };
  c['t5-attack'] = { card: mine(p.t5), to: myBattle };
  return c;
}

/** Royal Parade put into battle the first time an enhancement choice is reached: turn 1's catch, turn 3's trap. */
function royalParadeFirst(model: TableModel, p: Plan): PlayOptions['fumble'] {
  const at = [...(p.catch ? ['t1-enhance'] : []), ...(p.trap ? ['t3-enhance'] : [])];
  if (at.length === 0) return undefined;
  return async (o) => {
    if (o.stepId && at.includes(o.stepId)) await learnerChooses(model, o.gate, { card: mine('Royal Parade'), to: myBattle }, o.stepId);
  };
}

const T1 = ['welcome', 't1-upkeep', 't1-preparation', 't1-territory', 't1-to-battle', 't1-attack', 't1-block', 't1-pharaoh'];
const GIANTS_LINE = "Sibbechai's protected from giants, but Pharaoh isn't a giant.";
const CATCH = ['t1-catch-line', 't1-catch-back', 't1-enhance'];
const T1_END = ['t1-band', 't1-band-numbers', 't1-win', 't1-soul', 't1-end-turn'];
const T2 = ['t2-prepares', 't2-attack', 't2-blocker'];
const T2_ROUTES: Record<Block2, string[]> = {
  big: ['t2-big-pass', 't2-big-yours', 't2-big-over'],
  small: ['t2-small-discard', 't2-small-lost', 't2-small-soul', 't2-small-held'],
  none: ['t2-none-soul', 't2-none-held'],
};
const T3 = ['t3-start', 't3-upkeep', 't3-preparation', 't3-to-battle', 't3-attack', 't3-block', 't3-numbers', 't3-enhance'];
const trapSteps = (key: string) => [`t3-bricks-${key}`, `t3-special-${key}`, `t3-underdeck-${key}`, `t3-harm-${key}`, `t3-take-back-${key}`, 't3-enhance'];
const T3_END = ['t3-protected', 't3-pass', 't3-parade', 't3-win', 't3-soul'];
/** Turn 3 when the learner passes with Your init after Bravery: both fall, by mutual destruction. */
const mutualSteps = (key: string) => [`t3-mutual-${key}`, `t3-mutual-discard-${key}`, `t3-mutual-win-${key}`];
// Make Bricks is named after the battle only to a learner who saw it in the trap.
const t3End = (p: Plan) => [...T3_END, ...(p.trap ? ['t3-reveal'] : []), 't3-end-turn'];
const T4 = ['t4-prepares', 't4-weapon', 't4-attack', 't4-blocker'];
const T4_ROUTES: Record<Block4, string[]> = {
  archelaus: ['t4-archelaus-held', 't4-archelaus-pass', 't4-archelaus-yours', 't4-archelaus-over'],
  agrippa: ['t4-agrippa-off', 't4-agrippa-hands', 't4-agrippa-discard', 't4-agrippa-lost', 't4-agrippa-soul', 't4-agrippa-held'],
  big: ['t4-big-hands', 't4-big-discard', 't4-big-lost', 't4-big-soul', 't4-big-held'],
  small: ['t4-small-discard', 't4-small-lost', 't4-small-soul', 't4-small-held'],
  none: ['t4-none-soul', 't4-none-held'],
};
const T5 = ['t5-start', 't5-upkeep', 't5-preparation', 't5-to-battle', 't5-attack', 't5-block', 't5-numbers', 't5-harm'];
// The negate war, each way: the enhancement, their card, Sling, and the way finishing.
const STONES = ['t5-goal-purple', 't5-stones-war', 't5-stones-negated', 't5-stones-negate', 't5-stones-back', 't5-stones-again', 't5-stones-discard', 't5-sword', 't5-how-stones'];
const STRENGTH = ['t5-goal-gideon', 't5-strength-war', 't5-strength-discarded', 't5-strength-negate', 't5-strength-back', 't5-strength-pass', 't5-how-strength'];
const T5_END = ['t5-win', 't5-soul', 't5-son-of-god', 't5-rescue', 't5-son-discarded', 'outro', 'done'];

const usesStones = (p: Plan) => p.t5 !== 'Gideon';

function stepsFor(p: Plan): string[] {
  return [
    ...T1, ...(p.t1 === 'Sibbechai' ? ['t1-sibbechai'] : []), 't1-enhance', ...(p.catch ? CATCH : []), ...T1_END,
    ...T2, ...T2_ROUTES[p.t2], 't2-end',
    ...T3, ...(p.trap ? trapSteps(p.t3.toLowerCase()) : []), ...t3End(p),
    ...T4, ...T4_ROUTES[p.t4], 't4-end',
    ...T5, ...(usesStones(p) ? STONES : STRENGTH), ...T5_END,
  ];
}

/** The route each branch took, as the lesson ends. The trap's route is forgotten once its rewind lands. */
function routesFor(p: Plan): Record<string, string> {
  return {
    't1-prep': 'before-battle',
    't1-giants': p.t1 === 'Sibbechai' ? 'sibbechai' : 'main',
    't1-catch': 'main',
    't2-block': p.t2,
    't3-order': 'main',
    't3-finish': 'parade',
    't3-seen': p.trap ? 'saw-bricks' : 'main',
    't4-block': p.t4,
    't5-hero': usesStones(p) ? 'purple' : 'gideon',
  };
}

/** The opponent's souls: one for each block that let a Hero through. */
const theirSouls = (p: Plan) => (p.t2 === 'big' ? 0 : 1) + (p.t4 === 'archelaus' ? 0 : 1);

/** Both hands at the end of turns 1 to 4, and as the game ends: [learner, opponent]. */
function handsFor(p: Plan): Record<string, [number, number]> {
  const t1 = 5;
  const t2 = p.t2 === 'none' ? 5 : 4;
  // Bravery of David and Royal Parade are played on turn 3, on every route.
  const t3 = t2 + 3 - 2;
  // A blocker from the hand; Prison Keepers block from the territory after holding Caleb.
  const blockedFromHand = p.t4 === 'none' || (p.t4 === 'big' && p.t2 === 'big') ? 0 : 1;
  const t4 = t3 - blockedFromHand;
  // Turn 5 draws three. Gideon leaves the hand if he attacks or goes down;
  // one enhancement is played, Sling in the negate war, then Son of God.
  const gideonOut = p.t5 === 'Gideon' || p.gideonDown ? 1 : 0;
  const end = t4 + 3 - gideonOut - 1 - 1 - 1;
  // Hands Held Up is played on turn 4 against Agrippa and the big blocker.
  const theirs4 = p.t4 === 'agrippa' || p.t4 === 'big' ? 5 : 6;
  return { t1: [t1, 7], t2: [t2, 7], t3: [t3, 6], t4: [t4, theirs4], end: [end, theirs4 - 1] };
}

/** Characters beaten by the numbers and discarded from a battle, in order. */
function defeatedFor(p: Plan): string[] {
  const t4: Record<Block4, string[]> = { archelaus: [], agrippa: ['Herod Agrippa'], big: ['Prison Keepers'], small: ['Roman Spearman'], none: [] };
  return [
    PHARAOH,
    ...(p.t2 === 'small' ? ['Roman Spearman'] : []),
    'Egyptian Charioteers',
    ...t4[p.t4],
    ...(usesStones(p) ? [] : ['Philistine Charioteers']),
  ];
}

interface Played {
  out: RunnerOutput;
  trace: RunnerOutput[];
  checks: BattleChecks;
  model: TableModel;
  hands: Map<string, [number, number]>;
  afterCatch: { royalParade: string; battle: string; inBattle: string[] } | null;
  afterTrap: { hero: string; royalParade: string; makeBricks: string; battle: string; inBattle: string[]; deck: string[] } | null;
  /** Each time a line named a hidden card and the preview showed it: "step: card". */
  shownHidden: string[];
}

async function play(plan: Plan, more: Partial<PlayOptions> = {}): Promise<Played> {
  const checks = withBattleChecks(lesson, createTableModel(lesson), PROTECTED);
  const { model } = checks;
  const seen = new Set<string>();
  const shownHidden: string[] = [];
  const hands = new Map<string, [number, number]>();
  const handsNow = (): [number, number] => [hand(model, LEARNER).length, hand(model, OPPONENT).length];
  let caught = false;
  let trapped = false;
  let afterCatch: Played['afterCatch'] = null;
  let afterTrap: Played['afterTrap'] = null;
  const hero3 = mine(plan.t3);
  const attacker5 = numbers(LEARNER, plan.t5);

  const result = await playLesson(lesson, model, {
    choose: chooseFor(plan),
    fumble: royalParadeFirst(model, plan),
    ...more,
    onOutput: (o) => {
      checks.see(o);
      // The card preview never shows a card the learner cannot see, except
      // where the line itself names it, so the preview gives nothing more
      // away: Christian Martyr, never drawn (turn 3), Make Bricks in their
      // hand (the reveal on turn 3, and turn 5's brigade line), and the Sword
      // in their hand for the moment before it is equipped (turn 4).
      const preview = o.tutor?.preview;
      if (preview) {
        const shownCard = at(model, preview);
        expect(shownCard, `${o.stepId}: ${preview.name}`).toBeDefined();
        const named = SHOWN_HIDDEN[preview.name] === shownCard.zone && (o.tutor?.text ?? '').includes(preview.name);
        if (!named) {
          expect(shownCard.zone, `${o.stepId}: ${preview.name}`).not.toBe('deck');
          if (shownCard.ownerSeat === OPPONENT) expect(shownCard.zone, `${o.stepId}: ${preview.name}`).not.toBe('hand');
        }
        if (named) shownHidden.push(`${o.stepId}: ${preview.name}`);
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
      // Neither seat holds a Dominant but the learner's Son of God, until it is played.
      expect(held(model, OPPONENT, 'Dominant'), o.stepId ?? '').toEqual([]);
      for (const name of held(model, LEARNER, 'Dominant')) expect(name, o.stepId ?? '').toBe('Son of God');

      if (o.stepId === 't1-catch-back') caught = true;
      if (caught && !afterCatch && o.stepId === 't1-enhance' && o.status === 'do' && o.next.kind === 'wait') {
        afterCatch = {
          royalParade: at(model, mine('Royal Parade')).zone,
          battle: model.snapshot().battleState,
          inBattle: model.cards().filter((c) => c.zone === 'battle').map((c) => c.def.name).sort(),
        };
      }
      if (o.stepId?.startsWith('t3-take-back-')) trapped = true;
      if (trapped && !afterTrap && o.stepId === 't3-enhance' && o.status === 'do' && o.next.kind === 'wait') {
        afterTrap = {
          hero: at(model, hero3).zone,
          royalParade: at(model, mine('Royal Parade')).zone,
          makeBricks: at(model, theirs('Make Bricks')).zone,
          battle: model.snapshot().battleState,
          inBattle: model.cards().filter((c) => c.zone === 'battle').map((c) => c.def.name).sort(),
          deck: namesIn(model, 'deck', LEARNER),
        };
      }

      if (o.stepId === null || seen.has(o.stepId)) return;
      seen.add(o.stepId);
      const id = o.stepId;

      // What BaboonyTim says has to be true of the table at that moment.
      // Turn 1.
      if (id === 'welcome') {
        expect(hand(model, LEARNER)).toHaveLength(8);
        expect(hand(model, OPPONENT)).toHaveLength(8);
        expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([PRISONER, CAPTIVE]);
        expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([LOST_BOY]);
        expect(held(model, LEARNER, 'GE')).toEqual(['Loyalty of Jonathan', 'Royal Parade', 'Strength']);
        // Strength is gold, and no Hero the learner holds is, until Gideon on turn 5.
        expect(lesson.seats[LEARNER].deck.find((d) => d.name === 'Strength')!.brigade).toBe('Good Gold');
        for (const c of hand(model, LEARNER).filter((c) => c.def.type === 'Hero')) expect(brigadesOf(c.def.name), c.def.name).not.toContain('Good Gold');
        expect(held(model, LEARNER, 'Evil Character')).toEqual(['Prison Keepers', 'Roman Spearman']);
        // Turn 1: Pharaoh is their only Evil Character, and they hold no evil enhancement.
        expect(held(model, OPPONENT, 'Evil Character')).toEqual([PHARAOH]);
        expect(held(model, OPPONENT, 'EE')).toEqual([]);
        expect(namesIn(model, 'territory', OPPONENT)).toEqual([]);
      }
      if (id === 't1-sibbechai') {
        // "Sibbechai's protected from giants": said with him in battle, against Pharaoh, alone.
        expect(at(model, mine('Sibbechai')).zone).toBe('battle');
        expect(at(model, mine('Joab')).zone).not.toBe('battle');
      }
      if (id === 't1-pharaoh') {
        expect(totals(model)).toBe('6/6 v 6/6');
        // Against Pharaoh a lone Hero's 6 counts as zero: the learner is losing.
        expect(checks.initiative()).toEqual(losing(LEARNER));
        // The table's own banner, from the numbers alone, would say otherwise.
        expect(initiative(model, OPPONENT)).toMatchObject({ reason: 'mutual-destruction' });
      }
      if (id === 't1-catch-line') {
        // Royal Parade's strength 3 counts as zero too. Its toughness still
        // holds Pharaoh's 6: a stalemate, so the band can still come after it.
        expect(totals(model)).toBe('9/9 v 6/6');
        expect(checks.initiative(LEARNER)).toEqual({ kind: 'initiative', seat: String(OPPONENT), reason: 'stalemate' });
        // The table's own banner, from the numbers alone, would have them losing.
        expect(initiative(model)).toEqual(losing(OPPONENT));
      }
      if (id === 't1-band-numbers') {
        // Two Heroes: all of it counts, and the table's banner is right again.
        expect(totals(model)).toBe('14/14 v 6/6');
        expect(checks.initiative()).toEqual(losing(OPPONENT));
        expect(initiative(model)).toEqual(losing(OPPONENT));
        expect(at(model, mine('Royal Parade')).zone).toBe('hand');
        // "They pass": nothing to play.
        expect([...held(model, OPPONENT, 'EE'), ...held(model, OPPONENT, 'Evil Character')]).toEqual([]);
      }
      if (id === 't1-end-turn') {
        expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(1);
        expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([LOST_BOY]);
        expect(namesIn(model, 'territory', LEARNER).sort()).toEqual(['Joab', 'Sibbechai']);
        expect(namesIn(model, 'discard', LEARNER)).toEqual(['Loyalty of Jonathan']);
        expect(namesIn(model, 'discard', OPPONENT)).toEqual([PHARAOH]);
        expect(model.snapshot().phase).toBe('discard');
        hands.set('t1', handsNow());
      }

      // Turn 2.
      if (id === 't2-attack') {
        // Turn 2: the Heroes they put down, a soul to rescue, and what they hold.
        expect(namesIn(model, 'territory', OPPONENT)).toEqual(['Aaron', 'Bezalel']);
        expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([SHEPHERDS]);
        expect(held(model, OPPONENT, 'Evil Character')).toEqual(['Egyptian Charioteers']);
        expect(held(model, OPPONENT, 'EE')).toEqual(['Make Bricks', 'The Ark Is Taken']);
        expect(held(model, OPPONENT, 'GE')).toEqual(['Hands Held Up']);
        // Caleb is the biggest Hero they have, in hand or territory.
        const heroes = model.cards().filter((c) => c.ownerSeat === OPPONENT && (c.zone === 'hand' || c.zone === 'territory') && c.def.type === 'Hero');
        for (const c of heroes) if (c.def.name !== 'Caleb') expect(Number(c.def.strength), c.def.name).toBeLessThan(8);
        expect(heroes.map((c) => c.def.name)).toContain('Caleb');
      }
      if (id === 't2-blocker') {
        expect(totals(model)).toBe('0/0 v 8/8');
        // Hands Held Up would make Caleb 11, short of the big blocker's 12.
        expect(held(model, OPPONENT, 'GE')).toEqual(['Hands Held Up']);
        expect(numbers(OPPONENT, 'Caleb').strength + numbers(OPPONENT, 'Hands Held Up').strength).toBeLessThan(numbers(LEARNER, 'Prison Keepers').toughness);
      }
      if (id === 't2-big-pass') {
        // A stalemate, and the blocker played last: the initiative is theirs, and they pass.
        expect(totals(model)).toBe('6/12 v 8/8');
        expect(checks.initiative(LEARNER)).toEqual({ kind: 'initiative', seat: String(OPPONENT), reason: 'stalemate' });
      }
      if (id === 't2-small-discard') {
        expect(totals(model)).toBe('5/5 v 8/8');
        expect(checks.initiative()).toEqual(losing(LEARNER));
      }
      if (id === 't2-end') hands.set('t2', handsNow());

      // Turn 3.
      if (id === 't3-start') {
        expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, phase: 'draw', battleState: '' });
        expect(hand(model, LEARNER).map((c) => c.def.name)).toEqual(expect.arrayContaining(['Bravery of David', 'Herod Archelaus', 'Herod Agrippa']));
        // Their Land of Bondage holds a soul at the start of turn 3.
        expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([SHEPHERDS]);
      }
      if (id === 't3-attack') {
        // Only Joab and Sibbechai can attack, both from the territory.
        expect(model.cards().filter((c) => c.ownerSeat === LEARNER && c.zone === 'territory' && c.def.type === 'Hero').map((c) => c.def.name).sort()).toEqual(['Joab', 'Sibbechai']);
        expect(held(model, LEARNER, 'Hero')).toEqual([]);
      }
      if (id === 't3-block') {
        // The Egyptian Charioteers are their only Evil Character that can
        // block, and Make Bricks their only evil enhancement that matches them.
        expect(held(model, OPPONENT, 'Evil Character')).toEqual(['Egyptian Charioteers']);
        expect(held(model, OPPONENT, 'EE')).toEqual(['Make Bricks', 'The Ark Is Taken']);
        // The Ark Is Taken, held for turn 5, is black: it can't go on the pale green Egyptian Charioteers.
        const brigadeOf = (name: string) => lesson.seats[OPPONENT].deck.find((d) => d.name === name)!.brigade;
        expect(brigadeOf('The Ark Is Taken')).not.toBe(brigadeOf('Egyptian Charioteers'));
        expect(model.cards().filter((c) => c.ownerSeat === OPPONENT && c.zone === 'territory' && c.def.type === 'Evil Character')).toEqual([]);
      }
      if (id === 't3-numbers') {
        expect(totals(model)).toBe('6/6 v 6/8');
        expect(checks.initiative()).toEqual(losing(LEARNER));
      }
      if (id.startsWith('t3-special-')) {
        // Royal Parade, then Make Bricks on the Charioteers: 9 / 9 against 8 / 12.
        expect(totals(model)).toBe('9/9 v 8/12');
        expect(at(model, theirs('Make Bricks')).zone).toBe('battle');
      }
      if (id.startsWith('t3-harm-')) {
        // The Hero is under the deck, nobody of the learner's is in battle, and the battle is still open.
        expect(namesIn(model, 'deck', LEARNER).at(-1)).toBe(plan.t3);
        expect(model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === LEARNER).map((c) => c.def.name)).toEqual(['Royal Parade']);
        expect(model.snapshot().battleState).toBe('active');
      }
      if (id === 't3-protected') {
        // Bravery first: 13 / 6 against 6 / 8, both would fall, and the learner played last.
        expect(totals(model)).toBe('13/6 v 6/8');
        expect(checks.initiative(LEARNER)).toEqual({ kind: 'initiative', seat: String(OPPONENT), reason: 'mutual-destruction' });
        // Make Bricks can't touch the protected Hero, and its numbers would leave both falling: they pass.
        const withBricks = withMakeBricks(model);
        expect(withBricks.mine.strength >= withBricks.theirs.toughness && withBricks.theirs.strength >= withBricks.mine.toughness).toBe(true);
      }
      if (id === 't3-win') {
        expect(totals(model)).toBe('16/9 v 6/8');
        expect(checks.initiative()).toEqual(losing(OPPONENT));
        // Make Bricks would make them 8 / 12: 16 still beats 12, and 8 still can't beat 9. They pass.
        const withBricks = withMakeBricks(model);
        expect(withBricks.mine.strength >= withBricks.theirs.toughness && withBricks.theirs.strength < withBricks.mine.toughness).toBe(true);
      }
      if (id === 't3-reveal') {
        // "They held Make Bricks": in their hand still, on every route.
        expect(held(model, OPPONENT, 'EE')).toEqual(['Make Bricks', 'The Ark Is Taken']);
        expect(at(model, mine('Bravery of David')).zone).toBe('discard');
        expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([LOST_BOY, SHEPHERDS]);
      }
      if (id === 't3-end-turn') {
        expect(model.snapshot().phase).toBe('discard');
        // Both Heroes back in their row, whichever went under the deck and came back.
        expect(namesIn(model, 'territory', LEARNER)).toEqual(expect.arrayContaining(['Joab', 'Sibbechai']));
        hands.set('t3', handsNow());
      }

      // Turn 4.
      if (id === 't4-prepares') {
        // In their hand for Preparation: the Philistine Charioteers and their Sword. Moses attacks.
        expect(held(model, OPPONENT, 'Evil Character')).toEqual(['Philistine Charioteers']);
        expect(held(model, OPPONENT, 'EE')).toEqual([SWORD, 'Make Bricks', 'The Ark Is Taken'].sort());
        expect(held(model, OPPONENT, 'GE')).toEqual(['Hands Held Up']);
        expect(held(model, OPPONENT, 'Hero')).toContain('Moses');
        // None of their Heroes can band: "Moses is alone" holds.
        const heroes = model.cards().filter((c) => c.ownerSeat === OPPONENT && (c.zone === 'hand' || c.zone === 'territory') && c.def.type === 'Hero');
        for (const c of heroes) expect(c.def.ability, c.def.name).toBe('');
        // Two souls came up in their draw: one for the battle on turn 5, one for Son of God.
        expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([WIDOW, SHUT_DOOR]);
      }
      if (id === 't4-weapon') {
        // The Sword is on the Charioteers, in their territory.
        expect(at(model, theirs('Philistine Charioteers')).zone).toBe('territory');
        expect(at(model, theirs(SWORD))).toMatchObject({ zone: 'territory', attachedTo: at(model, theirs('Philistine Charioteers')).id });
      }
      if (id === 't4-blocker') expect(totals(model)).toBe('0/0 v 10/10');
      if (id === 't4-archelaus-held') {
        // Moses came alone: his 10 counts as zero, and Archelaus' 9 can't beat 10.
        expect(totals(model)).toBe('9/10 v 10/10');
        expect(checks.initiative(LEARNER)).toEqual({ kind: 'initiative', seat: String(OPPONENT), reason: 'stalemate' });
        // The table's own banner, from the numbers alone, would have the learner losing.
        expect(initiative(model)).toEqual(losing(LEARNER));
      }
      if (id === 't4-agrippa-off') {
        // One Hero, so Agrippa's protection is off: both would fall.
        expect(totals(model)).toBe('11/9 v 10/10');
        expect(checks.initiative(LEARNER)).toEqual({ kind: 'initiative', seat: String(OPPONENT), reason: 'mutual-destruction' });
      }
      if (id === 't4-agrippa-discard') {
        expect(totals(model)).toBe('11/9 v 13/13');
        expect(checks.initiative()).toEqual(losing(LEARNER));
      }
      if (id === 't4-big-hands') {
        // A stalemate, and the blocker played last: the initiative is theirs.
        expect(totals(model)).toBe('6/12 v 10/10');
        expect(checks.initiative(LEARNER)).toEqual({ kind: 'initiative', seat: String(OPPONENT), reason: 'stalemate' });
      }
      if (id === 't4-big-discard') {
        expect(totals(model)).toBe('6/12 v 13/13');
        expect(checks.initiative()).toEqual(losing(LEARNER));
      }
      if (id === 't4-small-discard') {
        expect(totals(model)).toBe('5/5 v 10/10');
        expect(checks.initiative()).toEqual(losing(LEARNER));
      }
      if (id === 't4-end') {
        // Moses goes home to their row.
        expect(at(model, theirs('Moses')).zone).toBe('territory');
        hands.set('t4', handsNow());
      }

      // Turn 5.
      if (id === 't5-block') {
        // Before the block: the Philistine Charioteers are their only Evil
        // Character in play or in hand, and Make Bricks doesn't match them.
        expect(held(model, OPPONENT, 'Evil Character')).toEqual([]);
        expect(model.cards().filter((c) => c.ownerSeat === OPPONENT && c.zone === 'territory' && c.def.type === 'Evil Character').map((c) => c.def.name)).toEqual(['Philistine Charioteers']);
        // The Ark Is Taken matches them: it is the one they play in the war.
        expect(held(model, OPPONENT, 'EE')).toEqual(['Make Bricks', 'The Ark Is Taken']);
        const brigade = (name: string) => lesson.seats[OPPONENT].deck.find((d) => d.name === name)!.brigade;
        expect(brigade('Make Bricks')).not.toBe(brigade('Philistine Charioteers'));
        expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([WIDOW, SHUT_DOOR]);
      }
      if (id === 't5-numbers') {
        // The Sword went into battle with the Charioteers when they blocked.
        expect(at(model, theirs(SWORD))).toMatchObject({ zone: 'battle', attachedTo: at(model, theirs('Philistine Charioteers')).id });
        expect(totals(model)).toBe(`${attacker5.strength}/${attacker5.toughness} v 9/10`);
        expect(checks.initiative()).toEqual(losing(LEARNER));
      }
      // The negate war. Their card comes in Special Initiative (Stones) or
      // with the initiative (Strength); Sling undoes it and discards it, and
      // the card it took comes back.
      if (id === 't5-stones-war') {
        expect(at(model, mine('Five Smooth Stones')).zone).toBe('battle');
        expect(at(model, theirs('Philistine Charioteers')).zone).toBe('battle');
        expect(at(model, theirs(ARK)).zone).toBe('hand');
      }
      if (id === 't5-strength-war') {
        // "Gideon's winning, so the initiative is theirs."
        expect(totals(model)).toBe('10/10 v 9/10');
        expect(checks.initiative()).toEqual(losing(OPPONENT));
        expect(at(model, theirs(ARK)).zone).toBe('hand');
      }
      if (id === 't5-stones-negate' || id === 't5-strength-negate') {
        // Their card in battle, the one it took in the learner's discard pile, and the learner losing.
        expect(at(model, theirs(ARK)).zone).toBe('battle');
        expect(at(model, mine(usesStones(plan) ? 'Five Smooth Stones' : 'Strength')).zone).toBe('discard');
        expect(checks.initiative()).toEqual(losing(LEARNER));
        // "Gideon's 6 / 6 again, and losing."
        if (!usesStones(plan)) expect(totals(model)).toBe('6/6 v 9/13');
      }
      if (id === 't5-stones-again') {
        // "Five Smooth Stones comes back", and Sling discarded their card.
        expect(at(model, mine('Five Smooth Stones')).zone).toBe('battle');
        expect(at(model, theirs(ARK)).zone).toBe('discard');
      }
      if (id === 't5-strength-pass') {
        // "Strength comes back: 14 / 12 against 9 / 10", and they've nothing that matches the Charioteers.
        expect(at(model, mine('Strength')).zone).toBe('battle');
        expect(at(model, theirs(ARK)).zone).toBe('discard');
        expect(totals(model)).toBe('14/12 v 9/10');
        expect(checks.initiative()).toEqual(losing(OPPONENT));
        expect(held(model, OPPONENT, 'EE')).toEqual(['Make Bricks']);
      }
      if (id === 't5-win') {
        // Every good enhancement in battle matches its Hero's brigade; Sling is gold and purple.
        const mineInBattle = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === LEARNER);
        const heroes = mineInBattle.filter((c) => c.def.type === 'Hero');
        expect(heroes.map((c) => c.def.name)).toEqual([plan.t5]);
        for (const c of mineInBattle.filter((c) => c.def.type === 'GE')) {
          expect(brigadesOf(c.def.name).some((b) => brigadesOf(plan.t5).includes(b)), c.def.name).toBe(true);
        }
        if (usesStones(plan)) {
          // The Charioteers, their Sword and their card are gone: nothing of theirs is left in battle.
          expect(namesIn(model, 'discard', OPPONENT)).toEqual(expect.arrayContaining(['Philistine Charioteers', SWORD, ARK]));
          expect(model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === OPPONENT).map((c) => c.def.name)).toEqual([]);
        } else {
          // Gideon with Strength and Sling, 14 / 12, beats their 9 / 10.
          expect(totals(model)).toBe('14/12 v 9/10');
          expect(checks.initiative()).toEqual(losing(OPPONENT));
        }
      }
      if (id === 't5-son-of-god') {
        expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(3);
        expect(model.snapshot().phase).toBe('discard');
        // On every route, Strength's included, the Charioteers and their
        // Sword end in their discard pile, the Sword on nothing.
        expect(namesIn(model, 'discard', OPPONENT)).toEqual(expect.arrayContaining(['Philistine Charioteers', SWORD]));
        expect(at(model, theirs(SWORD))).toMatchObject({ zone: 'discard', ownerSeat: OPPONENT, attachedTo: '' });
        // Sling discarded their card, on both ways.
        expect(at(model, theirs(ARK)).zone).toBe('discard');
      }
      if (id === 'done') hands.set('end', handsNow());
    },
  });
  return { ...result, checks, model, hands, afterCatch, afterTrap, shownHidden };
}

/** Every route each branch took, across the whole play, the forgotten ones included. */
const routesTaken = (trace: RunnerOutput[]) => trace.flatMap((o) => Object.entries(o.progress.routes));

describe('Protect lesson: the whole script', () => {
  for (const plan of PLANS) {
    it(`plays to the end: ${plan.name}`, async () => {
      const { out, trace, checks, model, hands, afterCatch, afterTrap, shownHidden } = await play(plan);

      expect(checks.problems).toEqual([]);
      // A hidden card is shown only by a line that names it: Christian Martyr
      // once, and Make Bricks at the reveal. The Sword is named as the
      // Charioteers land on turn 4, a moment before it is equipped from
      // their hand.
      expect([...new Set(shownHidden)]).toEqual([
        't3-protected: Christian Martyr',
        ...(plan.trap ? ['t3-reveal: Make Bricks'] : []),
        `t4-prepares: ${SWORD}`,
      ]);
      expect(out.status).toBe('complete');
      expect(out.progress.routes).toEqual(routesFor(plan));
      expect(shown(trace)).toEqual(stepsFor(plan));
      // The giants line is heard once with Sibbechai attacking on turn 1, and never with Joab.
      expect(trace.some((t) => t.tutor?.text === GIANTS_LINE && t.stepId === 't1-sibbechai')).toBe(plan.t1 === 'Sibbechai');
      expect(trace.some((t) => /giant/i.test(t.tutor?.text ?? '') && t.stepId !== 't1-sibbechai')).toBe(false);
      // Nothing needed putting right but the cards the catch and the trap take back.
      expect(trace.filter((t) => t.next.kind === 'repair' && !['t1-catch-back', `t3-take-back-${plan.t3.toLowerCase()}`].includes(t.stepId ?? ''))).toEqual([]);

      // Four souls, the last by Son of God; theirs by the blocks that let a Hero through.
      expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
      expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(theirSouls(plan));
      expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([LOST_BOY, SHEPHERDS, WIDOW, SHUT_DOOR]);
      expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(2 - theirSouls(plan));
      expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([]);
      expect(at(model, mine('Son of God')).zone).toBe('discard');

      // Hands at the end of each turn, and as the game ends: eight or fewer, both seats.
      expect(Object.fromEntries(hands)).toEqual(handsFor(plan));
      for (const [learnerHand, theirHand] of hands.values()) {
        expect(learnerHand).toBeLessThanOrEqual(8);
        expect(theirHand).toBeLessThanOrEqual(8);
      }

      // Characters beaten by the numbers; the ones an ability took, said so.
      expect(checks.defeated).toEqual(defeatedFor(plan));
      expect(checks.byAbility).toEqual([...(plan.trap ? [plan.t3] : []), ...(usesStones(plan) ? ['Philistine Charioteers'] : [])]);

      // Their Heroes in a row: the two they put down, Caleb and Moses home again.
      expect(namesIn(model, 'territory', OPPONENT).sort()).toEqual(['Aaron', 'Bezalel', 'Caleb', 'Moses']);
      const territory = namesIn(model, 'territory', LEARNER).sort();
      const blockersHome = [
        ...(plan.t2 === 'big' && plan.t4 !== 'big' ? ['Prison Keepers'] : []),
        ...(plan.t4 === 'archelaus' ? ['Herod Archelaus'] : []),
      ];
      const gideonHome = plan.t5 === 'Gideon' || plan.gideonDown ? ['Gideon'] : [];
      expect(territory).toEqual(['Joab', 'Sibbechai', ...gideonHome, ...blockersHome].sort());

      // After the catch: only Royal Parade went back, and the battle stayed open.
      if (plan.catch) expect(afterCatch).toEqual({ royalParade: 'hand', battle: 'active', inBattle: [PHARAOH, plan.t1].sort() });
      else expect(afterCatch).toBeNull();
      // After the trap: the Hero is back in battle from under the deck, Royal
      // Parade in hand, Make Bricks in theirs, and the battle still open.
      if (plan.trap) {
        expect(afterTrap).toEqual({
          hero: 'battle', royalParade: 'hand', makeBricks: 'hand', battle: 'active',
          inBattle: ['Egyptian Charioteers', plan.t3].sort(),
          deck: ['Gideon', 'Five Smooth Stones', 'Sling', ...LEARNER_DECK_LEFT],
        });
      } else {
        expect(afterTrap).toBeNull();
      }

      // Both decks are left exactly as written: nothing drawn that shouldn't be.
      expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
      expect(namesIn(model, 'deck', OPPONENT)).toEqual(OPPONENT_DECK_LEFT);
    });
  }

  // The plays, between them, take every route of every branch. The branches
  // whose every outcome has a route of its own never take 'main'.
  it('takes every route of every branch, across the plays', async () => {
    const seenRoutes = new Map<string, Set<string>>();
    for (const plan of PLANS) {
      const model = createTableModel(lesson);
      const { trace } = await playLesson(lesson, model, { choose: chooseFor(plan), fumble: royalParadeFirst(model, plan) });
      for (const [branch, route] of routesTaken(trace)) seenRoutes.set(branch, (seenRoutes.get(branch) ?? new Set()).add(route));
    }
    expect(Object.fromEntries([...seenRoutes].map(([branch, routes]) => [branch, [...routes].sort()]))).toEqual({
      't1-prep': ['before-battle'],
      't1-giants': ['main', 'sibbechai'],
      't1-catch': ['main', 'royal-parade'],
      't2-block': ['big', 'none', 'small'],
      't3-order': ['main', 'royal-parade-first-joab', 'royal-parade-first-sibbechai'],
      't3-finish': ['parade'],
      't3-seen': ['main', 'saw-bricks'],
      't4-block': ['agrippa', 'archelaus', 'big', 'none', 'small'],
      't5-hero': ['gideon', 'purple'],
    });
  });

  it('lays every battle and territory out in order when the learner lets go of each card by hand', async () => {
    for (const plan of PLANS) {
      const model = createTableModel(lesson);
      const untidy: string[] = [];
      const { out } = await playLesson(lesson, model, {
        byHand: true,
        choose: chooseFor(plan),
        fumble: royalParadeFirst(model, plan),
        onOutput: (o) => {
          if (o.next.kind !== 'repair') untidy.push(...battleLayoutProblems(model).map((p) => `${o.stepId}: ${p}`));
          if (o.next.kind === 'wait' || o.next.kind === 'linger') {
            untidy.push(...territoryRowProblems(model, LEARNER, { hero: 0.05, evil: 0.45 }).map((p) => `${o.stepId}: ${p}`));
            untidy.push(...territoryRowProblems(model, OPPONENT, { hero: 0.3, evil: 0.63 }).map((p) => `${o.stepId}: ${p}`));
          }
        },
      });
      expect(out.status, plan.name).toBe('complete');
      expect(untidy, plan.name).toEqual([]);
    }
  });

  // What the learner is rescuing is the soul card. Pointed at the whole strip
  // of their Land of Bondage, BaboonyTim had to sit far below it with his arm
  // pointing sideways at nothing (Tim, 12/03).
  it('points at the Lost Souls in their Land of Bondage when asking for an attacker, on every route', async () => {
    const attacks = ['t1-attack', 't3-attack', 't5-attack'];
    const seen = new Set<string>();
    const wrong: string[] = [];
    for (const plan of PLANS) {
      const model = createTableModel(lesson);
      await playLesson(lesson, model, {
        choose: chooseFor(plan),
        fumble: royalParadeFirst(model, plan),
        onOutput: (o) => {
          if (!o.stepId || !attacks.includes(o.stepId) || o.status !== 'do') return;
          seen.add(o.stepId);
          const h = o.highlight;
          const pointed = h?.kind === 'card' ? [h.cardId] : h?.kind === 'cards' ? h.cardIds : [];
          const souls = model.cards().filter((c) => c.zone === 'land-of-bondage' && c.ownerSeat === OPPONENT).map((c) => c.id);
          if (pointed.length === 0 || [...pointed].sort().join() !== [...souls].sort().join()) {
            wrong.push(`${plan.name} ${o.stepId}: points at ${JSON.stringify(h)}, souls there ${souls.join()}`);
          }
        },
      });
    }
    expect([...seen].sort()).toEqual(attacks);
    expect([...new Set(wrong)]).toEqual([]);
  });

  // The learner moves the bar on their own turns; the script moves theirs.
  it('keeps the turn bar on the phase each part of the turn is in', async () => {
    const model = createTableModel(lesson);
    const phaseAt = new Map<string, string>();
    await playLesson(lesson, model, {
      choose: chooseFor(MAIN),
      onOutput: (o) => {
        if (o.stepId && o.next.kind === 'wait' && !phaseAt.has(o.stepId)) phaseAt.set(o.stepId, model.snapshot().phase);
      },
    });
    const expected = {
      welcome: 'draw',
      't1-upkeep': 'draw',
      't1-preparation': 'upkeep',
      't1-to-battle': 'preparation',
      't1-attack': 'battle',
      't1-enhance': 'battle',
      't1-end-turn': 'discard',
      't2-prepares': 'preparation',
      't2-blocker': 'battle',
      't2-end': 'discard',
      't3-start': 'draw',
      't3-upkeep': 'draw',
      't3-preparation': 'upkeep',
      't3-to-battle': 'preparation',
      't3-attack': 'battle',
      't3-enhance': 'battle',
      't3-end-turn': 'discard',
      't4-prepares': 'preparation',
      't4-blocker': 'battle',
      't4-end': 'discard',
      't5-start': 'draw',
      't5-upkeep': 'draw',
      't5-preparation': 'upkeep',
      't5-to-battle': 'preparation',
      't5-attack': 'battle',
      't5-goal-gideon': 'battle',
      // The soul given up moves the table on to Discard; Son of God works in any phase.
      't5-son-of-god': 'discard',
    };
    expect(Object.fromEntries(Object.keys(expected).map((id) => [id, phaseAt.get(id)]))).toEqual(expected);
  });

  it('still finishes when the learner draws a stray card before every step, on every route', async () => {
    for (const plan of PLANS) {
      const model = createTableModel(lesson);
      const caughtOrTrapped = royalParadeFirst(model, plan);
      const { out } = await playLesson(lesson, model, {
        choose: chooseFor(plan),
        fumble: async (o) => {
          expect(namesIn(model, 'deck', LEARNER), `${plan.name}: ${o.stepId}`).toEqual(expectedDeck(lesson, o.progress.stepIndex, LEARNER, o.progress.routes));
          model.draw(LEARNER, 1);
          await caughtOrTrapped?.(o);
        },
      });
      expect(out.status, plan.name).toBe('complete');
      expect(namesIn(model, 'deck', LEARNER), plan.name).toEqual(LEARNER_DECK_LEFT);
    }
  });
});

// ---------------------------------------------------------------------------
// The catch and the trap, made again; and a reload in the middle of the trap
// ---------------------------------------------------------------------------

class Stop extends Error {}

/** The `choose` keys for the steps at or after `stepId`: the others were made already. */
function chooseFrom(choose: Record<string, LearnerChoice>, stepId: string): Record<string, LearnerChoice> {
  const order = lesson.steps.map((s) => s.id);
  return Object.fromEntries(Object.entries(choose).filter(([id]) => order.indexOf(id) >= order.indexOf(stepId)));
}

/**
 * Plays on from `start` (the learner choosing as `plan` has it) until the
 * runner first gives an answer `when` likes, and returns that answer without
 * acting on it. Every answer on the way goes to `trace`.
 */
async function playUntil(
  checks: BattleChecks,
  plan: Plan,
  start: LessonProgress | undefined,
  when: (o: RunnerOutput) => boolean,
  trace: RunnerOutput[] = [],
): Promise<RunnerOutput> {
  let reached: RunnerOutput | null = null;
  await playLesson(lesson, checks.model, {
    start,
    choose: chooseFor(plan),
    onOutput: (o) => {
      checks.see(o);
      trace.push(o);
      if (when(o)) {
        reached = o;
        throw new Stop();
      }
    },
  }).catch((e) => {
    if (!(e instanceof Stop)) throw e;
  });
  if (!reached) throw new Error('never reached');
  return reached;
}

const waitingAt = (stepId: string) => (o: RunnerOutput) => o.stepId === stepId && o.status === 'do' && o.next.kind === 'wait';

describe('Protect lesson: a catch or a trap made again', () => {
  // The spec, "How choices work": made again after a rewind, a trap springs
  // again, with the same lines. Turn 1's catch too (the review of turn 1, M4).
  for (const [choice, key] of [['t1-enhance', 'catch'], ['t3-enhance', 'trap']] as const) {
    it(`springs again with the same lines when Royal Parade is played again: the ${key}`, async () => {
      const plan = MAIN;
      const checks = withBattleChecks(lesson, createTableModel(lesson), PROTECTED);
      const model = checks.model;
      const first = await playUntil(checks, plan, undefined, waitingAt(choice));
      const before = model.cards().filter((c) => c.zone !== 'deck').map((c) => `${c.def.name}@${c.zone}`).sort();

      const springs: RunnerOutput[][] = [];
      let at = first;
      for (let i = 0; i < 2; i++) {
        await learnerChooses(model, at.gate, { card: mine('Royal Parade'), to: myBattle }, at.stepId);
        const trace: RunnerOutput[] = [];
        at = await playUntil(checks, plan, at.progress, waitingAt(choice), trace);
        springs.push(trace);
        // Back where the choice began: the same cards in the same zones, the battle open.
        expect(model.cards().filter((c) => c.zone !== 'deck').map((c) => `${c.def.name}@${c.zone}`).sort()).toEqual(before);
        expect(model.snapshot().battleState).toBe('active');
        expect(at.progress.missCount).toBe(0);
      }
      expect(shown(springs[1])).toEqual(shown(springs[0]));
      expect(heard(springs[1])).toEqual(heard(springs[0]));
      expect(shown(springs[0])).toEqual(key === 'catch' ? CATCH : trapSteps('joab'));
      if (key === 'trap') {
        expect(heard(springs[0])).toContain("Let's take that back. Your Hero comes back: choose again.");
        expect(checks.byAbility).toEqual(['Joab', 'Joab']);
      }

      // Then the right card, and the main route to the end.
      const rest = await playLesson(lesson, model, { start: at.progress, choose: chooseFrom(chooseFor(plan), choice), onOutput: checks.see });
      expect(rest.out.status).toBe('complete');
      // Sprung, the trap is remembered: the reveal after the battle is said.
      expect(rest.out.progress.routes).toEqual({ ...routesFor(plan), 't3-seen': key === 'trap' ? 'saw-bricks' : 'main' });
      expect(checks.problems).toEqual([]);
    });
  }

  // A reload after Make Bricks has put the Hero under the deck, before the
  // rewind: the saved position keeps the route and the table to go back to.
  it('takes the trap back after a reload with the Hero under the deck', async () => {
    const plan: Plan = { ...MAIN, t3: 'Sibbechai' };
    const checks = withBattleChecks(lesson, createTableModel(lesson), PROTECTED);
    const model = checks.model;
    const choice = await playUntil(checks, plan, undefined, waitingAt('t3-enhance'));
    const spot = { x: at(model, mine('Sibbechai')).posX, y: at(model, mine('Sibbechai')).posY };
    const deckBefore = namesIn(model, 'deck', LEARNER);
    await learnerChooses(model, choice.gate, { card: mine('Royal Parade'), to: myBattle }, choice.stepId);
    const harm = await playUntil(checks, plan, choice.progress, (o) => o.stepId === 't3-harm-sibbechai');
    expect(namesIn(model, 'deck', LEARNER)).toEqual([...deckBefore, 'Sibbechai']);
    expect(model.snapshot().battleState).toBe('active');

    const game = { code: 'ABC234', gameId: '77' };
    const stored = JSON.stringify(toSavedPosition(lesson, game, harm.progress, 1000));
    const resumed = resumeProgress(lesson, game, parseSavedPosition(stored));
    expect(resumed).toMatchObject({ stepIndex: harm.progress.stepIndex, routes: { 't3-order': 'royal-parade-first-sibbechai' } });
    expect(Object.keys(resumed!.rewindBaselines)).toEqual(expect.arrayContaining(['t3-enhance']));

    const trace: RunnerOutput[] = [];
    const back = await playUntil(checks, plan, resumed!, waitingAt('t3-enhance'), trace);
    expect(shown(trace)).toEqual(['t3-harm-sibbechai', 't3-take-back-sibbechai', 't3-enhance']);
    expect(back.progress).toMatchObject({ missCount: 0 });
    expect(back.progress.routes['t3-order']).toBeUndefined();
    // Sibbechai is back on his own spot in battle, out of the deck.
    expect(at(model, mine('Sibbechai'))).toMatchObject({ zone: 'battle', posX: spot.x, posY: spot.y });
    expect(at(model, mine('Royal Parade')).zone).toBe('hand');
    expect(at(model, theirs('Make Bricks')).zone).toBe('hand');
    expect(model.snapshot().battleState).toBe('active');
    expect(namesIn(model, 'deck', LEARNER)).toEqual(deckBefore);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(expectedDeck(lesson, back.progress.stepIndex, LEARNER, back.progress.routes));

    const rest = await playLesson(lesson, model, { start: back.progress, choose: chooseFrom(chooseFor(plan), 't3-enhance'), onOutput: checks.see });
    expect(rest.out.status).toBe('complete');
    expect(checks.problems).toEqual([]);
  });
});

describe('Protect lesson: mutual destruction on turn 3', () => {
  // Tim, 12/03: "allow for mutual destruction here please if they choose to
  // not play a good enhancement via the your init button". After Bravery,
  // 13 / 6 against 6 / 8: both would fall. The learner passes instead of
  // playing Royal Parade, both are discarded, and the rescue still succeeds
  // (REG p. 112). Turn 2's stalemate pass is closed, so it can't count here.
  for (const plan of [MAIN, { ...MAIN, t2: 'small' as const }]) {
    it(`lets both fall when the learner passes, after turn 2 ${plan.t2}`, async () => {
      const checks = withBattleChecks(lesson, createTableModel(lesson), PROTECTED);
      const parade = await playUntil(checks, plan, undefined, waitingAt('t3-parade'));
      expect(parade.gate.controls).toContain('pass-initiative');
      const trace: RunnerOutput[] = [];
      const rest = await playLesson(lesson, checks.model, {
        start: parade.progress,
        choose: { ...chooseFrom(chooseFor(plan), 't3-parade'), 't3-parade': { control: 'pass-initiative' } },
        onOutput: (o) => { checks.see(o); trace.push(o); },
      });
      expect(rest.out.status).toBe('complete');
      expect(checks.problems).toEqual([]);
      const seen = shown(trace);
      expect(seen.slice(0, 5)).toEqual(['t3-parade', ...mutualSteps('joab'), 't3-soul']);
      expect(rest.out.progress.routes['t3-finish']).toBe('mutual-joab');
      // Joab is gone; Royal Parade never left the hand; the soul was rescued.
      expect(at(checks.model, mine('Joab')).zone).toBe('discard');
      expect(namesIn(checks.model, 'land-of-redemption', LEARNER)).toContain(SHEPHERDS);
    });
  }
});

describe('Protect lesson: a reload in the negate war', () => {
  // The saved position keeps turn 5's route, so the war finishes the way it began.
  for (const plan of [MAIN, PLANS[4]]) {
    it(`finishes after a reload at our negate: ${usesStones(plan) ? 'Five Smooth Stones' : 'Strength'}`, async () => {
      const checks = withBattleChecks(lesson, createTableModel(lesson), PROTECTED);
      const negateAt = usesStones(plan) ? 't5-stones-negate' : 't5-strength-negate';
      const negate = await playUntil(checks, plan, undefined, waitingAt(negateAt));
      const game = { code: 'ABC234', gameId: '77' };
      const resumed = resumeProgress(lesson, game, parseSavedPosition(JSON.stringify(toSavedPosition(lesson, game, negate.progress, 1000))));
      expect(resumed?.routes['t5-hero']).toBe(usesStones(plan) ? 'purple' : 'gideon');
      const rest = await playLesson(lesson, checks.model, { start: resumed!, choose: chooseFrom(chooseFor(plan), negateAt), onOutput: checks.see });
      expect(rest.out.status).toBe('complete');
      expect(rest.out.progress.routes).toEqual(routesFor(plan));
      expect(checks.problems).toEqual([]);
    });
  }
});

describe('Protect lesson: what BaboonyTim says to a wrong move', () => {
  /** Plays to `stepId`, with its gate open, on `plan`'s choices up to there. */
  async function reachedAt(stepId: string, plan: Plan = MAIN) {
    const model = createTableModel(lesson);
    let reached: RunnerOutput | null = null;
    await playLesson(lesson, model, {
      choose: chooseFor(plan),
      fumble: royalParadeFirst(model, plan),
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

  // Tim, 12/03: "allow jumping straight to battle please". Any phase up to
  // Battle is open; only Discard waits for the battle.
  it('opens the phase bar up to Battle, and says why a wrong phase is refused', async () => {
    const upkeep = await reachedAt('t1-upkeep');
    expect(upkeep.out.gate.phases).toEqual(['upkeep', 'preparation', 'battle']);
    expect(upkeep.said(undefined, 'phase-skip')).toBe('Battle comes before Discard. Go on to Battle.');
    const preparation = await reachedAt('t1-preparation');
    expect(preparation.said(undefined, 'phase-back')).toBe('A turn only moves forward.');
    const enhance = await reachedAt('t1-enhance');
    expect(enhance.out.gate.phases).toBeUndefined();
    expect(enhance.said(undefined, 'phase-not-now')).toBe('Finish the battle first.');
    // Turn 3 and turn 5 the same way, with nothing pointing at the bar.
    for (const id of ['t3-upkeep', 't5-upkeep']) {
      const turn = await reachedAt(id);
      expect(turn.out.gate.phases, id).toEqual(['upkeep', 'preparation', 'battle']);
      expect(turn.out.highlight, id).toBeNull();
      expect(turn.said(undefined, 'phase-skip'), id).toBe('Battle comes before Discard. Go on to Battle.');
    }
  });

  // A jump from Draw straight to Battle passes the phase steps jumped over,
  // on the learner's own turns.
  it('lets the learner jump straight to Battle on turn 3', async () => {
    const turn = await reachedAt('t3-upkeep');
    await turn.model.setPhase('battle');
    const after = await playLesson(lesson, turn.model, { start: turn.out.progress, choose: chooseFrom(chooseFor(MAIN), 't3-attack') });
    expect(after.out.status).toBe('complete');
  });

  // The territory line is said only before Battle: after a jump, Heroes
  // can no longer go down this turn.
  it('skips the territory line on turn 1 after a jump straight to Battle', async () => {
    const turn = await reachedAt('t1-upkeep');
    await turn.model.setPhase('battle');
    const after = await playLesson(lesson, turn.model, { start: turn.out.progress, choose: chooseFrom(chooseFor(MAIN), 't1-attack') });
    expect(after.out.status).toBe('complete');
    const steps = shown(after.trace);
    expect(steps).not.toContain('t1-territory');
    expect(steps[0]).toBe('t1-attack');
  });

  // The phase bar tried on a step that expects no phase move, judged by the
  // gate as the table would: "Finish the battle first" only while there is a
  // battle to finish, and a move back called one.
  it('says "Finish the battle first" only with a battle on, and calls a move back a move back', async () => {
    const tried = ({ model, out, said }: Awaited<ReturnType<typeof reachedAt>>, to: string) => {
      const view: GateTableView = {
        findCard: (id) => model.snapshot().cards.find((c) => c.id === id),
        seatOfPlayer: () => undefined,
        mySeat: LEARNER,
        battleAttackerSeat: '',
        currentPhase: model.snapshot().phase,
      };
      const verdict = judgeGatedCall(out.gate, 'setPhase', [to], view);
      const denied = verdict.allowed === false ? verdict.denied : null;
      if (!denied) throw new Error(`setPhase ${to} was not refused`);
      return said(undefined, denied.detail as MissReason);
    };
    // Turn 1 before any attack: Battle to Discard gets the step's own line.
    const attack = await reachedAt('t1-attack');
    expect(attack.model.snapshot().phase).toBe('battle');
    expect(attack.model.cards().filter((c) => c.zone === 'battle')).toEqual([]);
    expect(tried(attack, 'discard')).toBe('Put one of your Heroes into battle to attack.');
    // With the battle on, the battle is what's left to do.
    expect(tried(await reachedAt('t1-enhance'), 'discard')).toBe('Finish the battle first.');
    // In Discard once the battle's over, the arrow back is a move back.
    const end = await reachedAt('t1-end-turn');
    expect(end.model.snapshot().phase).toBe('discard');
    expect(tried(end, 'battle')).toBe('A turn only moves forward.');
  });

  it('lets Heroes go in the territory in Preparation, and answers a try at anything else', async () => {
    const { out, said } = await reachedAt('t1-to-battle');
    expect(out.gate.phases).toEqual(['battle']);
    expect(out.gate.moves.map((m) => [m.cardName, m.to.map((z) => z.zone)])).toEqual([['Joab', ['territory']], ['Sibbechai', ['territory']]]);
    expect(said('Joab')).toBe('Attacks happen in the Battle Phase, so go on to Battle first.');
    expect(said('Roman Spearman')).toBe("Keep him in your hand, where they can't see him coming.");
    expect(said('Prison Keepers')).toBe("Keep them in your hand, where your opponent can't see them coming.");
    // Turn 3: nothing to put down; enhancements wait for the battle, the Herods for their turn.
    const t3 = await reachedAt('t3-to-battle');
    expect(t3.out.gate.moves).toEqual([]);
    expect(t3.said('Bravery of David')).toBe('Enhancements are played in battle.');
    expect(t3.said('Herod Agrippa')).toBe("Keep him in your hand, where they can't see him coming.");
    // A Hero sent into battle early, and Son of God, as on turn 1.
    expect(t3.said('Joab')).toBe('Attacks happen in the Battle Phase, so go on to Battle first.');
    expect(t3.said('Sibbechai')).toBe('Attacks happen in the Battle Phase, so go on to Battle first.');
    expect(t3.said('Son of God')).toBe('Keep Son of God for your winning soul.');
    // Turn 5: Gideon may go down; enhancements wait for the battle.
    const t5 = await reachedAt('t5-to-battle');
    expect(t5.out.gate.moves.map((m) => [m.cardName, m.to.map((z) => z.zone)])).toEqual([['Gideon', ['territory']]]);
    expect(t5.said('Strength')).toBe('Enhancements are played in battle.');
    expect(t5.said('Five Smooth Stones')).toBe('Enhancements are played in battle.');
    expect(t5.said('Sling')).toBe('Keep Sling in your hand for now. It negates and discards an evil enhancement.');
    expect(t5.said('Joab')).toBe('Attacks happen in the Battle Phase, so go on to Battle first.');
    expect(t5.said('Sibbechai')).toBe('Attacks happen in the Battle Phase, so go on to Battle first.');
    expect(t5.said('Gideon')).toBe('Attacks happen in the Battle Phase, so go on to Battle first.');
    expect(t5.said('Son of God')).toBe('Keep Son of God for your winning soul.');
  });

  it('answers an Evil Character or Son of God tried as an attacker, and a second Hero with no band', async () => {
    const attack = await reachedAt('t1-attack');
    expect(attack.said('Roman Spearman')).toBe('Heroes attack. Evil Characters block.');
    expect(attack.said('Son of God')).toBe('Keep Son of God for your winning soul.');
    const enhance = await reachedAt('t1-enhance');
    expect(enhance.out.gate.moves.map((m) => m.cardName)).toEqual(['Loyalty of Jonathan', 'Royal Parade']);
    expect(enhance.said('Sibbechai')).toBe('A second Hero needs a band ability to join. Read your cards.');
    const t3 = await reachedAt('t3-attack');
    expect(t3.out.gate.moves.map((m) => m.cardName)).toEqual(['Joab', 'Sibbechai']);
    expect(t3.said('Herod Archelaus')).toBe('Heroes attack. Evil Characters block.');
    expect(t3.said('Bravery of David')).toBe('Attack with a Hero first, then play enhancements on him.');
    const t5 = await reachedAt('t5-attack');
    expect(t5.out.gate.moves.map((m) => m.cardName)).toEqual(['Joab', 'Sibbechai', 'Gideon']);
    expect(t5.said('Son of God')).toBe('Keep Son of God for your winning soul.');
  });

  it('answers a good enhancement on a blocker, a Hero as a blocker, and a second blocker, on their turns', async () => {
    const block = await reachedAt('t2-blocker');
    expect(block.out.gate.moves.map((m) => m.cardName)).toEqual(['Prison Keepers', 'Roman Spearman']);
    expect(block.out.gate.controls).toEqual(['battle-lost']);
    expect(block.said('Royal Parade')).toBe("An Evil Character can't use a good enhancement.");
    expect(block.said('Joab')).toBe('Heroes attack. Evil Characters block.');
    expect(block.said('Son of God')).toBe('Keep Son of God for your winning soul.');
    expect(block.said('Strength')).toBe("An Evil Character can't use a good enhancement.");
    const small = await reachedAt('t2-small-discard', PLANS[1]);
    expect(small.said('Prison Keepers')).toBe('A second blocker needs a band ability to join.');
    const lost = await reachedAt('t2-small-lost', PLANS[1]);
    expect(lost.said('Royal Parade')).toBe("An Evil Character can't use a good enhancement.");
    // Turn 4: the Herods, either blocker, or Battle Lost.
    const t4 = await reachedAt('t4-blocker');
    expect(t4.out.gate.moves.map((m) => m.cardName)).toEqual(['Herod Archelaus', 'Herod Agrippa', 'Prison Keepers', 'Roman Spearman']);
    expect(t4.out.gate.controls).toEqual(['battle-lost']);
    expect(t4.said('Strength')).toBe("An Evil Character can't use a good enhancement.");
    expect(t4.said('Sibbechai')).toBe('Heroes attack. Evil Characters block.');
    const agrippa = await reachedAt('t4-agrippa-discard', PLANS[4]);
    expect(agrippa.said('Herod Archelaus')).toBe('A second blocker needs a band ability to join.');
  });

  // Tim, 12/03: Strength is gold, so it waits for a matching brigade, and
  // BaboonyTim says why whenever it's tried on a purple Hero.
  it('answers Strength on a purple Hero, and a purple card on Gideon, with the brigade rule', async () => {
    const GOLD = 'You can only play enhancements on characters that have a matching brigade. Strength is gold, and your Heroes are purple.';
    for (const id of ['t1-enhance', 't3-enhance']) expect((await reachedAt(id)).said('Strength'), id).toBe(GOLD);
    expect((await reachedAt('t1-to-battle')).said('Strength')).toBe(GOLD);
    // Turn 5, with a purple Hero in battle: Five Smooth Stones is the way.
    const purple = await reachedAt('t5-goal-purple', PLANS[1]);
    expect(purple.out.gate.moves.map((m) => m.cardName)).toEqual(['Five Smooth Stones']);
    expect(purple.said('Strength')).toBe('You can only play enhancements on characters that have a matching brigade. Strength is gold, so only Gideon can use it.');
    expect(purple.said('Sling')).toBe('Sling could discard their weapon now, but keep it: if they play an evil enhancement, Sling can answer it.');
    // With Gideon: Strength is the way, and the purple cards aren't his.
    const gold = await reachedAt('t5-goal-gideon');
    expect(gold.out.gate.moves.map((m) => m.cardName)).toEqual(['Strength']);
    expect(gold.said('Five Smooth Stones')).toBe('You can only play enhancements on characters that have a matching brigade. Five Smooth Stones is purple, and Gideon is gold.');
    expect(gold.said('Sling')).toBe('Sling could discard their weapon now, but keep it: if they play an evil enhancement, Sling can answer it.');
  });

  it('answers the cards that can\'t answer their card while it stands, on both ways', async () => {
    const stones = await reachedAt('t5-stones-negate', PLANS[1]);
    expect(stones.out.gate.moves.map((m) => m.cardName)).toEqual(['Sling']);
    expect(stones.said('Strength')).toBe('You can only play enhancements on characters that have a matching brigade. Strength is gold, so only Gideon can use it.');
    const strength = await reachedAt('t5-strength-negate');
    expect(strength.out.gate.moves.map((m) => m.cardName)).toEqual(['Sling']);
    expect(strength.said('Five Smooth Stones')).toBe('You can only play enhancements on characters that have a matching brigade. Five Smooth Stones is purple, and Gideon is gold.');
    expect(strength.said('Son of God')).toBe('Keep Son of God for your winning soul.');
  });

  it('answers a try at Bravery of David or Son of God in Special Initiative, and lets Next go on', async () => {
    const { out, said } = await reachedAt('t3-special-joab', PLANS[3]);
    expect(out.gate.moves).toEqual([]);
    expect(out.gate.controls).toEqual([]);
    expect(out.tutor?.showNext).toBe(true);
    expect(out.banner).toBe('Special Initiative: You');
    expect(said('Bravery of David')).toBe('Bravery of David protects, and Special Initiative only lets you play an enhancement that interrupts or negates.');
    expect(said('Son of God')).toBe("Dominants can't be played in Special Initiative.");
  });

  it('answers the Sword tried as the target of Five Smooth Stones', async () => {
    const { model, out, said } = await reachedAt('t5-stones-discard', PLANS[1]);
    expect(out.gate.moves.map((m) => [m.cardName, m.to.map((z) => `${z.zone} ${z.seat}`)])).toEqual([['Philistine Charioteers', [`discard ${OPPONENT}`, `discard ${LEARNER}`]]]);
    expect(out.banner).toBe('Five Smooth Stones: you choose');
    expect(said(theirs(SWORD))).toBe('Discard the Charioteers, and their Sword goes with them.');
    // The refusal names the Sword, so the preview shows it, not the step's Five Smooth Stones.
    expect(out.tutor?.preview).toEqual(mine('Five Smooth Stones'));
    const refused = runLesson(lesson, noteMiss(out.progress, at(model, theirs(SWORD)).id), model.snapshot()).tutor;
    expect(refused?.preview).toEqual(theirs(SWORD));
    // Any other refusal there keeps the step's own preview.
    expect(runLesson(lesson, noteMiss(out.progress), model.snapshot()).tutor?.preview).toEqual(mine('Five Smooth Stones'));
  });
});
