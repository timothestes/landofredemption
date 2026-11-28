// Plays the band-and-negate lesson from the deal to the completion screen
// against the in-memory table model, doing each thing Tim asks for and letting
// the script play the opponent and act out the abilities. This is the test
// that catches a deck order that does not match the steps, and a line of
// Tim's that the table does not bear out.

import { describe, expect, it } from 'vitest';
import { expectedDeck, findCard, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { createTableModel, type TableModel } from '../../../runner/tableModel';
import { initiative, losing, withBattleChecks } from '../../../runner/__tests__/battleChecks';
import { playLesson } from '../../../runner/__tests__/playLesson';
import type { CardRef, Seat } from '../../types';
import { bandAndNegateLesson as lesson } from '../lesson';

const LEARNER: Seat = lesson.learnerSeat;
const OPPONENT: Seat = LEARNER === 0 ? 1 : 0;

const mine = (name: string): CardRef => ({ seat: LEARNER, name });
const theirs = (name: string): CardRef => ({ seat: OPPONENT, name });

const namesIn = (model: TableModel, zone: string, seat: Seat) =>
  model.cards().filter((c) => c.zone === zone && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);
const hand = (model: TableModel, seat: Seat) => model.cards().filter((c) => c.zone === 'hand' && c.ownerSeat === seat);
const held = (model: TableModel, seat: Seat, type: string) => hand(model, seat).filter((c) => c.def.type === type).map((c) => c.def.name);
const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;

/** Where a card lies in a territory, in its owner's own coordinates. */
const spot = (model: TableModel, ref: CardRef) => [at(model, ref).posX, at(model, ref).posY];

/** Each side's numbers added up, as the foot of the battle zone shows them: the learner's, then the opponent's. */
function totals(model: TableModel): string {
  const side = (seat: Seat) => {
    const inBattle = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === seat);
    const sum = (key: 'strength' | 'toughness') => inBattle.reduce((n, c) => n + Number(c.def[key]), 0);
    return `${sum('strength')}/${sum('toughness')}`;
  };
  return `${side(LEARNER)} v ${side(OPPONENT)}`;
}

/** What the table's banner works out when nobody is losing and `lastPlay` put the last card in. */
const stalemateFor = (seat: Seat) => ({ kind: 'initiative', seat: String(seat), reason: 'stalemate' });

const LEARNER_DECK_LEFT = ['Egyptian Soothsayers', "Samson's Strength", 'Honey from a Lion', 'Lost Soul "Captive" [II Timothy 2:26]'];
const OPPONENT_DECK_LEFT = ['Lost Soul "Shepherds" [I Samuel 25:7]', 'Elhanan', 'Come and Fight', 'No Blacksmiths in Israel'];

/** Samson's place in the Heroes' row, where he and the weapon he carries come home to. */
const SAMSON_HOME = [0.12, 0.05];

