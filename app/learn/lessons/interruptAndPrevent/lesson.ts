// The third lesson: interrupt and prevent. A short game to four Lost Souls, as
// the first two are: three rescued in battle and the fourth with Son of God.
// Both decks in dealt order, eight-card opening hands, the steps, and
// everything BaboonyTim says. Design: docs/superpowers/specs/
// 2026-11-28-learn-lesson-3-design.md.
//
// His lines follow the first two lessons' rules: one or two short sentences
// (a card's own words, read out, count as one), the outcome and never the
// gesture, the whole instruction again in every "not that one" line, and a
// card shown in the preview whenever a line names one. He reads a card's
// ability aloud before it is used.
//
// The game, turn by turn (the learner's souls / the opponent's):
//   1  learner   Samson attacks; Goliath blocks. Prayer at Mizpeh goes in
//                first, so their Sword lands prevented: its numbers count,
//                its ability never starts. Strength wins it.             1 / 0
//   2  opponent  Benaiah attacks; Tall Egyptian blocks. Jashobeam's Spear
//                prevents the next evil card, but Make Bricks cannot be
//                prevented. They have Special Initiative and no answer, so
//                the learner opens Benaiah's card menu and puts him on the
//                bottom of their deck.
//   3  learner   Gideon attacks; The Twelve-Fingered Giant blocks. Ehud's
//                Dagger would discard him, so the opponent has Special
//                Initiative: Philistine Chariots pauses the Dagger, they
//                draw two and find nothing, and the Dagger finishes.     2 / 0
//   4  opponent  Asahel attacks; Cruel Taskmaster (cannot be interrupted)
//                blocks, and the learner takes the top two of their deck
//                with his card menu. Five Smooth Stones go after him.
//                Special Initiative: Egyptian Chariots pauses the Stones,
//                the learner draws Sword and, after the opponent's Special
//                Initiative, discards Asahel in the pause: with no
//                character to use them, the Stones never come back.
//   5  learner   Deborah attacks and bands Samson; Servants of Achish block
//                so that Displeased Philistines can bounce both Heroes.
//                The learner holds no answer.
//   6  opponent  David is given Shields of Gold; Jonathan (prevent Evil
//                Characters, cannot be interrupted) attacks and bands him.
//                No block pays, so the learner lets them through.       2 / 1
//   7  learner   Samson is given Jawbone of a Donkey, attacks, and its
//                negate takes Philistine Raiders in their territory ahead
//                of time; the learner marks it with the card menu. Raiders
//                blocks with its ability never starting.                 3 / 1
//                Son of God, which cannot be negated, rescues the fourth. 4 / 1
//
// Every new idea comes round more than once. Prevent: done by the learner,
// then to the learner. Interrupt: done to the learner (the paused card comes
// back), then by the learner (the paused card is got rid of in the pause), and
// once more by the opponent's bounce. Cannot be prevented (turn 2), cannot be
// interrupted (turns 4 and 6), cannot be negated (Son of God). The card menu:
// Bottom of Deck on turn 2, Cruel Taskmaster's ability on turn 4, "Negated"
// on turn 7. Special Initiative always comes before the card it would save
// goes, and only an enhancement can be played in it.
//
// The rules, checked against the official rules (REG 11.1, page numbers as
// printed on the pages):
//   - Prevent: "A prevent effect stops an ability, or effects of the ability,
//     from activating or reactivating"; it is ongoing, and one with a limited
//     number of targets lasts until it reaches its limit or the phase ends
//     (Prevent, p. 64).
//   - Interrupt: it "temporarily undoes and suspends" the abilities it
//     interrupts while its paired effects activate; then they "attempt to
//     reactivate", unless negated, prevented or redirected meanwhile, or the
//     card left play, or an enhancement's character is no longer in battle
//     (Interrupt, p. 56). "Interrupt the battle" takes in the abilities on the
//     last card the opponent played in the battle.
//   - Negate made ahead of time: "A negate effect also prevents targeted
//     abilities from ever being able to activate ... A negate effect that
//     prevents uncompleted abilities from activating is ongoing, as a
//     prevent" (Negate, p. 58).
//   - Cannot be prevented: unaffected by a prevent or negate "activated before
//     the card ... is played". Cannot be interrupted: unaffected by an
//     interrupt or negate "activated after the card ... is played". Cannot be
//     negated: unaffected by any; "All abilities on Dominants are cannot be
//     negated" (Modifier Listing, p. 17-19). Both are timed from when the
//     card is played, and a character is played when it is put in battle
//     or a territory (Play, p. 116; Activate, p. 91): Raiders, negated by
//     the Jawbone before it blocked, would have been saved by "cannot be
//     prevented", not "cannot be interrupted" (the site owner, 2026-11-28).
//   - Special Initiative: when an opponent's ability would leave a player with
//     no character in battle, that player may play an enhancement that
//     interrupts or negates it; if the interrupt's paired effects do not stop
//     it, it completes (Special Initiative, p. 122).
//   - Bounce: "A bounce effect moves a card from the playing surface to its
//     owner's hand" (Bounce, p. 30).
//   - A weapon may be equipped to a warrior in the Preparation Phase, which
//     does not use it; its ability activates when the warrior enters battle
//     carrying it (Preparation Phase, p. 117; Weapon, p. 128; Used By, p. 127).
//
// Abilities are not carried out by the table. The learner or the script acts
// each one out with ordinary moves: a step marked `abilityEffect` is the
// script doing what a card says (a stamp, two cards drawn, the bounce, a
// weapon put on its warrior). A weapon that gets a stamp lies loose on its
// character, as any enhancement does, so the stamp shows. Any other weapon
// played on a warrior is put on him, as the second lesson does: it tucks in
// behind him, and his card stays clear for the learner to pick out.
//
// The table works the banner over a battle out from the numbers alone. Where
// a rule other than the numbers decides who may play, the step carries its
// own `banner`.

import {
  LINE_ICONS,
  type Bubble,
  type CardRef,
  type Lesson,
  type LessonCard,
  type LessonControl,
  type LessonTarget,
  type LessonZone,
  type Mood,
  type Seat,
} from '../types';
import {
  ABISHAI,
  COME_AND_FIGHT,
  CRUEL_TASKMASTER,
  DAVID,
  DEBORAH,
  DISPLEASED_PHILISTINES,
  EGYPTIAN_CHARIOTS,
  EGYPTIAN_SOOTHSAYERS,
  EGYPTIAN_WISE_MEN,
  EHUDS_DAGGER,
  ELEAZAR,
  ELHANAN,
  ELI,
  FIVE_SMOOTH_STONES,
  GIDEON,
  GOLIATH,
  HANNAH,
  HONEY_FROM_A_LION,
  HUSHAI,
  ISHBIBENOB,
  ASAHEL,
  BENAIAH,
  JASHOBEAMS_SPEAR,
  JAWBONE_OF_A_DONKEY,
  JEPHTHAH,
  JOAB,
  JONATHAN,
  LAHMI,
  LOST_SOUL_CAPTIVE,
  LOST_SOUL_LOST_BOY,
  LOST_SOUL_PRISONER,
  LOST_SOUL_SHEPHERDS,
  LOST_SOUL_SHUT_DOOR,
  LOST_SOUL_WIDOW,
  MAKE_BRICKS,
  NO_BLACKSMITHS,
  PHARAOHS_BUTLER,
  PHILISTINE_CHARIOTS,
  PHILISTINE_RAIDERS,
  PRAYER_AT_MIZPEH,
  SAMSON,
  SAMSONS_STRENGTH,
  SERVANTS_OF_ACHISH,
  SHIELDS_OF_GOLD,
  SIBBECHAI,
  SON_OF_GOD,
  STRENGTH,
  SWORD,
  TALL_EGYPTIAN,
  TWELVE_FINGERED_GIANT,
} from '../cards';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;

