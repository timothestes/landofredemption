// Plays the Protect lesson against the in-memory table model, doing what the
// learner chooses at each choice and letting the script play the opponent.
// Every route of turns 1 and 2 is played: Joab or Sibbechai, from the hand or
// the territory; Loyalty of Jonathan, or Royal Parade caught and taken back
// first; and on their turn the big blocker, the small one, or no block. This
// is the test that catches a deck order that does not match the steps, and a
// line of BaboonyTim's that the table does not bear out.

import { describe, expect, it } from 'vitest';
import { expectedDeck, findCard, noteMiss, runLesson, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { createTableModel, type TableModel } from '../../../runner/tableModel';
import { battleLayoutProblems, initiative, losing, territoryRowProblems, withBattleChecks } from '../../../runner/__tests__/battleChecks';
import { learnerChooses, playLesson, type PlayOptions } from '../../../runner/__tests__/playLesson';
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

/** Each side's numbers added up, as the foot of the battle zone shows them: the learner's, then the opponent's. */
function totals(model: TableModel): string {
  const side = (seat: Seat) => {
    const inBattle = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === seat);
    const sum = (key: 'strength' | 'toughness') => inBattle.reduce((n, c) => n + Number(c.def[key]), 0);
    return `${sum('strength')}/${sum('toughness')}`;
  };
  return `${side(LEARNER)} v ${side(OPPONENT)}`;
}

/** The steps the learner saw, in order, each once. */
const shown = (trace: RunnerOutput[]) => trace.map((t) => t.stepId).filter((id, i, all) => id !== all[i - 1]);

const PHARAOH = 'Pharaoh, Hard Hearted';
const PROTECTED = { loneHeroProtected: [PHARAOH] };
const PRISONER = 'Lost Soul "Prisoner" [Isaiah 42:7]';
const CAPTIVE = 'Lost Soul "Captive" [II Timothy 2:26]';
const LOST_BOY = 'Lost Soul "Lost Boy" [Ezekiel 34:12]';
const SHEPHERDS = 'Lost Soul "Shepherds" [I Samuel 25:7]';
const WIDOW = 'Lost Soul "Widow" [I Kings 17:12]';
const SHUT_DOOR = 'Lost Soul "Shut Door" [Luke 13:25]';
const LEARNER_DECK_LEFT = ['Abishai', 'Five Smooth Stones', 'Shields of Gold', 'Hushai', 'Eleazar', 'Benaiah'];
const OPPONENT_DECK_LEFT = [WIDOW, 'Moses', SHUT_DOOR, 'Philistine Charioteers', "Ishbibenob's Sword", 'Christian Martyr', 'Joshua', 'Zipporah'];

type Block = 'big' | 'small' | 'none';

interface Plan {
  name: string;
  /** The Hero who attacks on turn 1. */
  attacker: 'Joab' | 'Sibbechai';
  choose: PlayOptions['choose'];
  /** Royal Parade first, at the enhancement choice: the catch. */
  royalParadeFirst?: true;
  block: Block;
}

const PLANS: Plan[] = [
  {
    name: 'Joab from the hand, Loyalty of Jonathan, and the big blocker',
    attacker: 'Joab',
    choose: {
      // Straight on to Battle: both Heroes stay in hand.
      't1-to-battle': { control: 'phase-bar' },
      't1-attack': { card: mine('Joab'), to: myBattle },
      't1-enhance': { card: mine('Loyalty of Jonathan'), to: myBattle },
      't2-blocker': { card: mine('Prison Keepers'), to: myBattle },
    },
    block: 'big',
  },
  {
    // Both Heroes go in the territory first (the test learner's first moves).
    name: 'Sibbechai from the territory, Royal Parade caught and taken back, then Loyalty, and the small blocker',
    attacker: 'Sibbechai',
    choose: {
      't1-attack': { card: mine('Sibbechai'), to: myBattle },
      't1-enhance': { card: mine('Loyalty of Jonathan'), to: myBattle },
      't2-blocker': { card: mine('Roman Spearman'), to: myBattle },
    },
    royalParadeFirst: true,
    block: 'small',
  },
  {
    name: 'Joab from the territory, Loyalty of Jonathan, and no block',
    attacker: 'Joab',
    choose: { 't2-blocker': { control: 'battle-lost' } },
    block: 'none',
  },
];