describe('band-and-negate lesson: the whole script', () => {
  it('reaches the completion screen with four souls rescued', async () => {
    const { model, see, defeated, byAbility, problems } = withBattleChecks(lesson, createTableModel(lesson));
    const seenAt = new Map<string, RunnerOutput>();
    const handAtTurnEnd: number[] = [];
    const opponentHandAtTurnEnd: number[] = [];
    const bannerAt = new Map<string, Set<string | null>>();
    let mostOnOneSide = 0;
    let samsonHome: { posX: number | null; posY: number | null } | null = null;

    const { out, trace } = await playLesson(lesson, model, {
      onOutput: (o) => {
        see(o);
        // The card preview never shows a card the learner cannot see: not one
        // in a deck, and not one in the opponent's hand.
        const preview = o.tutor?.preview;
        if (preview) {
          const shown = at(model, preview);
          expect(shown.zone, `${o.stepId}: ${preview.name}`).not.toBe('deck');
          if (shown.ownerSeat === OPPONENT) expect(shown.zone, `${o.stepId}: ${preview.name}`).not.toBe('hand');
        }
        // Tim points at the battle totals only while they are drawn.
        if (o.highlight?.kind === 'battleTotals') {
          expect(model.snapshot().battleState, o.stepId ?? '').toBe('active');
          expect(model.cards().some((c) => c.zone === 'battle'), o.stepId ?? '').toBe(true);
        }
        // He points at the banner over a battle only while a battle is open.
        if (o.highlight?.kind === 'battleBanner') expect(model.snapshot().battleState, o.stepId ?? '').toBe('active');
        if (o.stepId) bannerAt.set(o.stepId, new Set([...(bannerAt.get(o.stepId) ?? []), o.banner]));
        for (const seat of [LEARNER, OPPONENT]) {
          // A weapon tucked behind its warrior takes no place of its own.
          const side = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === seat && c.attachedTo === '');
          mostOnOneSide = Math.max(mostOnOneSide, side.length);
        }

        if (o.stepId === null || seenAt.has(o.stepId)) return;
        seenAt.set(o.stepId, o);

        // What Tim says has to be true of the table at that moment.
        if (o.stepId === 'welcome') {
          expect(hand(model, LEARNER)).toHaveLength(8);
          expect(hand(model, OPPONENT)).toHaveLength(8);
        }
        if (o.stepId === 'place-friend') {
          // "Put Samson in your territory": he is in the hand, and nothing is out yet.
          expect(namesIn(model, 'hand', LEARNER)).toContain('Samson');
          expect(namesIn(model, 'territory', LEARNER)).toEqual([]);
        }
        if (o.stepId === 'attack-band') {
          // Deborah "straight from your hand", Samson "from your territory".
          expect(namesIn(model, 'hand', LEARNER)).toContain('Deborah the Judge');
          expect(namesIn(model, 'territory', LEARNER)).toEqual(['Samson']);
          // Goliath then blocks "straight from their hand".
          expect(namesIn(model, 'hand', OPPONENT)).toContain('Goliath');
        }
        if (o.stepId === 'band-total') expect(totals(model)).toBe('14/14 v 0/0');
        if (o.stepId === 'numbers-band') {
          expect(totals(model)).toBe('14/14 v 12/12');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          // "This block does not make a lot of sense": Goliath is losing, and
          // "your opponent holds nothing to help him", of either kind.
          expect(held(model, OPPONENT, 'EE')).toEqual([]);
          expect(held(model, OPPONENT, 'GE')).toEqual([]);
          expect(held(model, OPPONENT, 'Dominant')).toEqual([]);
        }
        if (o.stepId === 'opp-prepares') {
          // Abishai attacks "from their hand".
          expect(namesIn(model, 'hand', OPPONENT)).toContain('Abishai');
        }
        if (o.stepId === 'read-band-block') {
          // Both blockers come "straight from your hand".
          expect(namesIn(model, 'hand', LEARNER)).toEqual(expect.arrayContaining(['Egyptian Archer', 'Egyptian Charioteers']));
          // No Evil Character the learner has stops Abishai (8 / 8) alone, so the band is the answer.
          const evil = model.cards().filter((c) => c.ownerSeat === LEARNER && c.def.type === 'Evil Character' && (c.zone === 'hand' || c.zone === 'territory'));
          expect(evil.length).toBeGreaterThan(1);
          for (const c of evil) expect(Number(c.def.strength) >= 8 && Number(c.def.toughness) > 8, c.def.name).toBe(false);
        }
        if (o.stepId === 'numbers-band-block') {
          expect(totals(model)).toBe('9/13 v 8/8');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          // Abishai gets no help, and "no weapon is in this battle".
          expect(held(model, OPPONENT, 'GE')).toEqual([]);
          expect(namesIn(model, 'battle', LEARNER).sort()).toEqual(['Egyptian Archer', 'Egyptian Charioteers']);
          expect(namesIn(model, 'battle', OPPONENT)).toEqual(['Abishai']);
        }
        if (o.stepId === 'turn-3') {
          // "These are the three cards you drew": ringed, and in the hand.
          expect(hand(model, LEARNER)).toHaveLength(7);
          expect(o.highlight).toEqual({
            kind: 'cards',
            cardIds: ['Strength', 'Tall Egyptian', 'Eli'].map((name) => at(model, mine(name)).id),
          });
          expect(namesIn(model, 'hand', LEARNER).slice(-3)).toEqual(['Strength', 'Tall Egyptian', 'Eli']);
          // Both territories are in rows: Heroes on top, the blockers under them.
          expect(spot(model, mine('Deborah the Judge'))).toEqual([0.03, 0.05]);
          expect(spot(model, mine('Samson'))).toEqual([0.12, 0.05]);
          expect(spot(model, mine('Egyptian Archer'))).toEqual([0.33, 0.45]);
          expect(spot(model, mine('Egyptian Charioteers'))).toEqual([0.42, 0.45]);
          // Their Heroes are in the row by the battle zone, as the learner's are.
          expect(spot(model, theirs('Joab'))).toEqual([0.34, 0.05]);
          expect(spot(model, theirs('Hushai'))).toEqual([0.42, 0.05]);
        }
        if (o.stepId === 'attack-again') {
          // Both from the territory this time, and the Giant from their hand.
          expect(namesIn(model, 'territory', LEARNER)).toEqual(expect.arrayContaining(['Deborah the Judge', 'Samson']));
          expect(namesIn(model, 'hand', OPPONENT)).toContain('The Twelve-Fingered Giant');
          const samson = at(model, mine('Samson'));
          samsonHome = { posX: samson.posX, posY: samson.posY };
        }
        if (o.stepId === 'read-negate') expect(totals(model)).toBe('14/14 v 6/12');
        if (o.stepId === 'negated-stays') {
          // The band is undone: Samson is back on the spot he left, and
          // Deborah is stamped and still fighting.
          expect(at(model, mine('Samson'))).toMatchObject({ zone: 'territory', ownerSeat: LEARNER, ...samsonHome });
          expect(spot(model, mine('Samson'))).toEqual([0.12, 0.05]);
          expect(at(model, mine('Deborah the Judge'))).toMatchObject({ zone: 'battle', note: 'Negated' });
          expect(totals(model)).toBe('4/4 v 6/12');
          expect(initiative(model)).toEqual(losing(LEARNER));
          // Strength is the only card that helps, and there is no Dagger to end the battle with.
          expect(held(model, LEARNER, 'GE')).toEqual(['Strength']);
        }
        if (o.stepId === 'stalemate') {
          expect(totals(model)).toBe('8/8 v 6/12');
          // "You played Strength, so they may."
          expect(initiative(model, LEARNER)).toEqual(stalemateFor(OPPONENT));
        }
        if (o.stepId === 'opp-passes') {
          // "They have nothing to play."
          expect(held(model, OPPONENT, 'EE')).toEqual([]);
        }
        if (o.stepId === 'end-stalemate') {
          // "You hold no other enhancement."
          expect(held(model, LEARNER, 'GE')).toEqual([]);
          expect(held(model, LEARNER, 'EE')).toEqual([]);
          // The table's own banner would still name the opponent here.
          expect(initiative(model, LEARNER)).toEqual(stalemateFor(OPPONENT));
        }
        if (o.stepId === 'end-turn-3') {
          // "A stalemate rescues no one and discards no one", and the stamp is off.
          expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(1);
          expect(at(model, mine('Deborah the Judge'))).toMatchObject({ zone: 'territory', note: '' });
          expect(at(model, theirs('The Twelve-Fingered Giant')).zone).toBe('territory');
          expect(at(model, mine('Strength')).zone).toBe('discard');
        }
        if (o.stepId === 'read-fast' || o.stepId === 'block-fast') {
          // "Pharaoh's Horsemen are in your hand", and they block "straight from your hand".
          expect(namesIn(model, 'hand', LEARNER)).toContain("Pharaoh's Horsemen");
          expect(totals(model)).toBe('0/0 v 4/4');
        }
        if (o.stepId === 'use-ability') {
          // "They have the potential to beat Asahel": by the numbers they are doing so.
          expect(totals(model)).toBe('7/6 v 4/4');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          expect(held(model, OPPONENT, 'GE')).toEqual([]);
        }
        if (o.stepId === 'turn-5') {
          // "Three more cards", ringed.
          expect(o.highlight).toEqual({
            kind: 'cards',
            cardIds: ["Ehud's Dagger", "Gideon's 300", 'Pharaoh, Hard Hearted'].map((name) => at(model, mine(name)).id),
          });
          // "The Twelve-Fingered Giant is still over there": in their Evil
          // Characters' row, behind their Heroes' row and to one side of it.
          expect(at(model, theirs('The Twelve-Fingered Giant')).zone).toBe('territory');
          expect(spot(model, theirs('The Twelve-Fingered Giant'))).toEqual([0.52, 0.45]);
          expect(namesIn(model, 'territory', LEARNER)).toContain('Samson');
          // The Horsemen joined the blockers' row.
          expect(spot(model, mine("Pharaoh's Horsemen"))).toEqual([0.51, 0.45]);
        }
        if (o.stepId === 'attack-alone') {
          // Their pair then blocks "from their hand".
          expect(namesIn(model, 'hand', OPPONENT)).toEqual(expect.arrayContaining(['Philistine Archer', 'Philistine Charioteers']));
        }
        if (o.stepId === 'their-band') {
          expect(totals(model)).toBe('10/10 v 9/13');
          // "They played the last card, so you may play."
          expect(initiative(model, OPPONENT)).toEqual(stalemateFor(LEARNER));
        }
        if (o.stepId === 'read-weapon') {
          // The Dagger is the only card to play: a second 2 / 2 would win by the numbers.
          expect(held(model, LEARNER, 'GE')).toEqual(["Ehud's Dagger"]);
        }
        if (o.stepId === 'choose-target') {
          expect(totals(model)).toBe('12/10 v 9/13');
          // "Samson's 12 beats either of them alone."
          for (const left of ['Philistine Archer', 'Philistine Charioteers']) {
            const c = model.cards().find((x) => x.def.name === left)!;
            expect(12 >= Number(c.def.toughness) && Number(c.def.strength) < 10, left).toBe(true);
          }
          // By the numbers the opponent would be the one to play: the step says otherwise.
          expect(initiative(model, LEARNER)).toEqual(stalemateFor(OPPONENT));
          // The card the learner has to pick up is the one nearest the middle,
          // clear of the buttons over the outer part of the opponent's half.
          const [target, partner] = [at(model, theirs('Philistine Charioteers')), at(model, theirs('Philistine Archer'))];
          expect(target.posX as number).toBeLessThan(partner.posX as number);
          expect((partner.posX as number) - (target.posX as number)).toBeGreaterThanOrEqual(model.snapshot().battleCardRelW);
        }
        if (o.stepId === 'numbers-weapon') {
          expect(totals(model)).toBe('12/10 v 3/5');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          expect(at(model, theirs('Philistine Charioteers'))).toMatchObject({ zone: 'discard', ownerSeat: OPPONENT });
        }
        if (o.stepId === 'weapon-class') {
          // Said while the battle is open, with both cards in it and not yet attached.
          expect(at(model, mine("Ehud's Dagger"))).toMatchObject({ zone: 'battle', attachedTo: '' });
          expect(at(model, mine('Samson')).zone).toBe('battle');
        }
        if (o.stepId === 'win-2') {
          // "Your opponent is losing and has nothing to play."
          expect(held(model, OPPONENT, 'EE')).toEqual([]);
        }
        if (o.stepId === 'soul-2') {
          // The Dagger was put on Samson with the battle still open: tucked in at his place.
          expect(model.snapshot().battleState).toBe('awaiting-soul');
          expect(at(model, mine("Ehud's Dagger"))).toMatchObject({ zone: 'battle', attachedTo: at(model, mine('Samson')).id });
          expect(spot(model, mine("Ehud's Dagger"))).toEqual(spot(model, mine('Samson')));
        }
        if (o.stepId === 'hand-limit') {
          // "You hold nine cards", said in the discard phase.
          expect(hand(model, LEARNER)).toHaveLength(9);
          expect(model.snapshot().phase).toBe('discard');
          expect(namesIn(model, 'hand', LEARNER)).toContain('Gideon');
          // "Ehud's Dagger stays with Samson, not in the discard pile": it
          // went home with him, to his place in the Heroes' row.
          expect(at(model, mine("Ehud's Dagger"))).toMatchObject({ zone: 'territory', ownerSeat: LEARNER, attachedTo: at(model, mine('Samson')).id });
          expect(spot(model, mine('Samson'))).toEqual(SAMSON_HOME);
          expect(spot(model, mine("Ehud's Dagger"))).toEqual(SAMSON_HOME);
          expect(namesIn(model, 'discard', LEARNER)).toEqual(['Strength']);
        }
        if (o.stepId === 'end-turn-5') expect(hand(model, LEARNER)).toHaveLength(8);
        if (o.stepId === 'turn-7') {
          // The Governors are beside the Giant in their Evil Characters' row;
          // the learner drew the negate and Son of God.
          expect(at(model, theirs('Philistine Governors')).zone).toBe('territory');
          expect(spot(model, theirs('Philistine Governors'))).toEqual([0.61, 0.45]);
          expect(spot(model, mine('Gideon'))).toEqual([0.21, 0.05]);
          expect(o.highlight).toEqual({
            kind: 'cards',
            cardIds: ['The Sword of Gideon', 'Son of God', "Deborah's Palm Tree"].map((name) => at(model, mine(name)).id),
          });
          // "One more rescue and Son of God can win the game": two rescued,
          // and a soul will be left over there for it after the battle.
          expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(2);
          expect(namesIn(model, 'land-of-bondage', OPPONENT)).toHaveLength(2);
          // "Even though you could attack with any of your Heroes": three are out.
          const heroes = model.cards().filter((c) => c.zone === 'territory' && c.ownerSeat === LEARNER && c.def.type === 'Hero');
          expect(heroes.map((c) => c.def.name).sort()).toEqual(['Deborah the Judge', 'Gideon', 'Samson']);
        }
        if (o.stepId === 'weapon-again') {
          // One move, of Samson: the Dagger went into battle with him, still
          // attached, and its numbers count.
          expect(at(model, mine('Samson'))).toMatchObject({ zone: 'battle', originZone: 'territory' });
          expect(at(model, mine("Ehud's Dagger"))).toMatchObject({ zone: 'battle', attachedTo: at(model, mine('Samson')).id });
          expect(spot(model, mine("Ehud's Dagger"))).toEqual(spot(model, mine('Samson')));
          expect(totals(model)).toBe('12/10 v 0/0');
          // "Nobody has blocked yet."
          expect(namesIn(model, 'battle', OPPONENT)).toEqual([]);
          expect(initiative(model)).toEqual({ kind: 'waiting-blocker' });
          // "Any Evil Character in play": two are in their territory.
          const there = model.cards().filter((c) => c.zone === 'territory' && c.ownerSeat === OPPONENT && c.def.type === 'Evil Character');
          expect(there.map((c) => c.def.name).sort()).toEqual(['Philistine Governors', 'The Twelve-Fingered Giant']);
        }
        if (o.stepId === 'opp-blocks-last') {
          // The Giant went from their territory to their discard pile, and
          // the battle is still waiting for a blocker.
          expect(at(model, theirs('The Twelve-Fingered Giant'))).toMatchObject({ zone: 'discard', ownerSeat: OPPONENT });
          expect(at(model, theirs('Philistine Governors')).zone).toBe('territory');
          expect(namesIn(model, 'battle', OPPONENT)).toEqual([]);
        }
        if (o.stepId === 'opp-plays-sword') {
          // "At 2 / 4 they are losing, so the initiative is theirs."
          expect(totals(model)).toBe('12/10 v 2/4');
          expect(initiative(model)).toEqual(losing(OPPONENT));
        }
        if (o.stepId === 'one-chance') {
          expect(totals(model)).toBe('12/10 v 5/8');
          // "That would leave you with no Hero in battle": Samson is the only one.
          expect(namesIn(model, 'battle', LEARNER)).toEqual(['Samson', "Ehud's Dagger"]);
          // The numbers still have the opponent losing, which is why these steps have their own banner.
          expect(initiative(model)).toEqual(losing(OPPONENT));
          // Sword was their only black enhancement.
          expect(held(model, OPPONENT, 'EE')).toEqual([]);
        }
        if (o.stepId === 'negate-stays') {
          // Negated, still on the table, still counted; Samson never left.
          expect(at(model, theirs('Sword'))).toMatchObject({ zone: 'battle', note: 'Negated' });
          // The stamped card is the one nearest the middle, clear of the buttons.
          const [stamped, bearer] = [at(model, theirs('Sword')), at(model, theirs('Philistine Governors'))];
          expect(stamped.posX as number).toBeLessThan(bearer.posX as number);
          expect((bearer.posX as number) - (stamped.posX as number)).toBeGreaterThanOrEqual(model.snapshot().battleCardRelW);
          expect(at(model, mine('Samson')).zone).toBe('battle');
          // "Samson, with Ehud's Dagger and The Sword of Gideon, is 14 / 12."
          expect(totals(model)).toBe('14/12 v 5/8');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          // The Sword of Gideon is beside Samson, not attached: he carries one weapon already.
          expect(at(model, mine('The Sword of Gideon'))).toMatchObject({ zone: 'battle', attachedTo: '' });
        }
        if (o.stepId === 'one-weapon') {
          // "Samson went home with Ehud's Dagger again ... The Sword of Gideon was discarded."
          expect(at(model, mine('Samson')).zone).toBe('territory');
          expect(spot(model, mine('Samson'))).toEqual(SAMSON_HOME);
          expect(at(model, mine("Ehud's Dagger"))).toMatchObject({ zone: 'territory', attachedTo: at(model, mine('Samson')).id });
          expect(spot(model, mine("Ehud's Dagger"))).toEqual(SAMSON_HOME);
          expect(at(model, mine('The Sword of Gideon')).zone).toBe('discard');
          expect(at(model, theirs('Sword')).zone).toBe('discard');
        }
        if (o.stepId === 'why-dominant') {
          // "Three souls rescued, and one to go", with Son of God still in the hand.
          expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(3);
          expect(namesIn(model, 'hand', LEARNER)).toContain('Son of God');
          // One soul is left over there for it.
          expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual(['Lost Soul "Captive" [II Timothy 2:26]']);
          expect(model.snapshot()).toMatchObject({ battleState: '', phase: 'discard', turnSeat: LEARNER });
        }
        if (o.stepId === 'outro') {
          // "Three souls in battle, and the fourth with Son of God", which is discarded.
          expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
          expect(at(model, mine('Son of God')).zone).toBe('discard');
        }

        // A hand is eight or fewer when its owner's turn ends.
        const step = lesson.steps.find((s) => s.id === o.stepId)!;
        const endsLearnerTurn = step.kind === 'do' && (step.allow.controls ?? []).includes('end-turn');
        if (endsLearnerTurn) handAtTurnEnd.push(hand(model, LEARNER).length);
        if (step.kind === 'opponent' && step.actions.some((a) => a.type === 'endTurn')) {
          // Read when the step begins. Only a card put in the territory changes the count after that.
          const stillToPlace = step.actions.filter((a) => a.type === 'playToTerritory').length;
          opponentHandAtTurnEnd.push(hand(model, OPPONENT).length - stillToPlace);
        }
      },
    });

    expect(problems).toEqual([]);
    expect(out.status).toBe('complete');
    expect(out.stepId).toBe('done');
    // The target is four, one short of the five that would end the game on the server.
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(0);
    expect(handAtTurnEnd).toEqual([6, 6, 8]);
    expect(opponentHandAtTurnEnd).toEqual([7, 8, 8]);
    // Two cards side by side is the most either half of the battle ever holds
    // (a weapon tucked behind its warrior is not beside him).
    expect(mostOnOneSide).toBe(2);

    // Every step was shown, in order: none was skipped because the table
    // already matched it, and none was reached out of turn.
    expect([...seenAt.keys()]).toEqual(lesson.steps.map((s) => s.id));
    // The script and the table never disagreed: nothing needed putting right.
    expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);

    // Every answer the runner gave for a step carried that step's banner line, and no other step had one.
    for (const step of lesson.steps) {
      expect([...bannerAt.get(step.id)!], step.id).toEqual([step.banner ?? null]);
    }

    // Five characters were beaten by the numbers, and two left a battle because a card said so.
    // (The Giant was never in the battle he was discarded during: he left their territory.)
    expect(defeated).toEqual(['Goliath', 'Abishai', 'Asahel', 'Philistine Archer', 'Philistine Governors']);
    expect(byAbility).toEqual(['Samson', 'Philistine Charioteers']);

    // Where everything ended up.
    expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([
      'Lost Soul "Widow" [I Kings 17:12]',
      'Lost Soul "Lost Boy" [Ezekiel 34:12]',
      'Lost Soul "Prisoner" [Isaiah 42:7]',
      'Lost Soul "Captive" [II Timothy 2:26]',
    ]);
    expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([]);
    expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(2);
    // The Dagger is still with Samson, in the territory.
    expect(namesIn(model, 'territory', LEARNER).sort()).toEqual([
      'Deborah the Judge', 'Egyptian Archer', 'Egyptian Charioteers', "Ehud's Dagger", 'Gideon', "Pharaoh's Horsemen", 'Samson',
    ]);
    expect(at(model, mine("Ehud's Dagger")).attachedTo).toBe(at(model, mine('Samson')).id);
    // The other enhancements went with their battles, and Son of God after it was played.
    expect(namesIn(model, 'discard', LEARNER).sort()).toEqual(['Son of God', 'Strength', 'The Sword of Gideon']);
    expect(namesIn(model, 'territory', OPPONENT).sort()).toEqual(['Hushai', 'Joab']);
    expect(namesIn(model, 'discard', OPPONENT).sort()).toEqual([
      'Abishai', 'Asahel', 'Goliath', 'Philistine Archer', 'Philistine Charioteers', 'Philistine Governors', 'Sword', 'The Twelve-Fingered Giant',
    ]);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
    expect(namesIn(model, 'deck', OPPONENT)).toEqual(OPPONENT_DECK_LEFT);
    // No stamp is left on anything.
    expect(model.snapshot().cards.filter((c) => c.note !== '')).toEqual([]);
    expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, battleState: '' });
  });

  it('deals the opening the first two turns need', () => {
    const model = createTableModel(lesson);
    expect(namesIn(model, 'hand', LEARNER)).toEqual([
      'Samson', 'Deborah the Judge', 'Egyptian Archer', 'Egyptian Charioteers', 'Gideon', 'Jephthah, the Rash', "Pharaoh's Horsemen", "Pharaoh's Butler",
    ]);
    expect(namesIn(model, 'hand', OPPONENT)).toEqual([
      'Goliath', 'Abishai', 'Joab', 'Hushai', 'Asahel', 'Eleazar', 'Benaiah', 'Servants of Achish',
    ]);
    expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(2);
    expect(namesIn(model, 'land-of-bondage', OPPONENT)).toHaveLength(2);
    expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, phase: 'draw', battleState: '' });
  });

  it('keeps the turn bar on the phase each part of the turn is in', async () => {
    const model = createTableModel(lesson);
    const phaseAt = new Map<string, string>();
    await playLesson(lesson, model, {
      onOutput: (o) => {
        // Read once the step is waiting on the learner, after any phase change.
        if (o.stepId && o.next.kind === 'wait' && !phaseAt.has(o.stepId)) phaseAt.set(o.stepId, model.snapshot().phase);
      },
    });
    expect(phaseAt.get('welcome')).toBe('draw');
    // Samson is put in the territory before the battle.
    expect(phaseAt.get('place-friend')).toBe('preparation');
    expect(phaseAt.get('attack-band')).toBe('battle');
    expect(phaseAt.get('band-friend')).toBe('battle');
    // The server moves on to discard when a battle ends in the battle phase.
    expect(phaseAt.get('end-turn-1')).toBe('discard');
    expect(phaseAt.get('block-band')).toBe('battle');
    expect(phaseAt.get('turn-3')).toBe('draw');
    expect(phaseAt.get('play-strength')).toBe('battle');
    expect(phaseAt.get('end-stalemate')).toBe('battle');
    // A stalemate ended by End Battle moves on to discard as well.
    expect(phaseAt.get('end-turn-3')).toBe('discard');
    expect(phaseAt.get('use-ability')).toBe('battle');
    expect(phaseAt.get('turn-5')).toBe('draw');
    expect(phaseAt.get('discard-target')).toBe('battle');
    // The hand limit is a rule of the discard phase.
    expect(phaseAt.get('hand-limit')).toBe('discard');
    expect(phaseAt.get('place-for-limit')).toBe('discard');
    expect(phaseAt.get('turn-7')).toBe('draw');
    // The Dagger's second use is in the battle phase, before any block.
    expect(phaseAt.get('weapon-again')).toBe('battle');
    expect(phaseAt.get('discard-again')).toBe('battle');
    expect(phaseAt.get('play-negate')).toBe('battle');
    // Son of God is played after the battle, as in the first lesson.
    expect(phaseAt.get('play-son-of-god')).toBe('discard');
    expect(phaseAt.get('take-soul')).toBe('discard');
  });

  it('moves on whichever discard pile the learner puts each of the Dagger\'s targets on', async () => {
    const targets = [['discard-target', 'Philistine Charioteers'], ['discard-again', 'The Twelve-Fingered Giant']];
    for (const pile of [OPPONENT, LEARNER]) {
      const { model, see, byAbility, problems } = withBattleChecks(lesson, createTableModel(lesson));
      const done: string[] = [];
      const { out } = await playLesson(lesson, model, {
        onOutput: see,
        fumble: async (o) => {
          // Not a fumble here: the learner's own move, made on the pile under test.
          const target = targets.find(([id]) => id === o.stepId);
          if (!target || done.includes(target[0])) return;
          done.push(target[0]);
          await model.moveCard(at(model, theirs(target[1])).id, 'discard', '', '', pile);
        },
      });
      expect(done).toEqual(['discard-target', 'discard-again']);
      expect(problems).toEqual([]);
      expect(out.status).toBe('complete');
      expect(byAbility).toEqual(['Samson', 'Philistine Charioteers']);
      for (const [, name] of targets) expect(at(model, theirs(name)), name).toMatchObject({ zone: 'discard', ownerSeat: OPPONENT });
    }
  });

  it('still finishes when the learner draws a stray card before every step', async () => {
    const model = createTableModel(lesson);
    let repairs = 0;
    const { out } = await playLesson(lesson, model, {
      fumble: (o) => {
        // Before every repair below, the deck is what the script says.
        expect(namesIn(model, 'deck', LEARNER), o.stepId ?? '').toEqual(expectedDeck(lesson, o.progress.stepIndex, LEARNER));
        model.draw(LEARNER, 1);
      },
      onOutput: (o) => {
        if (o.next.kind !== 'repair') return;
        repairs++;
        // Tim says the step's "not that one" line while the card goes back.
        const step = lesson.steps[o.progress.stepIndex];
        if (step.kind === 'do') expect(step.notThatOne).toContain(o.tutor!.text);
      },
    });
    expect(out.status).toBe('complete');
    // Every do step puts its stray card back, except the one where drawing is the move.
    expect(repairs).toBe(lesson.steps.filter((s) => s.kind === 'do' && !s.draws).length);
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
  });

  it('puts a card back when the learner draws one more than the Horsemen say', async () => {
    const model = createTableModel(lesson);
    let extraDrawn = false;
    const { out, trace } = await playLesson(lesson, model, {
      onOutput: (o) => {
        // Just after the ability step is done, one draw too many.
        if (o.stepId === 'opp-loses-2' && !extraDrawn) {
          extraDrawn = true;
          model.draw(LEARNER, 1);
        }
      },
    });
    expect(extraDrawn).toBe(true);
    expect(out.status).toBe('complete');
    expect(trace.filter((t) => t.next.kind === 'repair').length).toBeGreaterThan(0);
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
  });

  it('stops, rather than hangs, when the game server refuses a scripted move', async () => {
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model, {
      reducers: { ...model, setNote: () => Promise.reject(new Error('Card not in this game')) },
    });
    expect(out.status).toBe('stopped');
    expect(out.stepId).toBe('band-undone');
    expect(out.tutor!.text).toBe(lesson.stopped.text);
    expect(out.failure).toEqual({ action: 'setNote', reducer: 'setNote', message: 'Card not in this game' });
  });
});