// ---------------------------------------------------------------------------
// The decks, top card first
// ---------------------------------------------------------------------------
// The deal is not shuffled. Lost Souls drawn on the way to a hand go to the
// Land of Bondage and are replaced. After the deal every line is one draw:
// three cards at the start of a turn (a soul on top of them is extra), or the
// two cards a Chariots card draws, or the two Taskmaster discards from their
// deck. There is no draw on the first turn.
//
// What each hand holds is what makes BaboonyTim's lines true, and the
// whole-script test checks each of these:
//   - Turn 1: the learner holds no Ehud's Dagger (it would discard Goliath
//     outright); Prayer at Mizpeh and Strength are its good enhancements.
//     Sword is the opponent's only black enhancement: Philistine Chariots
//     comes on turn 2.
//   - Turn 2: Make Bricks is the learner's only evil enhancement, and Tall
//     Egyptian its only blocker that beats 8 / 8. The opponent holds no good
//     enhancement left to answer Make Bricks with.
//   - Turn 3: Ehud's Dagger is the learner's only good enhancement. The two
//     cards Philistine Chariots draw are not Displeased Philistines (played
//     in the pause, it would bounce Gideon and the Dagger would never come
//     back), and the opponent holds no other black enhancement.
//   - Turn 4: the two cards Taskmaster takes are Come and Fight and No
//     Blacksmiths in Israel, so the opponent holds no black enhancement on
//     turn 7. After the Stones it holds no good enhancement.
//   - Turn 5: the learner holds no interrupt and no negate.
//   - Turn 6: nothing the learner has makes 11 strength, and nothing survives
//     18. It holds no evil enhancement. Egyptian Wise Men are in its hand.
//   - Turn 7: Philistine Raiders and Servants of Achish are the evil cards in
//     their territory; the opponent holds no black enhancement.
//   - Hands are eight or fewer at the end of each turn.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand.
  LOST_SOUL_PRISONER, LOST_SOUL_SHUT_DOOR,
  SAMSON, PRAYER_AT_MIZPEH, STRENGTH, TALL_EGYPTIAN, MAKE_BRICKS, GIDEON, DEBORAH, PHARAOHS_BUTLER,
  // Turn 3.
  EHUDS_DAGGER, CRUEL_TASKMASTER, EGYPTIAN_CHARIOTS,
  // Turn 4: the two cards Egyptian Chariots draw.
  SWORD, EGYPTIAN_WISE_MEN,
  // Turn 5.
  ELI, HANNAH, HONEY_FROM_A_LION,
  // Turn 7: the weapon Samson is given, and the Dominant that ends the game.
  JAWBONE_OF_A_DONKEY, SON_OF_GOD, JEPHTHAH,
  // Never drawn. They keep the deck from running out.
  EGYPTIAN_SOOTHSAYERS, SAMSONS_STRENGTH,
];

const OPPONENT_DECK: LessonCard[] = [
  LOST_SOUL_WIDOW, LOST_SOUL_LOST_BOY,
  GOLIATH, SWORD, BENAIAH, JASHOBEAMS_SPEAR, TWELVE_FINGERED_GIANT, DAVID, ASAHEL, SERVANTS_OF_ACHISH,
  // Turn 2: a soul, and the Chariots that interrupt on turn 3.
  LOST_SOUL_CAPTIVE,
  PHILISTINE_CHARIOTS, JOAB, HUSHAI,
  // Turn 3: the two cards Philistine Chariots draw.
  ELEAZAR, SIBBECHAI,
  // Turn 4: the fourth soul, the Stones and the bounce.
  LOST_SOUL_SHEPHERDS,
  FIVE_SMOOTH_STONES, DISPLEASED_PHILISTINES, ELHANAN,
  // Turn 4: the two cards Cruel Taskmaster sends to their discard pile.
  COME_AND_FIGHT, NO_BLACKSMITHS,
  // Turn 6.
  JONATHAN, SHIELDS_OF_GOLD, PHILISTINE_RAIDERS,
  // Never drawn.
  LAHMI, ISHBIBENOB, ABISHAI,
];

// ---------------------------------------------------------------------------
// Shorthand for the steps
// ---------------------------------------------------------------------------

const mine = (c: LessonCard): CardRef => ({ seat: LEARNER, name: c.name });
const theirs = (c: LessonCard): CardRef => ({ seat: OPPONENT, name: c.name });

const atCard = (card: CardRef): LessonTarget => ({ kind: 'card', card });
const atCards = (...cards: CardRef[]): LessonTarget => ({ kind: 'cards', cards });
const atZone = (zone: LessonZone, seat: Seat): LessonTarget => ({ kind: 'zone', zone, seat });
const atControl = (control: LessonControl): LessonTarget => ({ kind: 'control', control });
const atTotals: LessonTarget = { kind: 'battleTotals' };
const atBanner: LessonTarget = { kind: 'battleBanner' };

const tim = (mood: Mood, text: string, pointAt?: LessonTarget, preview?: CardRef): Bubble => ({ text, mood, pointAt, preview });

// The icons printed on the cards, drawn in the line where each is named.
const CROSS = LINE_ICONS.hero.char;
const DRAGON = LINE_ICONS.evilCharacter.char;
const GOOD_ENH = LINE_ICONS.goodEnhancement.char;
const EVIL_ENH = LINE_ICONS.evilEnhancement.char;
const WEAPON = LINE_ICONS.weapon.char;
const WARRIOR = LINE_ICONS.warrior.char;

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myDiscard = { zone: 'discard', seat: LEARNER } as const;
const myRedemption = { zone: 'land-of-redemption', seat: LEARNER } as const;
const theirBattleSide = { zone: 'battle', seat: OPPONENT } as const;
const theirTerritory = { zone: 'territory', seat: OPPONENT } as const;
const theirDiscard = { zone: 'discard', seat: OPPONENT } as const;
const theirBondage = { zone: 'land-of-bondage', seat: OPPONENT } as const;

const samson = mine(SAMSON);
const prayer = mine(PRAYER_AT_MIZPEH);
const strength = mine(STRENGTH);
const tallEgyptian = mine(TALL_EGYPTIAN);
const makeBricks = mine(MAKE_BRICKS);
const gideon = mine(GIDEON);
const deborah = mine(DEBORAH);
const dagger = mine(EHUDS_DAGGER);
const taskmaster = mine(CRUEL_TASKMASTER);
const egyptianChariots = mine(EGYPTIAN_CHARIOTS);
const mySword = mine(SWORD);
const wiseMen = mine(EGYPTIAN_WISE_MEN);
const jawbone = mine(JAWBONE_OF_A_DONKEY);
const sonOfGod = mine(SON_OF_GOD);
// The three cards of each of the learner's turn draws, as they lie in the hand.
const turn3Draw = [dagger, taskmaster, egyptianChariots];
const turn5Draw = [mine(ELI), mine(HANNAH), mine(HONEY_FROM_A_LION)];
const turn7Draw = [jawbone, sonOfGod, mine(JEPHTHAH)];