const T1 = ['welcome', 't1-upkeep', 't1-preparation', 't1-territory', 't1-to-battle', 't1-attack', 't1-block', 't1-pharaoh'];
/** The immune line: only when Sibbechai is the one in battle. */
const IMMUNE = ['t1-sibbechai'];
const IMMUNE_LINE = "Sibbechai's immune to giants. Immune means the same as protected, but Pharaoh isn't a giant.";
const CHOICE = ['t1-enhance'];
const CATCH = ['t1-catch-line', 't1-catch-back', 't1-enhance'];
const T1_END = ['t1-band', 't1-band-numbers', 't1-win', 't1-soul', 't1-end-turn'];
const T2 = ['t2-prepares', 't2-attack', 't2-blocker'];
const T2_ROUTES: Record<Block, string[]> = {
  big: ['t2-big-pass'],
  small: ['t2-small-discard', 't2-small-lost', 't2-small-soul', 't2-small-held'],
  none: ['t2-none-soul', 't2-none-held'],
};

/** Royal Parade put into battle at the enhancement choice, the first time it is reached. */
const royalParadeFirst = (model: TableModel): PlayOptions['fumble'] => async (o) => {
  if (o.stepId === 't1-enhance') await learnerChooses(model, o.gate, { card: mine('Royal Parade'), to: myBattle }, o.stepId);
};

async function play(plan: Plan, more: Partial<PlayOptions> = {}) {
  const checks = withBattleChecks(lesson, createTableModel(lesson), PROTECTED);
  const { model } = checks;
  const seen = new Set<string>();
  const hands = new Map<string, [number, number]>();
  let caught = false;
  let afterCatch: { royalParade: string; battle: string; inBattle: string[] } | null = null;

  const result = await playLesson(lesson, model, {
    choose: plan.choose,
    fumble: plan.royalParadeFirst ? royalParadeFirst(model) : undefined,
    ...more,
    onOutput: (o) => {
      checks.see(o);
      // The card preview never shows a card the learner cannot see.
      const preview = o.tutor?.preview;
      if (preview) {
        const shownCard = at(model, preview);
        expect(shownCard, `${o.stepId}: ${preview.name}`).toBeDefined();
        expect(shownCard.zone, `${o.stepId}: ${preview.name}`).not.toBe('deck');
        if (shownCard.ownerSeat === OPPONENT) expect(shownCard.zone, `${o.stepId}: ${preview.name}`).not.toBe('hand');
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
      // Neither seat holds a Dominant but the learner's Son of God.
      expect(held(model, OPPONENT, 'Dominant'), o.stepId ?? '').toEqual([]);
      expect(held(model, LEARNER, 'Dominant'), o.stepId ?? '').toEqual(['Son of God']);

      if (o.stepId === 't1-catch-back') caught = true;
      if (caught && !afterCatch && o.stepId === 't1-enhance' && o.status === 'do' && o.next.kind === 'wait') {
        afterCatch = {
          royalParade: at(model, mine('Royal Parade')).zone,
          battle: model.snapshot().battleState,
          inBattle: model.cards().filter((c) => c.zone === 'battle').map((c) => c.def.name).sort(),
        };
      }

      if (o.stepId === null || seen.has(o.stepId)) return;
      seen.add(o.stepId);
      const id = o.stepId;

      // What BaboonyTim says has to be true of the table at that moment.
      if (id === 'welcome') {
        expect(hand(model, LEARNER)).toHaveLength(8);
        expect(hand(model, OPPONENT)).toHaveLength(8);
        expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([PRISONER, CAPTIVE]);
        expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([LOST_BOY]);
        expect(held(model, LEARNER, 'GE')).toEqual(['Loyalty of Jonathan', 'Royal Parade']);
        expect(held(model, LEARNER, 'Evil Character')).toEqual(['Prison Keepers', 'Roman Spearman']);
        // Turn 1: Pharaoh is their only Evil Character, and they hold no evil enhancement.
        expect(held(model, OPPONENT, 'Evil Character')).toEqual([PHARAOH]);
        expect(held(model, OPPONENT, 'EE')).toEqual([]);
        expect(namesIn(model, 'territory', OPPONENT)).toEqual([]);
      }
      if (id === 't1-sibbechai') {
        // "Sibbechai's immune": said with him in battle, against Pharaoh, alone.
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
        hands.set('t1', [hand(model, LEARNER).length, hand(model, OPPONENT).length]);
      }
      if (id === 't2-attack') {
        // Turn 2: the Heroes they put down, a soul to rescue, and what they hold.
        expect(namesIn(model, 'territory', OPPONENT)).toEqual(['Aaron', 'Bezalel']);
        expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([SHEPHERDS]);
        expect(held(model, OPPONENT, 'Evil Character')).toEqual(['Egyptian Charioteers']);
        expect(held(model, OPPONENT, 'EE')).toEqual(['Make Bricks']);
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
        expect(8 + 3).toBeLessThan(12);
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
      if (id === 't2-end') hands.set('t2', [hand(model, LEARNER).length, hand(model, OPPONENT).length]);
    },
  });
  return { ...result, checks, model, hands, afterCatch: afterCatch as typeof afterCatch };
}

describe('Protect lesson: the whole script, turns 1 and 2', () => {
  for (const plan of PLANS) {
    it(`plays through: ${plan.name}`, async () => {
      const { out, trace, checks, model, hands, afterCatch } = await play(plan);

      expect(checks.problems).toEqual([]);
      expect(out.status).toBe('complete');
      const sibbechaiAttacks = plan.attacker === 'Sibbechai';
      expect(out.progress.routes).toEqual({ 't1-immune': sibbechaiAttacks ? 'sibbechai' : 'main', 't1-catch': 'main', 't2-block': plan.block });
      expect(shown(trace)).toEqual([
        ...T1, ...(sibbechaiAttacks ? IMMUNE : []), ...CHOICE, ...(plan.royalParadeFirst ? CATCH : []),
        ...T1_END, ...T2, ...T2_ROUTES[plan.block], 't2-end', 'done',
      ]);
      // The immune line is heard once with Sibbechai attacking, and never with Joab.
      const immuneLines = trace.filter((t) => t.tutor?.text === IMMUNE_LINE && t.stepId === 't1-sibbechai');
      expect(immuneLines.length > 0).toBe(sibbechaiAttacks);
      expect(trace.some((t) => /immune|giant/i.test(t.tutor?.text ?? '') && t.stepId !== 't1-sibbechai')).toBe(false);
      // Nothing needed putting right but the cards the catch takes back.
      expect(trace.filter((t) => t.next.kind === 'repair' && t.stepId !== 't1-catch-back')).toEqual([]);
      expect(trace.some((t) => t.next.kind === 'repair')).toBe(!!plan.royalParadeFirst);

      // The learner has 1 soul after turn 1; they have 0 or 1, by the block.
      expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(1);
      expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(plan.block === 'big' ? 0 : 1);
      expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(plan.block === 'big' ? 2 : 1);

      // Hands at the end of each turn: eight or fewer, both seats.
      expect(hands.get('t1')).toEqual([5, 7]);
      expect(hands.get('t2')).toEqual([plan.block === 'none' ? 5 : 4, 7]);

      // Pharaoh beaten by the numbers once the band was in, and the small blocker by Caleb's.
      expect(checks.defeated).toEqual(plan.block === 'small' ? [PHARAOH, 'Roman Spearman'] : [PHARAOH]);
      expect(checks.byAbility).toEqual([]);

      // Their Heroes in a row: the two they put down, and Caleb home again.
      expect(namesIn(model, 'territory', OPPONENT)).toEqual(['Aaron', 'Bezalel', 'Caleb']);
      const blockers = namesIn(model, 'territory', LEARNER).filter((n) => n !== 'Joab' && n !== 'Sibbechai');
      expect(blockers).toEqual(plan.block === 'big' ? ['Prison Keepers'] : []);
      if (plan.block === 'small') expect(namesIn(model, 'discard', LEARNER)).toContain('Roman Spearman');

      // After the catch: only Royal Parade went back, and the battle stayed open.
      if (plan.royalParadeFirst) {
        expect(afterCatch).toEqual({ royalParade: 'hand', battle: 'active', inBattle: [PHARAOH, 'Sibbechai'].sort() });
      } else {
        expect(afterCatch).toBeNull();
      }

      // Turn 3 has begun: the learner drew Bravery of David and the two Herods.
      expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, battleState: '' });
      expect(hand(model, LEARNER).map((c) => c.def.name)).toEqual(expect.arrayContaining(['Bravery of David', 'Herod Archelaus', 'Herod Agrippa']));
      expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
      expect(namesIn(model, 'deck', OPPONENT)).toEqual(OPPONENT_DECK_LEFT);
    });
  }

  it('lays every battle and territory out in order when the learner lets go of each card by hand', async () => {
    for (const plan of PLANS) {
      const model = createTableModel(lesson);
      const untidy: string[] = [];
      const { out } = await playLesson(lesson, model, {
        byHand: true,
        choose: plan.choose,
        fumble: plan.royalParadeFirst ? royalParadeFirst(model) : undefined,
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

  // The learner moves the bar on their own turn; the script moves theirs.
  it('keeps the turn bar on the phase each part of the turn is in', async () => {
    const model = createTableModel(lesson);
    const phaseAt = new Map<string, string>();
    await playLesson(lesson, model, {
      choose: PLANS[0].choose,
      onOutput: (o) => {
        if (o.stepId && o.next.kind === 'wait' && !phaseAt.has(o.stepId)) phaseAt.set(o.stepId, model.snapshot().phase);
      },
    });
    expect(Object.fromEntries(['welcome', 't1-upkeep', 't1-preparation', 't1-to-battle', 't1-attack', 't1-enhance', 't1-end-turn', 't2-prepares', 't2-blocker', 't2-end'].map((id) => [id, phaseAt.get(id)]))).toEqual({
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
    });
  });

  it('still finishes when the learner draws a stray card before every step', async () => {
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model, {
      choose: PLANS[0].choose,
      fumble: (o) => {
        expect(namesIn(model, 'deck', LEARNER), o.stepId ?? '').toEqual(expectedDeck(lesson, o.progress.stepIndex, LEARNER, o.progress.routes));
        model.draw(LEARNER, 1);
      },
    });
    expect(out.status).toBe('complete');
    expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
  });
});

describe('Protect lesson: what BaboonyTim says to a wrong move', () => {
  class Stop extends Error {}

  /** Plays to `stepId`, with its gate open, on `plan`'s choices up to there. */
  async function reachedAt(stepId: string, plan: Plan = PLANS[0]) {
    const model = createTableModel(lesson);
    let reached: RunnerOutput | null = null;
    // The keys after the stop are never reached: only the ones before it go in.
    const order = lesson.steps.map((s) => s.id);
    const choose = Object.fromEntries(Object.entries(plan.choose ?? {}).filter(([id]) => order.indexOf(id) < order.indexOf(stepId)));
    await playLesson(lesson, model, {
      choose,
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
    const said = (cardName?: string, reason?: Parameters<typeof noteMiss>[2]) => {
      const cardId = cardName ? at(model, mine(cardName)).id : undefined;
      return runLesson(lesson, noteMiss(out.progress, cardId, reason), model.snapshot()).tutor!.text;
    };
    return { model, out, said };
  }

  it('opens the phase bar one phase at a time, and says why a wrong phase is refused', async () => {
    const upkeep = await reachedAt('t1-upkeep');
    expect(upkeep.out.gate.phases).toEqual(['upkeep']);
    expect(upkeep.said(undefined, 'phase-skip')).toBe('One phase at a time. Next is Upkeep.');
    const preparation = await reachedAt('t1-preparation');
    expect(preparation.said(undefined, 'phase-back')).toBe('A turn only moves forward.');
    const enhance = await reachedAt('t1-enhance');
    expect(enhance.out.gate.phases).toBeUndefined();
    expect(enhance.said(undefined, 'phase-not-now')).toBe('Finish the battle first.');
  });

  it('lets Heroes go in the territory in Preparation, and answers a try at anything else', async () => {
    const { out, said } = await reachedAt('t1-to-battle');
    expect(out.gate.phases).toEqual(['battle']);
    expect(out.gate.moves.map((m) => [m.cardName, m.to.map((z) => z.zone)])).toEqual([['Joab', ['territory']], ['Sibbechai', ['territory']]]);
    expect(said('Joab')).toBe('Attacks happen in the Battle Phase, so go on to Battle first.');
    expect(said('Prison Keepers')).toBe("Keep Evil Characters in your hand, where they can't see them coming.");
  });

  it('answers an Evil Character or Son of God tried as an attacker, and a second Hero with no band', async () => {
    const attack = await reachedAt('t1-attack');
    expect(attack.said('Roman Spearman')).toBe('Heroes attack. Evil Characters block.');
    expect(attack.said('Son of God')).toBe('Keep Son of God for your winning soul.');
    const enhance = await reachedAt('t1-enhance');
    expect(enhance.out.gate.moves.map((m) => m.cardName)).toEqual(['Loyalty of Jonathan', 'Royal Parade']);
    expect(enhance.said('Sibbechai')).toBe('A second Hero needs a band ability to join. Read your cards.');
  });

  it('answers a good enhancement on a blocker, a Hero as a blocker, and a second blocker, on their turn', async () => {
    const block = await reachedAt('t2-blocker');
    expect(block.out.gate.moves.map((m) => m.cardName)).toEqual(['Prison Keepers', 'Roman Spearman']);
    expect(block.out.gate.controls).toEqual(['battle-lost']);
    expect(block.said('Royal Parade')).toBe("An Evil Character can't use a good enhancement.");
    expect(block.said('Joab')).toBe('Heroes attack. Evil Characters block.');
    expect(block.said('Son of God')).toBe('Keep Son of God for your winning soul.');
    const small = await reachedAt('t2-small-discard', PLANS[1]);
    expect(small.said('Prison Keepers')).toBe('A second blocker needs a band ability to join.');
  });
});