const goliath = theirs(GOLIATH);
const theirSword = theirs(SWORD);
const benaiah = theirs(BENAIAH);
const spear = theirs(JASHOBEAMS_SPEAR);
const giant = theirs(TWELVE_FINGERED_GIANT);
const philistineChariots = theirs(PHILISTINE_CHARIOTS);
const asahel = theirs(ASAHEL);
const stones = theirs(FIVE_SMOOTH_STONES);
const servants = theirs(SERVANTS_OF_ACHISH);
const displeased = theirs(DISPLEASED_PHILISTINES);
const david = theirs(DAVID);
const jonathan = theirs(JONATHAN);
const shields = theirs(SHIELDS_OF_GOLD);
const raiders = theirs(PHILISTINE_RAIDERS);
// The two cards Philistine Chariots draw, and the two Taskmaster discards.
const chariotsDraw = [theirs(ELEAZAR), theirs(SIBBECHAI)];
const taskmasterTakes = [theirs(COME_AND_FIGHT), theirs(NO_BLACKSMITHS)];
// The order the opponent's souls leave in. The fourth is taken with Son of God.
const theirFirstSoul = theirs(LOST_SOUL_WIDOW);
const theirSecondSoul = theirs(LOST_SOUL_LOST_BOY);
const theirThirdSoul = theirs(LOST_SOUL_CAPTIVE);
const theirFourthSoul = theirs(LOST_SOUL_SHEPHERDS);

// Where each side keeps its characters, as in the second lesson: Heroes in a
// row along the top of a territory, Evil Characters in a row below and to the
// side (a phone's territory is one card tall, so there the rows are one line).
const THEIR_HERO_ROW = [
  { x: 0.42, y: 0.3 },
  { x: 0.5, y: 0.3 },
];
const THEIR_EVIL_ROW = [
  { x: 0.33, y: 0.63 },
  { x: 0.24, y: 0.63 },
];
const HERO_ROW = [
  { x: 0.03, y: 0.05 },
  { x: 0.12, y: 0.05 },
  { x: 0.21, y: 0.05 },
];
const EVIL_ROW = [
  { x: 0.33, y: 0.45 },
  { x: 0.42, y: 0.45 },
];

// The banner lines for the places the numbers alone would say the wrong
// thing. About 30 characters fit between the cards on a phone.
const THEIR_ONE_CHANCE = 'Special Initiative: Opponent';
const ONE_CHANCE = 'Special Initiative: You';
const PAUSED = 'Battle interrupted';
const DAGGER_BACK = "Ehud's Dagger finishes";
const JAWBONE_CHOOSES = 'Jawbone: you choose';

const END_TURN_NOT = ['Nothing else to do this turn. Choose End Turn.', 'End Turn hands the game over to your opponent. Choose it now.'];
const winNot = (why: string) => ['Not that. Choose Win Battle, beside the battle zone.', `${why}, so the battle is yours. Choose Win Battle.`];
const THEY_END_TURN = 'Your opponent has nothing more to do, so they end their turn.';

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const interruptAndPreventLesson: Lesson = {
  id: 'interrupt-and-prevent',
  learnerSeat: LEARNER,
  firstSeat: LEARNER,
  seats: [
    { displayName: 'You', deck: LEARNER_DECK, handSize: 8 },
    { displayName: 'Opponent', deck: OPPONENT_DECK, handSize: 8 },
  ],

  stopped: tim('sad', 'Something went wrong. Restart the lesson and we will try again.'),

  steps: [
    // --- Start --------------------------------------------------------------
    {
      id: 'welcome',
      kind: 'say',
      bubbles: [
        tim('happy', "Welcome back! It's me, BaboonyTim."),
        tim('happy', 'Last time a negate undid your band. Today we learn two more ways to stop a card.'),
        tim('happy', 'They are called prevent and interrupt. As before, the first to rescue four Lost Souls wins.'),
      ],
    },

    // --- Turn 1, learner: a prevent, played first ---------------------------
    {
      id: 'attack-1',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Samson makes the first rescue attempt. Put him into battle, straight from your hand.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: [
        'Not quite. Samson makes the rescue attempt, so put him into battle.',
        'Take Samson from your hand and put him in the battle zone.',
        'Try again. Samson, from your hand into battle.',
      ],
    },
    {
      id: 'opp-blocks-1',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with Goliath, from their hand! He is 12 / 12.', undefined, goliath),
      actions: [{ type: 'block', character: goliath }],
    },
    {
      id: 'numbers-1',
      kind: 'say',
      bubbles: [
        tim('sad', "Goliath's 12 beats Samson's toughness of 10, and Samson's 10 cannot beat 12.", atTotals, goliath),
        tim('happy', 'You are losing, so the initiative is yours.', atBanner),
      ],
    },
    {
      id: 'read-prevent',
      kind: 'say',
      bubbles: [
        tim('happy', 'To prevent is to stop an ability before it starts. You play the prevent first, and it waits.', undefined, prayer),
        tim('happy', `You hold Prayer at Mizpeh, a good enhancement ${GOOD_ENH}. Under its picture it says: Prevent the next Evil Enhancement.`, atCard(prayer)),
      ],
    },
    {
      id: 'play-prevent',
      kind: 'do',
      bubble: tim('question', "We don't know what they hold, so get it ready now. Play Prayer at Mizpeh: put it into battle with Samson.", atCard(prayer)),
      allow: { moves: [{ card: prayer, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: prayer, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Prayer at Mizpeh, into battle with Samson.',
        'Take Prayer at Mizpeh from your hand and put it into battle, next to Samson.',
        'Try again. Prayer at Mizpeh, from your hand into battle.',
      ],
    },
    {
      id: 'numbers-prevent',
      kind: 'say',
      bubbles: [
        tim('happy', "Samson is 12 / 13 now. His 12 beats Goliath's toughness of 12, and Goliath's 12 cannot beat 13.", atTotals, prayer),
        tim('happy', 'Goliath is losing, so the initiative is theirs.', atBanner, goliath),
      ],
    },
    {
      id: 'opp-plays-sword',
      kind: 'opponent',
      bubble: tim('surprised', `They play Sword, an evil enhancement ${EVIL_ENH}. It adds 3 / 4, and under its picture it says: Discard a card.`, undefined, theirSword),
      actions: [{ type: 'playEnhancement', card: theirSword, on: goliath }],
    },
    {
      id: 'sword-prevented',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'They aim it at Samson. But Prayer at Mizpeh was waiting, so the Sword is prevented.', atCard(theirSword)),
      actions: [{ type: 'setNote', card: theirSword, text: 'Prevented' }],
    },
    {
      id: 'prevented-stays',
      kind: 'say',
      bubbles: [
        tim('happy', 'Its ability never starts, so Samson stays. But the Sword stays in battle, and its numbers still count.', atCard(theirSword)),
        tim('sad', "Goliath is 15 / 16 now. His 15 beats Samson's toughness of 13.", atTotals, goliath),
      ],
    },
    {
      id: 'play-strength',
      kind: 'do',
      bubble: tim('question', 'You are losing again, so the initiative is yours. Strength matches the brigade of Samson: put it into battle with him.', atCard(strength)),
      allow: { moves: [{ card: strength, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: strength, side: LEARNER }],
      notThatOne: [
        'Not quite. Play the Strength card, into battle with Samson.',
        'Take the Strength card from your hand and put it into battle, next to Samson.',
        'Try again. The Strength card, from your hand into battle.',
      ],
    },
    {
      id: 'numbers-strength',
      kind: 'say',
      bubbles: [
        tim('happy', "Samson is 16 / 17. His 16 beats Goliath's toughness of 16, and Goliath's 15 cannot beat 17.", atTotals, samson),
      ],
    },
    {
      id: 'win-1',
      kind: 'do',
      bubble: tim('question', 'They have the initiative, but nothing to play. Choose Win Battle.', atControl('win-battle'), goliath),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Samson beats Goliath'),
    },
    {
      id: 'soul-1',
      kind: 'opponent',
      bubble: tim('happy', 'Goliath is defeated, and your opponent gives up a Lost Soul. One rescued, three to go!', undefined, goliath),
      actions: [
        { type: 'discard', card: goliath },
        { type: 'chooseSoul', soul: theirFirstSoul },
        { type: 'arrange', card: samson, at: HERO_ROW[0] },
      ],
    },
    {
      id: 'why-prevent',
      kind: 'say',
      bubbles: [
        tim('happy', 'Without Prayer at Mizpeh, their Sword would have discarded Samson. The prevent was ready before the card came.', atCard(samson), prayer),
      ],
    },
    {
      id: 'end-turn-1',
      kind: 'do',
      bubble: tim('question', 'That is all for this turn. Choose End Turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 2, opponent: a prevent done to you, and cannot be prevented ---
    {
      id: 'opp-attacks-2',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('happy', 'Your opponent draws three cards, and Benaiah attacks from their hand. He is 8 / 8.', undefined, benaiah),
      actions: [{ type: 'attack', hero: benaiah }],
    },
    {
      id: 'read-block-2',
      kind: 'say',
      bubbles: [
        tim('happy', "Tall Egyptian is 9 / 9. His 9 beats Benaiah's toughness of 8, and Benaiah's 8 cannot beat 9.", atCard(tallEgyptian)),
      ],
    },
    {
      id: 'block-2',
      kind: 'do',
      bubble: tim('question', 'Block with Tall Egyptian, straight from your hand.', atCard(tallEgyptian)),
      allow: { moves: [{ card: tallEgyptian, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: tallEgyptian, side: LEARNER }],
      notThatOne: [
        'Not quite. The blocker is Tall Egyptian, so put that card into battle.',
        'Take Tall Egyptian from your hand and put him in the battle zone.',
        'Try again. Tall Egyptian, from your hand into battle.',
      ],
    },
    {
      id: 'opp-plays-spear',
      kind: 'opponent',
      bubble: tim('surprised', `They play Jashobeam's Spear, a good enhancement ${GOOD_ENH}. Under its picture it says: Prevent the next evil card played in battle.`, undefined, spear),
      // A weapon on a warrior: put on him as it is played, so it tucks in
      // behind him and leaves his card clear for the learner's menu.
      actions: [
        { type: 'playEnhancement', card: spear, on: benaiah },
        { type: 'equip', weapon: spear, on: benaiah },
      ],
    },
    {
      id: 'spear-waits',
      kind: 'say',
      bubbles: [
        tim('sad', "Benaiah is 12 / 11 now. His 12 beats Tall Egyptian's toughness of 9.", atTotals, spear),
        tim('happy', 'You are losing, so the initiative is yours.', atBanner),
        tim('sad', 'But their prevent is waiting. The next evil card you play adds its numbers, and its ability never starts.', atCard(spear)),
      ],
    },
    {
      id: 'read-cbp',
      kind: 'say',
      bubbles: [
        tim('happy', 'Unless that card says it cannot be prevented. Then no prevent played before it can stop it.', undefined, makeBricks),
        tim('happy', `Make Bricks is an evil enhancement ${EVIL_ENH}. Under its picture it says: Underdeck a hero. Cannot be prevented.`, atCard(makeBricks)),
      ],
    },
    {
      id: 'play-cbp',
      kind: 'do',
      bubble: tim('question', 'Play Make Bricks on Tall Egyptian: put it into battle with him.', atCard(makeBricks)),
      allow: { moves: [{ card: makeBricks, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: makeBricks, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Make Bricks, into battle with Tall Egyptian.',
        'Take Make Bricks from your hand and put it into battle, next to Tall Egyptian.',
        'Try again. Make Bricks, from your hand into battle.',
      ],
    },
    {
      id: 'read-underdeck',
      kind: 'say',
      bubbles: [
        tim('happy', 'The prevent cannot touch it, so its ability happens. To underdeck a card is to put it on the bottom of its deck.', atCard(makeBricks)),
      ],
    },
    {
      // Before Benaiah goes (the site owner, 2026-11-28: "we shouldn't
      // underdeck them without their ability to respond in special
      // initiative"). The removal waits while they have it (p. 122).
      id: 'their-chance',
      kind: 'say',
      banner: THEIR_ONE_CHANCE,
      bubbles: [
        tim('happy', 'You aim it at Benaiah. That would leave them nobody in battle, so first they get Special Initiative.', atBanner, benaiah),
        tim('happy', 'Special Initiative is one chance to play an enhancement that interrupts or negates. A Dominant cannot be played then.', atBanner),
        tim('happy', 'They have no answer. Remember that one chance: it is where interrupts come in.'),
      ],
    },
    {
      id: 'use-card-menu',
      kind: 'say',
      bubbles: [
        tim('happy', 'Whoever plays a card carries out its ability. The table has no button for this one, so use the card menu.', atCard(benaiah)),
      ],
    },
    {
      // The card menu is introduced here (the site owner, 2026-11-28: "To
      // send a card to the bottom of a given deck requires it"). The hint
      // under the line says how to open it with a mouse or on a phone.
      id: 'underdeck',
      kind: 'do',
      leavesBattleByAbility: [benaiah],
      bubble: {
        ...tim('question', "Put Benaiah on the bottom of their deck. Open Benaiah's card menu and choose Bottom of Deck.", atCard(benaiah)),
        hint: 'card-menu',
      },
      allow: { menu: [{ card: benaiah, from: theirBattleSide, item: 'bottom-of-deck' }] },
      expect: [{ type: 'cardInZone', card: benaiah, zone: 'deck', seat: OPPONENT }],
      notThatOne: [
        "Not quite. Open Benaiah's card menu and choose Bottom of Deck.",
        "Benaiah goes on the bottom of their deck. Open his card menu and choose Bottom of Deck.",
        "Try again. Benaiah's card menu, then Bottom of Deck.",
      ],
    },
    {
      id: 'opp-loses-2',
      kind: 'opponent',
      bubble: tim('happy', "Benaiah is gone, so the battle is over. Jashobeam's Spear and Make Bricks are discarded with it.", undefined, spear),
      actions: [
        { type: 'concedeBattle', as: 'attacker' },
        { type: 'arrange', card: tallEgyptian, at: EVIL_ROW[0] },
      ],
    },
    {
      id: 'card-menu',
      kind: 'say',
      bubbles: [
        tim('happy', 'Every card has a menu like that one. It holds the moves the table has no button for.', atCard(tallEgyptian)),
      ],
    },
    {
      id: 'opp-ends-2',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 3, learner: an interrupt done to you --------------------------
    {
      id: 'turn-3',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(...turn3Draw)), dim: false },
      ],
    },
    {
      id: 'attack-3',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Send Gideon this time. Put him into battle, straight from your hand.', atCard(gideon)),
      allow: { moves: [{ card: gideon, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: gideon, side: LEARNER }],
      notThatOne: [
        'Not quite. Gideon makes the rescue attempt, so put him into battle.',
        'Take Gideon from your hand and put him in the battle zone.',
        'Try again. Gideon, from your hand into battle.',
      ],
    },
    {
      id: 'opp-blocks-3',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with The Twelve-Fingered Giant, from their hand. He is 6 / 12.', undefined, giant),
      actions: [{ type: 'block', character: giant }],
    },
    {
      id: 'numbers-3',
      kind: 'say',
      bubbles: [
        tim('sad', "The Giant's 6 beats Gideon's toughness of 6, and Gideon's 6 cannot beat 12.", atTotals, giant),
        tim('happy', 'You are losing, so the initiative is yours.', atBanner),
      ],
    },
    {
      id: 'read-dagger',
      kind: 'say',
      bubbles: [
        tim('happy', "Ehud's Dagger adds 2 / 0, which still leaves Gideon losing. But under its picture it says: Discard an evil character.", atCard(dagger)),
      ],
    },
    {
      id: 'play-dagger',
      kind: 'do',
      bubble: tim('question', "Play Ehud's Dagger on Gideon: put it into battle with him.", atCard(dagger)),
      allow: { moves: [{ card: dagger, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: dagger, side: LEARNER }],
      notThatOne: [
        "Not quite. Play Ehud's Dagger, into battle with Gideon.",
        "Take Ehud's Dagger from your hand and put it into battle, next to Gideon.",
        "Try again. Ehud's Dagger, from your hand into battle.",
      ],
    },
    {
      id: 'dagger-aims',
      kind: 'say',
      banner: THEIR_ONE_CHANCE,
      bubbles: [
        tim('happy', 'You aim it at the Giant. That would leave them nobody in battle, so now they get Special Initiative.', atBanner, giant),
      ],
    },
    {
      id: 'opp-interrupts',
      kind: 'opponent',
      banner: THEIR_ONE_CHANCE,
      bubble: tim('surprised', `They play Philistine Chariots, an evil enhancement ${EVIL_ENH}, on the Giant!`, undefined, philistineChariots),
      // Put on the Giant as it is played, so it tucks in behind him and
      // leaves his card clear for the learner to pick up.
      actions: [
        { type: 'playEnhancement', card: philistineChariots, on: giant },
        { type: 'equip', weapon: philistineChariots, on: giant },
      ],
    },
    {
      id: 'read-interrupt',
      kind: 'say',
      banner: THEIR_ONE_CHANCE,
      bubbles: [
        tim('happy', 'Under its picture it says: Interrupt the battle. Draw 2 cards. You may play an Evil Enhancement.', atCard(philistineChariots)),
      ],
    },
    {
      id: 'dagger-paused',
      kind: 'opponent',
      abilityEffect: true,
      banner: PAUSED,
      bubble: tim('happy', "To interrupt is to pause. Ehud's Dagger is paused, with its ability not done yet.", atCard(dagger)),
      actions: [{ type: 'setNote', card: dagger, text: 'Interrupted' }],
    },
    {
      id: 'opp-draws',
      kind: 'opponent',
      abilityEffect: true,
      banner: PAUSED,
      bubble: tim('happy', 'In the pause, they draw two cards.', atZone('hand', OPPONENT)),
      actions: [{ type: 'fromDeck', cards: chariotsDraw, to: 'hand' }],
    },
    {
      id: 'opp-finds-nothing',
      kind: 'opponent',
      banner: PAUSED,
      bubble: tim('happy', 'They look for an Evil Enhancement to play, and find nothing that helps.', atZone('hand', OPPONENT)),
      actions: [],
    },
    {
      id: 'pause-over',
      kind: 'opponent',
      abilityEffect: true,
      banner: DAGGER_BACK,
      bubble: tim('happy', 'The pause is over, so the Dagger comes back and finishes its work.', atCard(dagger)),
      actions: [{ type: 'setNote', card: dagger, text: '' }],
    },
    {
      id: 'interrupt-lesson',
      kind: 'say',
      banner: DAGGER_BACK,
      bubbles: [
        tim('happy', 'An interrupt is only a pause. Unless something in the pause gets rid of a card, it comes back.', atCard(dagger)),
      ],
    },
    {
      // Either discard pile is allowed: on a phone the learner's own side is
      // offered first, and a discarded card goes to its owner's pile anyway.
      id: 'discard-giant',
      kind: 'do',
      banner: DAGGER_BACK,
      leavesBattleByAbility: [giant],
      bubble: tim('question', "Discard The Twelve-Fingered Giant: put him in your opponent's discard pile.", atCard(giant)),
      allow: {
        moves: [
          { card: giant, from: theirBattleSide, to: theirDiscard },
          { card: giant, from: theirBattleSide, to: myDiscard },
        ],
      },
      expect: [{ type: 'cardInZone', card: giant, zone: 'discard', seat: OPPONENT }],
      notThatOne: [
        "Not quite. Put The Twelve-Fingered Giant in your opponent's discard pile.",
        "A discarded card goes to its owner's pile. Put the Giant in your opponent's.",
        "Try again. The Twelve-Fingered Giant, from the battle to your opponent's discard pile.",
      ],
    },
    {
      // Gideon keeps the Dagger: a warrior may keep one weapon. It is put on
      // him now, before the battle closes, so it goes home with him.
      id: 'keep-dagger',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', `Gideon is a warrior ${WARRIOR}, so he keeps Ehud's Dagger, a weapon ${WEAPON}.`, atCards(gideon, dagger), dagger),
      actions: [{ type: 'equip', weapon: dagger, on: gideon }],
    },
    {
      id: 'win-3',
      kind: 'do',
      bubble: tim('question', 'Nobody is left to block Gideon. Choose Win Battle.', atControl('win-battle'), gideon),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Gideon has no blocker left'),
    },
    {
      id: 'soul-2',
      kind: 'opponent',
      bubble: tim('happy', 'Your opponent gives up another Lost Soul. Two rescued, two to go!', atZone('land-of-redemption', LEARNER)),
      actions: [
        { type: 'chooseSoul', soul: theirSecondSoul },
        { type: 'arrange', card: gideon, at: HERO_ROW[1] },
      ],
    },
    {
      id: 'end-turn-3',
      kind: 'do',
      bubble: tim('question', 'Choose End Turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 4, opponent: an interrupt done by you; cannot be interrupted --
    {
      id: 'opp-attacks-4',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('happy', 'Your opponent draws three cards, and Asahel attacks from their hand. He is only 4 / 5.', undefined, asahel),
      actions: [{ type: 'attack', hero: asahel }],
    },
    {
      id: 'read-cbi',
      kind: 'say',
      bubbles: [
        tim('happy', 'Cruel Taskmaster is 6 / 6. Under his picture it says: Discard the top 2 cards of opponent’s deck. Cannot be interrupted.', undefined, taskmaster),
        tim('happy', 'Cannot be interrupted means no interrupt or negate played after him can pause or stop his ability.', atCard(taskmaster)),
      ],
    },
    {
      id: 'block-4',
      kind: 'do',
      bubble: tim('question', 'Block with Cruel Taskmaster, straight from your hand.', atCard(taskmaster)),
      allow: { moves: [{ card: taskmaster, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: taskmaster, side: LEARNER }],
      notThatOne: [
        'Not quite. The blocker is Cruel Taskmaster, so put that card into battle.',
        'Take Cruel Taskmaster from your hand and put him in the battle zone.',
        'Try again. Cruel Taskmaster, from your hand into battle.',
      ],
    },
    {
      // The learner carries it out from his menu (the site owner,
      // 2026-11-28), the item his entry in lib/cards/cardAbilities.ts gives.
      id: 'taskmaster-ability',
      kind: 'do',
      bubble: {
        ...tim('question', "His ability happens as he enters battle. Open his card menu and choose Discard top 2 cards of opponent's deck.", atCard(taskmaster)),
        hint: 'card-menu',
      },
      allow: { menu: [{ card: taskmaster, from: myBattleSide, item: 'ability', discards: taskmasterTakes }] },
      expect: taskmasterTakes.map((card) => ({ type: 'cardInZone', card, zone: 'discard', seat: OPPONENT }) as const),
      notThatOne: [
        "Not quite. Open Cruel Taskmaster's card menu and choose Discard top 2 cards of opponent's deck.",
        "His ability is in his card menu. Choose Discard top 2 cards of opponent's deck.",
        "Try again. Cruel Taskmaster's card menu, then Discard top 2 cards of opponent's deck.",
      ],
    },
    {
      id: 'numbers-4',
      kind: 'say',
      bubbles: [
        tim('happy', "Taskmaster's strength of 6 beats Asahel's toughness of 5. Asahel's strength of 4 cannot beat Taskmaster's toughness of 6.", atTotals, asahel),
        tim('happy', 'Asahel is losing, so the initiative is theirs.', atBanner, asahel),
      ],
    },
    {
      id: 'opp-plays-stones',
      kind: 'opponent',
      banner: ONE_CHANCE,
      bubble: tim('surprised', 'They play Five Smooth Stones, which says: Discard an evil card in battle. Regardless of protect abilities.', undefined, stones),
      actions: [{ type: 'playEnhancement', card: stones, on: asahel }],
    },
    {
      id: 'your-chance',
      kind: 'say',
      banner: ONE_CHANCE,
      bubbles: [
        tim('sad', 'They aim it at Cruel Taskmaster, your only character in battle.', atCard(taskmaster)),
        tim('happy', 'So you get Special Initiative: one chance to play an enhancement that interrupts or negates.', atBanner),
        tim('happy', 'Egyptian Chariots says: Interrupt the battle. Draw 2 cards. You may play an Evil Enhancement.', atCard(egyptianChariots)),
      ],
    },
    {
      id: 'play-interrupt',
      kind: 'do',
      banner: ONE_CHANCE,
      bubble: tim('question', 'Play Egyptian Chariots on Cruel Taskmaster: put it into battle with him.', atCard(egyptianChariots)),
      allow: { moves: [{ card: egyptianChariots, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: egyptianChariots, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Egyptian Chariots, into battle with Cruel Taskmaster.',
        'Take Egyptian Chariots from your hand and put it into battle, next to Cruel Taskmaster.',
        'Try again. Egyptian Chariots, from your hand into battle.',
      ],
    },
    {
      id: 'stones-paused',
      kind: 'opponent',
      abilityEffect: true,
      banner: PAUSED,
      bubble: tim('happy', 'The Stones are paused. Now use the pause well.', atCard(stones)),
      actions: [{ type: 'setNote', card: stones, text: 'Interrupted' }],
    },
    {
      // The ring is on the Draw button. On a phone that button is folded away,
      // so the ring falls back to the deck (see LessonLayer); both draw a card.
      id: 'draw-in-pause',
      kind: 'do',
      banner: PAUSED,
      bubble: tim('question', 'First, draw two cards. Choose Draw, once for each card.', atControl('draw'), egyptianChariots),
      allow: { controls: ['draw'] },
      draws: 2,
      expect: [
        { type: 'cardInZone', card: mySword, zone: 'hand', seat: LEARNER },
        { type: 'cardInZone', card: wiseMen, zone: 'hand', seat: LEARNER },
      ],
      notThatOne: [
        'Not that. Choose Draw to draw a card: the ring shows you where.',
        'Egyptian Chariots say draw two cards. Choose Draw, once for each card.',
      ],
    },
    {
      id: 'read-sword',
      kind: 'say',
      banner: PAUSED,
      bubbles: [
        tim('happy', `You drew Sword, an evil enhancement ${EVIL_ENH}. Under its picture it says: Discard a card.`, undefined, mySword),
        // The learner's first two-colour card: matching brigade takes one
        // shared brigade (REG p. 97).
        tim('happy', "Sword's box has two colours, pale green and black. It only needs to match one of them.", atCard(mySword)),
      ],
    },
    {
      id: 'play-sword',
      kind: 'do',
      banner: PAUSED,
      bubble: tim('question', 'The Chariots let you play an Evil Enhancement now. Play Sword on Cruel Taskmaster.', atCard(mySword)),
      allow: { moves: [{ card: mySword, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: mySword, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Sword, into battle with Cruel Taskmaster.',
        'Take Sword from your hand and put it into battle, next to Cruel Taskmaster.',
        'Try again. Sword, from your hand into battle.',
      ],
    },
    {
      // Their hero, not the Stones (the site owner, 2026-11-28): with Asahel
      // gone the paused Stones have no character in battle to use them, so
      // they cannot come back (Interrupt, p. 56, condition 3).
      id: 'read-target',
      kind: 'say',
      banner: PAUSED,
      bubbles: [
        tim('happy', 'Aim the Sword at Asahel. A paused enhancement cannot come back once no character in battle can use it.', atCard(asahel)),
      ],
    },
    {
      // Said before Asahel goes: the discard waits while they have it.
      id: 'sword-aims',
      kind: 'say',
      banner: THEIR_ONE_CHANCE,
      bubbles: [
        tim('happy', 'That would leave them nobody in battle, so first they get Special Initiative.', atBanner, asahel),
        tim('happy', 'They hold no good enhancement that interrupts or negates, so they have no answer.'),
      ],
    },
    {
      id: 'discard-asahel',
      kind: 'do',
      banner: PAUSED,
      leavesBattleByAbility: [asahel],
      bubble: tim('question', "Use the Sword on Asahel: put him in your opponent's discard pile.", atCard(asahel)),
      allow: {
        moves: [
          { card: asahel, from: theirBattleSide, to: theirDiscard },
          { card: asahel, from: theirBattleSide, to: myDiscard },
        ],
      },
      expect: [{ type: 'cardInZone', card: asahel, zone: 'discard', seat: OPPONENT }],
      notThatOne: [
        "Not quite. Put Asahel in your opponent's discard pile.",
        "A discarded card goes to its owner's pile. Put Asahel in your opponent's.",
        "Try again. Asahel, from the battle to your opponent's discard pile.",
      ],
      notThisCard: [
        { card: stones, line: 'Discarding the Stones works too, but take their hero. Put Asahel, under the Stones, in their discard pile.' },
      ],
    },
    {
      id: 'asahel-gone',
      kind: 'say',
      bubbles: [
        tim('happy', 'Asahel left battle in the pause, so the Stones played on him can never come back. Cruel Taskmaster stays.', atCard(taskmaster)),
      ],
    },
    {
      id: 'opp-loses-4',
      kind: 'opponent',
      bubble: tim('happy', 'Asahel is gone, so the battle is over. Taskmaster is not a warrior, so both weapons are discarded after battle.', undefined, taskmaster),
      actions: [
        { type: 'concedeBattle', as: 'attacker' },
        { type: 'arrange', card: taskmaster, at: EVIL_ROW[1] },
      ],
    },
    {
      id: 'opp-ends-4',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 5, learner: bounce -------------------------------------------
    {
      id: 'turn-5',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your turn, and three more cards.', atCards(...turn5Draw)),
      ],
    },
    {
      id: 'attack-5',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Deborah the Judge may band to a Judge. Put her into battle, straight from your hand.', atCard(deborah)),
      allow: { moves: [{ card: deborah, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: deborah, side: LEARNER }],
      notThatOne: [
        'Not quite. Deborah the Judge makes the rescue attempt, so put her into battle.',
        'Take Deborah the Judge from your hand and put her in the battle zone.',
        'Try again. Deborah the Judge, from your hand into battle.',
      ],
    },
    {
      id: 'band-5',
      kind: 'do',
      bubble: tim('question', 'She can band to Samson, who is a Judge. Bring him into battle from your territory.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: [
        'Not quite. Deborah can band to Samson, a Judge, so put Samson into battle beside her.',
        'Samson is in your territory. Take him from there and put him into battle.',
        'Try again. Samson, from your territory into battle.',
      ],
    },
    {
      id: 'opp-blocks-5',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with Servants of Achish, 2 / 3, from their hand.', undefined, servants),
      actions: [{ type: 'block', character: servants }],
    },
    {
      id: 'numbers-5',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your 14 / 14 beats them easily. A block that cannot win alone usually means they hold an evil enhancement to win it.', atTotals, servants),
        tim('happy', 'They are losing, so the initiative is theirs.', atBanner),
      ],
    },
    {
      id: 'opp-plays-bounce',
      kind: 'opponent',
      banner: ONE_CHANCE,
      bubble: tim('surprised', 'They play Displeased Philistines, which says: Interrupt the battle. Bounce 2 heroes.', undefined, displeased),
      actions: [{ type: 'playEnhancement', card: displeased, on: servants }],
    },
    {
      id: 'read-bounce',
      kind: 'say',
      banner: ONE_CHANCE,
      bubbles: [
        tim('happy', "To bounce a card is to send it back to its owner's hand. In the pause, they choose Deborah and Samson.", atCards(deborah, samson), samson),
        tim('sad', 'That would leave you nobody in battle: Special Initiative. But you hold no enhancement that interrupts or negates.', atBanner),
      ],
    },
    {
      id: 'bounced',
      kind: 'opponent',
      abilityEffect: true,
      banner: ONE_CHANCE,
      leavesBattleByAbility: [deborah, samson],
      bubble: tim('sad', 'Deborah and Samson go back to your hand.', atZone('hand', LEARNER), samson),
      actions: [
        { type: 'moveCard', card: deborah, to: myHand },
        { type: 'moveCard', card: samson, to: myHand },
      ],
    },
    {
      id: 'bounce-not-discard',
      kind: 'say',
      bubbles: [
        tim('happy', 'Bounced is not discarded. They are safe in your hand, and you can play them again.', atZone('hand', LEARNER)),
      ],
    },
    {
      id: 'end-battle-5',
      kind: 'do',
      bubble: tim('question', 'Nobody of yours is left in battle, so it ends with no rescue. Choose End Battle.', atControl('end-battle')),
      allow: { controls: ['end-battle'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: [
        'Not that. Choose End Battle, beside the battle zone.',
        'Your Heroes went back to your hand, so the battle ends. Choose End Battle.',
      ],
    },
    {
      id: 'after-bounce',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Servants of Achish go home, and Displeased Philistines is discarded.', undefined, servants),
      actions: [{ type: 'arrange', card: servants, at: THEIR_EVIL_ROW[0] }],
    },
    {
      id: 'end-turn-5',
      kind: 'do',
      bubble: tim('question', 'Choose End Turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 6, opponent: a band you cannot profitably block ----------------
    {
      id: 'opp-prepares-6',
      kind: 'opponent',
      phase: 'preparation',
      // Previews David: the line shows as he lands, with the Shields still in their hand.
      bubble: tim('happy', 'Your opponent draws three cards. David and Philistine Raiders go in their territory, and David gets Shields of Gold.', undefined, david),
      actions: [
        { type: 'playToTerritory', card: david, at: THEIR_HERO_ROW[0] },
        { type: 'playToTerritory', card: raiders, at: THEIR_EVIL_ROW[1] },
        // The table attaches a weapon from the hand straight to its warrior.
        { type: 'equip', weapon: shields, on: david },
      ],
      waitForNext: 'after',
    },
    {
      id: 'read-equip',
      kind: 'say',
      bubbles: [
        tim('happy', `In the Preparation Phase a warrior ${WARRIOR} may be given a weapon ${WEAPON}. David carries the Shields from now on.`, atCards(david, shields), shields),
      ],
    },
    {
      id: 'opp-attacks-6',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', 'Jonathan attacks from their hand. His card says: May band to David. Prevent Evil Characters. Cannot be interrupted.', undefined, jonathan),
      actions: [{ type: 'attack', hero: jonathan }],
    },
    {
      id: 'opp-bands-6',
      kind: 'opponent',
      bubble: tim('surprised', 'He bands to David, who brings the Shields with him.', undefined, david),
      actions: [{ type: 'attack', hero: david }],
    },
    {
      id: 'numbers-6',
      kind: 'say',
      bubbles: [
        tim('sad', 'Together they are 18 / 11. Your best blocker, Tall Egyptian, is 9 / 9: his 9 cannot beat 11, and 18 beats him.', atTotals, tallEgyptian),
        tim('happy', `Prevent Evil Characters means any Evil Character ${DRAGON} that blocks has its ability stopped before it starts.`, atCard(jonathan)),
      ],
    },
    {
      id: 'no-negate',
      kind: 'say',
      bubbles: [
        tim('happy', 'Egyptian Wise Men say: Negate Heroes. That could undo his band, but the prevent stops it before it starts.', atCard(wiseMen)),
        tim('sad', 'And a negate played after Jonathan could not touch him anyway. His card says cannot be interrupted.', atCard(jonathan)),
        tim('happy', 'Blocking would only lose a card. So this time, let them through.', atCard(jonathan)),
      ],
    },
    {
      id: 'concede-6',
      kind: 'do',
      bubble: tim('question', 'Their band wins. Choose Battle Lost.', atControl('battle-lost'), jonathan),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Battle Lost, beside the battle zone.', 'Their band won this battle. Choose Battle Lost to say so.'],
    },
    {
      id: 'give-soul',
      kind: 'do',
      bubble: tim('question', 'You are losing a soul, so you choose. Pick a Lost Soul to give up.', atControl('soul-chooser')),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'souls', seat: OPPONENT, count: 1 }],
      notThatOne: ['Pick one of your Lost Souls to give up.', 'Any one of your Lost Souls will do. They are all worth the same.'],
    },
    {
      // Jonathan came from their hand, so he goes to his place in their Heroes' row.
      id: 'opp-has-soul',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('sad', 'Your opponent has a soul now, and their Heroes go home.', atZone('land-of-redemption', OPPONENT)),
      actions: [{ type: 'arrange', card: jonathan, at: THEIR_HERO_ROW[1] }],
    },
    {
      id: 'opp-ends-6',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 7, learner: a negate ahead of time; cannot be negated ----------
    {
      id: 'turn-7',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your turn, and three new cards.', atCards(...turn7Draw)),
        tim('happy', 'You drew Son of God again! Hold it in your hand for the right moment.', atCard(sonOfGod)),
      ],
    },
    {
      id: 'place-samson',
      kind: 'do',
      phase: 'preparation',
      bubble: tim('question', 'Samson is back in your hand. Put him in your territory.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: samson, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Take Samson from your hand and put him in your territory.',
        'Samson goes in your territory, the area marked Territory on your side of the table.',
        'Try again. Samson, from your hand into your territory.',
      ],
    },
    {
      id: 'read-jawbone',
      kind: 'say',
      bubbles: [
        tim('happy', `Now it is your turn to give a warrior a weapon. Jawbone of a Donkey is a weapon ${WEAPON}, and it says: Negate an evil card.`, atCard(jawbone)),
      ],
    },
    {
      id: 'give-jawbone',
      kind: 'do',
      bubble: tim('question', 'Give it to Samson: put Jawbone of a Donkey in your territory.', atCard(jawbone)),
      allow: { moves: [{ card: jawbone, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: jawbone, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Take Jawbone of a Donkey from your hand and put it in your territory.',
        'The Jawbone goes in your territory, with Samson.',
        'Try again. Jawbone of a Donkey, from your hand into your territory.',
      ],
    },
    {
      id: 'equip-jawbone',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Samson carries it now. Giving him a weapon does not use it: its ability happens when he enters battle.', atCards(samson, jawbone), jawbone),
      actions: [
        { type: 'arrange', card: samson, at: HERO_ROW[0] },
        { type: 'equip', weapon: jawbone, on: samson },
      ],
    },
    {
      id: 'attack-7',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Put Samson into battle from your territory. The Jawbone goes with him.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: [
        'Not quite. Samson makes the rescue attempt, so put him into battle.',
        'Samson is in your territory. Take him from there and put him into battle.',
        'Try again. Samson, from your territory into battle.',
      ],
    },
    {
      id: 'jawbone-ability',
      kind: 'say',
      banner: JAWBONE_CHOOSES,
      bubbles: [
        tim('happy', 'Samson entered battle carrying the Jawbone, so its ability happens: Negate an evil card.', atCards(samson, jawbone), jawbone),
        tim('happy', 'Nobody has blocked yet. But the Jawbone may pick any evil card in play, in a territory too.', atZone('territory', OPPONENT), jawbone),
        tim('happy', 'Philistine Raiders say: You may discard a good card in a territory. That could take Gideon.', atCard(raiders)),
      ],
    },
    {
      // The second use of the card menu: the "Negated" note, the way players
      // keep track of a negate on the table.
      id: 'negate-raiders',
      kind: 'do',
      banner: JAWBONE_CHOOSES,
      bubble: {
        ...tim('question', 'Negate Philistine Raiders, and mark it so everyone can see. Open its card menu and choose Negated.', atCard(raiders)),
        hint: 'card-menu',
      },
      allow: { menu: [{ card: raiders, from: theirTerritory, item: 'negated' }] },
      expect: [{ type: 'note', card: raiders, text: 'Negated' }],
      notThatOne: [
        'Not quite. Open the card menu of Philistine Raiders and choose Negated.',
        'The Jawbone negates Philistine Raiders. Open its card menu and choose Negated.',
        'Try again. Philistine Raiders: card menu, then Negated.',
      ],
      notThisCard: [
        { card: servants, line: 'Servants of Achish have no ability to stop. Open the card menu of Philistine Raiders and choose Negated.' },
      ],
    },
    {
      id: 'opp-blocks-7',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with Philistine Raiders anyway, from their territory. Without a block you would rescue a soul.', undefined, raiders),
      actions: [{ type: 'block', character: raiders }],
    },
    {
      id: 'negate-ahead',
      kind: 'say',
      bubbles: [
        tim('happy', 'The ability of Philistine Raiders would happen now. But the Jawbone negated it first, so it never starts.', atCard(raiders)),
        tim('happy', 'A negate made before an ability starts works just like a prevent. Remember Prayer at Mizpeh?', atCard(raiders), jawbone),
        // Corrected on the site owner's review, 2026-11-28: the negate came
        // before Raiders was played into battle, so only "cannot be
        // prevented" would have saved it.
        tim('happy', 'So had Raiders said cannot be prevented, the Jawbone could not have stopped it.', atCard(raiders)),
        tim('happy', 'Cannot be interrupted would not help. The Jawbone came before Raiders went into battle, not after.', atCard(raiders)),
      ],
    },
    {
      id: 'numbers-7',
      kind: 'say',
      bubbles: [
        tim('happy', "Samson and the Jawbone are 13 / 12. His 13 beats Raiders' toughness of 6, and their 7 cannot beat 12.", atTotals, samson),
      ],
    },
    {
      id: 'win-7',
      kind: 'do',
      bubble: tim('question', 'They have the initiative, but nothing to play. Choose Win Battle.', atControl('win-battle'), samson),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Samson beats Philistine Raiders'),
    },
    {
      id: 'soul-3',
      kind: 'opponent',
      bubble: tim('happy', 'Philistine Raiders are defeated, and your opponent gives up a third Lost Soul.', undefined, raiders),
      actions: [
        { type: 'discard', card: raiders },
        { type: 'chooseSoul', soul: theirThirdSoul },
      ],
    },

    // --- Son of God ends the game, told as the first two lessons tell it -----
    {
      id: 'why-dominant',
      kind: 'say',
      bubbles: [
        tim('happy', 'Three souls rescued, and one to go.', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'This is the moment for Son of God. Under its picture it says: Rescue a Lost Soul.', undefined, sonOfGod),
        tim('happy', 'Every Dominant cannot be negated. No prevent, interrupt or negate can stop Son of God.', atCard(sonOfGod)),
      ],
    },
    {
      id: 'play-son-of-god',
      kind: 'do',
      bubble: tim('question', 'That soul would be your fourth, so it wins the game. Play Son of God: put it in your territory.', atCard(sonOfGod)),
      allow: { moves: [{ card: sonOfGod, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: sonOfGod, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Son of God by putting it in your territory.',
        'Take Son of God from your hand and put it in your territory.',
        'Try again. Son of God, from your hand into your territory.',
      ],
    },
    {
      id: 'take-soul',
      kind: 'do',
      bubble: tim('question', 'Son of God rescues a Lost Soul with no battle. Put their Lost Soul in your Land of Redemption.', atCard(theirFourthSoul)),
      allow: { moves: [{ card: theirFourthSoul, from: theirBondage, to: myRedemption }] },
      expect: [{ type: 'souls', seat: LEARNER, count: 4 }],
      notThatOne: [
        "Not quite. Take the Lost Soul from your opponent's Land of Bondage.",
        'The soul goes in your Land of Redemption, with the other three.',
        'Try again. Their Lost Soul, into your Land of Redemption.',
      ],
    },
    {
      id: 'discard-dominant',
      kind: 'do',
      bubble: tim('question', 'Dominants are discarded immediately after they are played. Put Son of God in your discard pile.', atCard(sonOfGod)),
      allow: { moves: [{ card: sonOfGod, from: myTerritory, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: sonOfGod, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Son of God has done its work, so put it in your discard pile.',
        'Take Son of God from your territory and put it in your discard pile.',
        'Try again. Son of God, from your territory to your discard pile.',
      ],
    },
    {
      id: 'outro',
      kind: 'say',
      bubbles: [
        tim('happy', 'That is the game! A prevent stops a card before it starts; an interrupt pauses it.', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'Next lesson is all about Dominants, the cards nobody can stop. Good game!'),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Four Lost Souls rescued. You won again!'),
      learned: ['Prevent', 'Interrupt', '"Cannot be" cards', 'Bounce', 'The card menu'],
    },
  ],
};
