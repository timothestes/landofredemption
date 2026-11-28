// The second lesson: banding and negate. A short game to four Lost Souls, as
// the first lesson is: three rescued in battle and the fourth with Son of God.
// Both decks in dealt order, eight-card opening hands, the steps, and
// everything BaboonyTim says. A draft for the site owner to edit. All wording
// is here; the runner holds none.
//
// His lines follow the first lesson's rules: one or two short sentences, the
// outcome and never the gesture, the whole instruction again in every "not
// that one" line, and a card shown in the preview whenever a line names one.
// He reads a card's ability aloud before it is used.
//
// The game, turn by turn (the learner's souls / the opponent's):
//   1  learner   Samson goes to the territory. Deborah attacks from the hand
//                and bands to him. Goliath blocks from their hand, which
//                BaboonyTim says makes little sense.                       1 / 0
//   2  opponent  Abishai attacks. Egyptian Archer blocks and bands to
//                Egyptian Charioteers, both from the hand.
//   3  learner   Deborah and Samson again. The Twelve-Fingered Giant
//                negates the band: Samson goes home. Strength makes a
//                stalemate, the opponent passes, the learner ends it.
//   4  opponent  Asahel attacks. Pharaoh's Horsemen block and draw two. The
//                opponent plays Angel of the Lord and discards them, so
//                Asahel is not blocked: the learner gives up a soul.       1 / 1
//   5  learner   Samson alone. Philistine Archer bands to Philistine
//                Charioteers: a stalemate the learner may break. Ehud's
//                Dagger goes on Samson as it is played, and discards the
//                Archer or the Charioteers, as the learner chooses. It is
//                a weapon and Samson is a warrior, so he keeps it.         2 / 1
//                Nine cards in hand: Gideon goes to the territory.
//   6  opponent  Philistine Governors to their territory. No attack.
//   7  learner   Son of God is drawn and held. Samson attacks carrying the
//                Dagger, and its ability happens again: the Giant, in their
//                territory, is discarded. The Governors block with Sword,
//                aimed at Samson. The Sword of Gideon negates it.          3 / 1
//                Son of God rescues the fourth soul.                       4 / 1
//
// Every new idea comes round more than once. A band: the learner attacking,
// the learner blocking, undone, and done by the opponent. Negate: done to the
// learner, then by the learner. A stalemate: one the opponent may play in and
// passes, then one the learner may play in and breaks. A negated card that
// keeps its numbers: Deborah, then Sword. A weapon's ability: when it is
// played, and again when its warrior next enters battle. A Dominant: the
// opponent's on turn 4, the learner's on turn 7.
//
// Weapons, checked against the official rules (REG 11.1; page numbers are the
// ones printed on the pages):
//   - "A warrior class character is a special kind of character marked by a
//     shield icon under the icon box. A warrior class character may retain
//     one weapon class Enhancement outside of battle." (Glossary, Warrior,
//     p. 128.) A weapon has a shield icon in the same place (Weapon, p. 128).
//   - "Any warrior class characters in battle not currently equipped with a
//     weapon class Enhancement may be equipped with an unequipped weapon
//     class Enhancement in battle - current controller's choice. Discard all
//     Enhancements in battle that are not placed or equipped." (Battle
//     Resolution, step 7, p. 95.) The table shows a weapon its warrior
//     carries tucked in behind him, so the script puts the Dagger on Samson
//     as soon as it is played (`wield-weapon`) and it goes home with him.
//     On turn 7 The Sword of Gideon is discarded: Samson is carrying a weapon
//     already, and which of the two he keeps is his player's choice.
//   - "An Enhancement is used by a character when ... the Enhancement is
//     equipped to a character that enters battle ... When an Enhancement is
//     used by a character, the special ability on it activates" (Used By,
//     p. 127; in the order of abilities it is step 4, "Activate all abilities
//     on any equipped weapons", p. 16). That happens as Samson enters, before
//     any block.
//   - What the Dagger may discard then: "The default locations of targets for
//     effects ... All Other Effects*: In play or a set-aside area", and
//     Discard is in that list (Effect Targeting, p. 12). "Cards that are
//     considered in play include cards in territories and cards in any main
//     battle" (In Play, p. 111). So "Discard an evil character." may take an
//     Evil Character out of a territory, and on turn 7 the learner takes the
//     Giant out of the opponent's.
//   - A weapon may also be played in battle as any enhancement is ("During
//     battle, weapons can also be played using the rules of initiative, as
//     regular Enhancements", p. 128), which is how Sword and The Sword of
//     Gideon are played. The Governors are not warriors and are defeated in
//     any case, so Sword is discarded with them.
//
// How it is told follows the site owner's review of the first lesson
// (2026-11-27). Initiative was named there, so it is used here without being
// taught again. Nobody plays an enhancement "straight away": a block, then the
// numbers, then who has the initiative. A turn change is three beats: the
// opponent ends (and waits for Next), "your turn", and the cards just drawn
// are ringed. A line that leads up to a card the learner plays ends by asking
// for it, with no Next in between; a card the next step asks for is ringed
// only in the last bubble before it, because the learner may play it from
// there. A draw is asked for at the Draw button. A line about who has the
// initiative points at the banner over the battle; a line about the numbers
// points at the totals. A strength "beats" a toughness.
//
// Abilities are not carried out by the table. The learner or the script acts
// each one out with ordinary moves: a step marked `abilityEffect` is the
// script doing what a card or a rule says (Samson sent home, a "Negated"
// stamp, the Dagger put on Samson). One step is the learner's own choice:
// which of two blockers the Dagger discards.
//
// The table works the banner over a battle out from the numbers alone. Four
// times here something other than the numbers decides who may play, and those
// steps carry their own `banner`.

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
  ANGEL_OF_THE_LORD,
  ASAHEL,
  BENAIAH,
  COME_AND_FIGHT,
  DAVID,
  DEBORAH,
  EGYPTIAN_ARCHER,
  EGYPTIAN_CHARIOTEERS,
  EGYPTIAN_HARVESTERS,
  EGYPTIAN_SOOTHSAYERS,
  EHUDS_DAGGER,
  ELEAZAR,
  ELHANAN,
  ELI,
  GIDEON,
  GIDEONS_300,
  GOLIATH,
  HANNAH,
  HONEY_FROM_A_LION,
  HUSHAI,
  ISHBIBENOB,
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
  NO_BLACKSMITHS,
  PHARAOH,
  PHARAOHS_BUTLER,
  PHARAOHS_HORSEMEN,
  PHILISTINE_ARCHER,
  PHILISTINE_CHARIOTEERS,
  PHILISTINE_GOVERNORS,
  SAMSON,
  SAMSONS_STRENGTH,
  SERVANTS_OF_ACHISH,
  SON_OF_GOD,
  STRENGTH,
  SWORD,
  TALL_EGYPTIAN,
  THE_SWORD_OF_GIDEON,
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
// two cards Pharaoh's Horsemen draw. There is no draw on the first turn.
//
// What each hand holds is what makes BaboonyTim's lines true, and the
// whole-script test checks each of these:
//   - The learner never holds an evil enhancement and the opponent never
//     holds a good one, so a losing blocker or Hero gets no help.
//   - Turn 1: the opponent holds no black enhancement, and Goliath is its only
//     Evil Character worth blocking with. The Giant comes on its next draw.
//   - Turn 2: the learner holds no single Evil Character that beats 8 / 8
//     alone. Tall Egyptian comes on the turn 3 draw for that reason.
//   - Turn 3: Strength is the learner's only gold enhancement (no Ehud's
//     Dagger), and the opponent holds no black enhancement, so it passes.
//   - Turn 4: the opponent draws Angel of the Lord, its only Dominant, and
//     plays it that turn. It holds none on turn 1, when BaboonyTim says it has
//     nothing to help Goliath. The learner has a Lost Soul to give up.
//   - Turn 5: Ehud's Dagger is the learner's only gold enhancement. A second
//     one would win the battle by the numbers and the ability would teach
//     nothing. The opponent holds no black enhancement.
//   - Turn 5 ends with nine cards in the learner's hand, which is what the
//     Horsemen's two cards on turn 4 are for.
//   - Turn 7: the learner draws Son of God, and not before, so it is held for
//     one battle as it is in the first lesson. The Twelve-Fingered Giant and
//     Philistine Governors are the Evil Characters in the opponent's
//     territory when Samson enters battle carrying the Dagger. Sword is the
//     opponent's only black enhancement.
//   - The opponent has a fourth Lost Soul in its Land of Bondage by turn 7,
//     for Son of God to rescue. Its fifth is never drawn.
//   - The opponent's hand is eight or fewer at the end of each of its turns.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand.
  LOST_SOUL_PRISONER, LOST_SOUL_SHUT_DOOR,
  SAMSON, DEBORAH, EGYPTIAN_ARCHER, EGYPTIAN_CHARIOTEERS, GIDEON, JEPHTHAH, PHARAOHS_HORSEMEN, PHARAOHS_BUTLER,
  // Turn 3.
  STRENGTH, TALL_EGYPTIAN, ELI,
  // Turn 4: the two cards Pharaoh's Horsemen draw.
  HANNAH, EGYPTIAN_HARVESTERS,
  // Turn 5.
  EHUDS_DAGGER, GIDEONS_300, PHARAOH,
  // Turn 7: the learner's negate, and the Dominant that ends the game.
  THE_SWORD_OF_GIDEON, SON_OF_GOD, HONEY_FROM_A_LION,
  // Never drawn. They keep the deck from running out.
  EGYPTIAN_SOOTHSAYERS, SAMSONS_STRENGTH, LOST_SOUL_CAPTIVE,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal: Goliath, six Heroes and a small Philistine. No enhancement.
  LOST_SOUL_WIDOW, LOST_SOUL_LOST_BOY,
  GOLIATH, ABISHAI, JOAB, HUSHAI, ASAHEL, ELEAZAR, BENAIAH, SERVANTS_OF_ACHISH,
  // Turn 2: a soul, and the Giant who negates bands.
  LOST_SOUL_PRISONER,
  TWELVE_FINGERED_GIANT, DAVID, LAHMI,
  // Turn 4: the Dominant it plays that turn, and the pair that bands on turn 5.
  PHILISTINE_ARCHER, PHILISTINE_CHARIOTEERS, ANGEL_OF_THE_LORD,
  // Turn 6: the fourth soul, Sword and the Governors.
  LOST_SOUL_CAPTIVE,
  SWORD, PHILISTINE_GOVERNORS, JONATHAN,
  // Never drawn.
  LOST_SOUL_SHEPHERDS, ELHANAN, ISHBIBENOB, COME_AND_FIGHT, NO_BLACKSMITHS,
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

// The icons printed on the cards, drawn in the line where each is named: the
// cross in a Hero's corner box, the icon in a good or an evil enhancement's,
// and the shield under the corner box of a weapon and of a warrior.
const CROSS = LINE_ICONS.hero.char;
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
const deborah = mine(DEBORAH);
const gideon = mine(GIDEON);
const strength = mine(STRENGTH);
const dagger = mine(EHUDS_DAGGER);
const swordOfGideon = mine(THE_SWORD_OF_GIDEON);
const sonOfGod = mine(SON_OF_GOD);
const egyptianArcher = mine(EGYPTIAN_ARCHER);
const egyptianCharioteers = mine(EGYPTIAN_CHARIOTEERS);
const horsemen = mine(PHARAOHS_HORSEMEN);
// The two cards the Horsemen draw. The script never plays them.
const firstDrawn = mine(HANNAH);
const secondDrawn = mine(EGYPTIAN_HARVESTERS);
// The three cards of each of the learner's turn draws, as they lie in the hand.
const turn3Draw = [strength, mine(TALL_EGYPTIAN), mine(ELI)];
const turn5Draw = [dagger, mine(GIDEONS_300), mine(PHARAOH)];
const turn7Draw = [swordOfGideon, sonOfGod, mine(HONEY_FROM_A_LION)];

const goliath = theirs(GOLIATH);
const abishai = theirs(ABISHAI);
const joab = theirs(JOAB);
const hushai = theirs(HUSHAI);
const asahel = theirs(ASAHEL);
const giant = theirs(TWELVE_FINGERED_GIANT);
const philistineArcher = theirs(PHILISTINE_ARCHER);
const philistineCharioteers = theirs(PHILISTINE_CHARIOTEERS);
const governors = theirs(PHILISTINE_GOVERNORS);
const sword = theirs(SWORD);
const angel = theirs(ANGEL_OF_THE_LORD);
// The order the opponent's souls leave in. The fourth is taken with Son of God.
const theirFirstSoul = theirs(LOST_SOUL_WIDOW);
const theirSecondSoul = theirs(LOST_SOUL_LOST_BOY);
const theirThirdSoul = theirs(LOST_SOUL_PRISONER);
const theirFourthSoul = theirs(LOST_SOUL_CAPTIVE);

// Where the opponent sets its characters down, in its own coordinates, the
// same way the first lesson does. Its Heroes go side by side with a small
// gap, the way a player lays out a row. Its Evil Characters wait in a row of
// their own behind the Heroes, nearer its hand (the site owner's review,
// 2026-11-27).
//
// The Evil Characters' row starts to the side of the Heroes' row, not behind
// it. With a battle open a desktop's territory is less than two cards tall,
// and a phone's is one card tall at any time, so there the two rows close up
// and a card straight behind another would be covered by it. The Heroes' row
// grows the other way: a character home from a battle it entered from the
// hand lands 0.09 beyond the last Hero (x 0.59), where the Giant stands for a
// moment before the script slides him to his own row.
//
// The two Heroes take the first lesson's second and third places, which
// leaves room for two Evil Characters beside them without the second coming
// under the "Opponent's territory" label in the zone's corner (a card at
// x 0.18 did, seen at 1440x900).
const THEIR_HERO_ROW = [
  { x: 0.42, y: 0.3 },
  { x: 0.5, y: 0.3 },
];
const THEIR_EVIL_ROW = [
  { x: 0.33, y: 0.63 },
  { x: 0.24, y: 0.63 },
];
// Where the opponent sets its Dominant down for the moment it is in play: in
// line with its Heroes, on the far side of them from its Evil Characters.
const THEIR_DOMINANT_SPOT = { x: 0.6, y: 0.3 };

// The learner's territory is kept in two rows, the way the first lesson keeps
// it: Heroes along the top (where a card back from battle lands) and Evil
// Characters in a row of their own under them. A character that went into
// battle from the hand comes home to a spot the table picks (beside the last
// card of the top-most row), so the script slides each to its place once its
// battle is over; where the table's spot is already the right one, that does
// nothing.
//
// The blockers' row starts to the right of the Heroes' row, not under it: a
// phone's territory is only one card tall, so there the two rows are one line
// (seen at 844x390), and a blocker straight under a Hero would be hidden by
// him. Six cards a card's width apart fit across a phone.
const HERO_ROW = [
  { x: 0.03, y: 0.05 },
  { x: 0.12, y: 0.05 },
  { x: 0.21, y: 0.05 },
];
const EVIL_ROW = [
  { x: 0.33, y: 0.45 },
  { x: 0.42, y: 0.45 },
];

// The opponent's second place in battle, one card out from the first (which
// is at 0.6). The Win / End Battle buttons sit over the outer part of its
// half, and on a desktop the second place is partly under them. So when the
// opponent has two cards in a battle, the one the lesson is not about goes
// there first, and the one the learner has to pick up, or that gets a stamp,
// takes the clear place nearest the middle. 0.69 is where a phone's own
// second place is, just clear of its smaller buttons.
const THEIR_OUTER_PLACE = { x: 0.69, y: 0.05 };

// The banner lines for the places the numbers alone would say the wrong
// thing, or nothing of use: the opponent passed, the learner is carrying out
// the Dagger's ability (twice), and the learner's one chance to answer.
// About 30 characters fit between the cards on a phone.
const THEY_PASSED = 'Initiative: You (they passed)';
const YOU_CHOOSE = "Ehud's Dagger: you choose";
const ONE_CHANCE = 'Special Initiative: You';

const END_TURN_NOT = ['Nothing else to do this turn. Choose End Turn.', 'End Turn hands the game over to your opponent. Choose it now.'];
const winNot = (why: string) => ['Not that. Choose Win Battle, beside the battle zone.', `${why}, so the battle is yours. Choose Win Battle.`];
const SAMSON_FROM_TERRITORY_NOT = [
  'Not quite. Samson makes the rescue attempt, so put him into battle.',
  'Samson is in your territory. Take him from there and put him into battle.',
  'Try again. Samson, from your territory into battle.',
];
const BAND_SAMSON_NOT = [
  'Not quite. Deborah bands to Samson, so put Samson into battle beside her.',
  'Samson is in your territory. Take him from there and put him into battle.',
  'Try again. Samson, from your territory into battle.',
];
const THEY_END_TURN = 'Your opponent has nothing more to do, so they end their turn.';

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const bandAndNegateLesson: Lesson = {
  id: 'band-and-negate',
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
        tim('happy', 'Last time Samson did all the work. Today he gets some help.', atCard(samson)),
        tim('happy', 'Like last time, the first to rescue four Lost Souls wins. Today, we are going to learn what band and negate do.'),
      ],
    },

    // --- Turn 1, learner: a band on the attack ------------------------------
    {
      id: 'read-bander',
      kind: 'say',
      phase: 'preparation',
      bubbles: [
        tim('happy', 'This is Deborah the Judge. Under her picture it says: May band to a Judge.', atCard(deborah)),
        tim('happy', 'To band is to bring a friend into the battle. The two fight side by side and their numbers add up.', atCard(deborah)),
        // A band reaches a friend in the hand as well as one in the territory
        // (the site owner, 2026-11-28): nothing here may say otherwise.
        tim('happy', 'Samson is a Judge, so he can be that friend. Deborah can band to him from your hand or from your territory.', atCard(samson)),
      ],
    },
    {
      id: 'place-friend',
      kind: 'do',
      phase: 'preparation',
      bubble: tim('question', "This time, let's put Samson in your territory first. Later you will band to a friend straight from your hand.", atCard(samson)),
      allow: { moves: [{ card: samson, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: samson, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Take Samson from your hand and put him in your territory.',
        'Your territory is the area marked Territory on your side of the table. Put Samson there.',
        'Try again. Samson, from your hand into your territory.',
      ],
    },
    {
      id: 'attack-band',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Now make a rescue attempt. Put Deborah the Judge into battle, straight from your hand.', atCard(deborah)),
      allow: { moves: [{ card: deborah, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: deborah, side: LEARNER }],
      notThatOne: [
        'Not quite. Deborah the Judge makes the rescue attempt, so put her into battle.',
        'Take Deborah the Judge from your hand and put her in the battle zone.',
        'Try again. Deborah the Judge, from your hand into battle.',
      ],
    },
    {
      id: 'band-friend',
      kind: 'do',
      bubble: tim('question', 'She is in battle, so her ability happens now. Bring Samson in from your territory to join her.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: BAND_SAMSON_NOT,
    },
    {
      id: 'band-total',
      kind: 'say',
      bubbles: [
        tim('happy', "That is a band. Deborah's 4 / 4 and Samson's 10 / 10 add up to 14 / 14.", atTotals, deborah),
        tim('happy', `You need a card that says band to do this. Without one, a single Hero ${CROSS} makes the rescue attempt alone.`, atCard(deborah)),
      ],
    },
    {
      id: 'opp-blocks-1',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with Goliath, straight from their hand! He is 12 / 12.', undefined, goliath),
      actions: [{ type: 'block', character: goliath }],
    },
    {
      id: 'numbers-band',
      kind: 'say',
      bubbles: [
        tim('happy', `Last time Samson needed two good enhancements ${GOOD_ENH} to beat Goliath. With a friend he needs none. That's the power of banding.`, atTotals, goliath),
        tim('happy', 'Your 14 beats his toughness of 12, and his 12 cannot beat your 14.', atTotals),
        // The site owner's review (2026-11-27): Goliath blocks only to be
        // defeated, so BaboonyTim says as much. And why it is a poor block
        // (2026-11-28): the opponent holds no evil enhancement to help him.
        tim('surprised', `This block does not make much sense: Goliath is losing, and your opponent holds no evil enhancements ${EVIL_ENH} to help him.`, atCard(goliath)),
      ],
    },
    {
      id: 'win-1',
      kind: 'do',
      bubble: tim('question', 'They have the initiative, but nothing to play. Choose Win Battle.', atControl('win-battle'), goliath),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Your Heroes beat Goliath'),
    },
    {
      id: 'soul-1',
      kind: 'opponent',
      bubble: tim('happy', 'Goliath is defeated, so your opponent discards him and gives up a Lost Soul. One rescued, three to go!', undefined, goliath),
      actions: [
        { type: 'discard', card: goliath },
        { type: 'chooseSoul', soul: theirFirstSoul },
        // Home from battle, the two Heroes go side by side in their row.
        { type: 'arrange', card: deborah, at: HERO_ROW[0] },
        { type: 'arrange', card: samson, at: HERO_ROW[1] },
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

    // --- Turn 2, opponent: a band on defence --------------------------------
    {
      id: 'opp-prepares',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', "Your opponent's turn. They draw three cards and put two Heroes in their territory."),
      actions: [
        { type: 'playToTerritory', card: joab, at: THEIR_HERO_ROW[0] },
        { type: 'playToTerritory', card: hushai, at: THEIR_HERO_ROW[1] },
      ],
      waitForNext: 'after',
    },
    {
      id: 'opp-attacks-1',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', 'Abishai attacks from their hand! He is 8 / 8, and last time he beat your Horsemen.', undefined, abishai),
      actions: [{ type: 'attack', hero: abishai }],
    },
    {
      id: 'read-band-block',
      kind: 'say',
      bubbles: [
        tim('sad', 'Egyptian Charioteers are 6 / 8. Alone they would lose, because his 8 is equal to their toughness of 8.', atCard(egyptianCharioteers)),
      ],
    },
    {
      id: 'block-band',
      kind: 'do',
      bubble: tim('question', 'But Egyptian Archer says: May band to an Egyptian. Block with it, straight from your hand.', atCard(egyptianArcher)),
      allow: { moves: [{ card: egyptianArcher, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: egyptianArcher, side: LEARNER }],
      notThatOne: [
        'Not quite. The blocker this time is Egyptian Archer, so put that card into battle.',
        'Take Egyptian Archer from your hand and put it in the battle zone.',
        'Try again. Egyptian Archer, from your hand into battle.',
      ],
    },
    {
      id: 'band-block-friend',
      kind: 'do',
      bubble: tim('question', 'Now its ability. A friend can come from your hand too: put Egyptian Charioteers into battle beside it.', atCard(egyptianCharioteers)),
      allow: { moves: [{ card: egyptianCharioteers, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: egyptianCharioteers, side: LEARNER }],
      notThatOne: [
        'Not quite. The Archer bands to Egyptian Charioteers, so put them into battle beside it.',
        'Egyptian Charioteers are in your hand. Put them into battle, next to the Archer.',
        'Try again. Egyptian Charioteers, from your hand into battle.',
      ],
    },
    {
      id: 'numbers-band-block',
      kind: 'say',
      bubbles: [
        tim('happy', "3 / 5 and 6 / 8 add up to 9 / 13. Your 9 beats Abishai's toughness of 8, and his 8 cannot beat 13.", atTotals, abishai),
        tim('happy', 'The Charioteers have an ability about an Evil Weapon. No weapon is in this battle, so it does nothing.', atCard(egyptianCharioteers)),
      ],
    },
    {
      id: 'opp-loses-1',
      kind: 'opponent',
      bubble: tim('happy', 'Your opponent has the initiative but nothing to play, so Abishai is defeated. A band works for blockers too!', undefined, abishai),
      actions: [
        { type: 'discard', card: abishai },
        { type: 'concedeBattle', as: 'attacker' },
        // Back from battle, the two blockers go to their own row, under the Heroes.
        { type: 'arrange', card: egyptianArcher, at: EVIL_ROW[0] },
        { type: 'arrange', card: egyptianCharioteers, at: EVIL_ROW[1] },
      ],
    },
    {
      id: 'opp-ends-2',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 3, learner: the band is negated, then a stalemate --------------
    {
      id: 'turn-3',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your turn. These are the three cards you drew.', atCards(...turn3Draw)),
      ],
    },
    {
      id: 'attack-again',
      kind: 'do',
      phase: 'battle',
      // The site owner's line, word for word (2026-11-28).
      bubble: tim('question', "Let's run the banding chain out again since it worked so well last time. Put Deborah the Judge into battle, from your territory this time.", atCard(deborah)),
      allow: { moves: [{ card: deborah, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: deborah, side: LEARNER }],
      notThatOne: [
        'Not quite. Deborah the Judge makes the rescue attempt, so put her into battle.',
        'Deborah the Judge is in your territory. Take her from there and put her into battle.',
        'Try again. Deborah the Judge, from your territory into battle.',
      ],
    },
    {
      id: 'band-again',
      kind: 'do',
      bubble: tim('question', 'Her ability happens again. Bring Samson into battle from your territory.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: BAND_SAMSON_NOT,
    },
    {
      id: 'opp-blocks-negate',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with The Twelve-Fingered Giant, straight from their hand!', undefined, giant),
      actions: [{ type: 'block', character: giant }],
    },
    {
      id: 'read-negate',
      kind: 'say',
      bubbles: [
        tim('happy', 'He is 6 / 12, with six fingers on each hand. I counted twice.', atCard(giant)),
        tim('sad', 'And he has an ability. Under his picture it says: Negate band abilities.', atCard(giant)),
        tim('happy', 'To negate an ability is to undo it. Whatever it did is put back, as if it never happened.', atCard(giant)),
      ],
    },
    {
      // The script acts out the Giant's ability: the band never happened.
      // Without a position Samson goes back to the spot he entered from.
      id: 'band-undone',
      kind: 'opponent',
      abilityEffect: true,
      leavesBattleByAbility: [samson],
      bubble: tim('sad', "Deborah's band is undone, so Samson goes home to your territory. He was never in this battle.", atCard(samson)),
      actions: [
        { type: 'setNote', card: deborah, text: 'Negated' },
        { type: 'moveCard', card: samson, to: myTerritory },
      ],
    },
    {
      id: 'negated-stays',
      kind: 'say',
      bubbles: [
        tim('happy', 'Look at Deborah. Her ability is negated, but she stays in battle and her 4 / 4 still counts.', atCard(deborah)),
        tim('sad', "So it is Deborah alone, 4 / 4, against 6 / 12. The Giant's 6 beats her toughness of 4.", atTotals, giant),
      ],
    },
    {
      id: 'play-strength',
      kind: 'do',
      bubble: tim('question', 'You are losing, so the initiative is yours. Strength matches the brigade of Deborah: put it into battle with her.', atCard(strength)),
      allow: { moves: [{ card: strength, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: strength, side: LEARNER }],
      notThatOne: [
        'Not quite. Play the Strength card, into battle with Deborah.',
        'Take the Strength card from your hand and put it into battle, next to Deborah.',
        'Try again. The Strength card, from your hand into battle.',
      ],
    },
    {
      id: 'stalemate',
      kind: 'say',
      bubbles: [
        tim('happy', "Deborah is 8 / 8 now. The Giant's 6 cannot beat her 8, and her 8 cannot beat his 12.", atTotals, deborah),
        tim('happy', "When neither side's strength can beat the other's toughness, the battle is in a stalemate.", atTotals),
        tim('happy', 'The initiative goes to the player who did not play the last card. You played Strength, so it is theirs.', atBanner, strength),
      ],
    },
    {
      // No action: the opponent has nothing to play. The table's own banner
      // would go on naming the opponent, so from here the step says who may play.
      id: 'opp-passes',
      kind: 'opponent',
      banner: THEY_PASSED,
      bubble: tim('happy', 'They have nothing to play, so they pass. The initiative comes back to you: play another card, or pass too.', atBanner),
      actions: [],
    },
    {
      id: 'end-stalemate',
      kind: 'do',
      banner: THEY_PASSED,
      bubble: tim('question', 'You hold no other enhancement, so you pass as well. When nobody plays, the battle ends: choose End Battle.', atControl('end-battle')),
      allow: { controls: ['end-battle'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: [
        'Not that. Choose End Battle, beside the battle zone.',
        'Nobody can win this battle, so it ends with no winner. Choose End Battle.',
      ],
    },
    {
      // A note stays on a card that goes home to its territory, so the script
      // takes the stamp off Deborah now the battle is over. The Giant came
      // from their hand; he goes to their Evil Characters' row.
      id: 'after-stalemate',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'A stalemate rescues no one and discards no one. Without Strength, Deborah would have been discarded.', atCard(deborah)),
      actions: [
        { type: 'setNote', card: deborah, text: '' },
        { type: 'arrange', card: giant, at: THEIR_EVIL_ROW[0] },
      ],
    },
    {
      // Why the stamp came off (the site owner, 2026-11-28).
      id: 'negate-ends',
      kind: 'say',
      bubbles: [
        tim('happy', 'The battle is over, so Deborah is no longer negated. A negate played in battle usually lasts only until that battle ends.', atCard(deborah)),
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

    // --- Turn 4, opponent: a Dominant takes the learner's blocker --------------
    // The Horsemen's two cards are what make the learner's hand nine at the
    // end of turn 5, and they are drawn before the Horsemen are discarded.
    {
      id: 'opp-attacks-2',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('happy', 'Your opponent draws three cards, and Asahel attacks from their hand. He is only 4 / 4.', undefined, asahel),
      actions: [{ type: 'attack', hero: asahel }],
    },
    {
      // The site owner's words (2026-11-27): the Horsemen "have the potential
      // to beat Asahel", because a battle is not won until nobody plays.
      id: 'read-fast',
      kind: 'say',
      bubbles: [
        tim('happy', "Pharaoh's Horsemen are in your hand. They have the potential to beat Asahel in battle and their ability draws you 2 cards.", atCard(horsemen)),
      ],
    },
    {
      id: 'block-fast',
      kind: 'do',
      bubble: tim('question', "Block with Pharaoh's Horsemen, straight from your hand.", atCard(horsemen)),
      allow: { moves: [{ card: horsemen, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: horsemen, side: LEARNER }],
      notThatOne: [
        "Not quite. The blocker this time is Pharaoh's Horsemen, so put that card into battle.",
        "Take Pharaoh's Horsemen from your hand and put them in the battle zone.",
        "Try again. Pharaoh's Horsemen, from your hand into battle.",
      ],
    },
    {
      // The ring is on the Draw button. On a phone that button is folded away,
      // so the ring falls back to the deck (see LessonLayer); both draw a card.
      id: 'use-ability',
      kind: 'do',
      bubble: tim('question', 'Do what the Horsemen say and draw two cards. Choose Draw, once for each card.', atControl('draw'), horsemen),
      allow: { controls: ['draw'] },
      draws: 2,
      expect: [
        { type: 'cardInZone', card: firstDrawn, zone: 'hand', seat: LEARNER },
        { type: 'cardInZone', card: secondDrawn, zone: 'hand', seat: LEARNER },
      ],
      // No "from your deck" here: the ring is on the Draw button.
      notThatOne: [
        'Not that. Choose Draw to draw a card: the ring shows you where.',
        'The Horsemen say draw two cards. Choose Draw, once for each card.',
      ],
    },
    {
      id: 'numbers-fast',
      kind: 'say',
      bubbles: [
        tim('happy', "Two new cards. And your Horsemen's 7 beats Asahel's toughness of 4, while his 4 cannot beat their 6.", atTotals, horsemen),
      ],
    },
    {
      // The site owner (2026-11-28): "can they play angel of the lord dominant
      // to discard our blocker? Seems like a good time to teach them that
      // trick." The line reads the card out and waits for Next, so it is read
      // before the Horsemen go.
      id: 'opp-plays-dominant',
      kind: 'opponent',
      bubble: tim('surprised', 'They play Angel of the Lord! It is a Dominant, and under its picture it says: Discard an Evil Character.', undefined, angel),
      actions: [{ type: 'playToTerritory', card: angel, at: THEIR_DOMINANT_SPOT }],
      waitForNext: 'after',
    },
    {
      // The opponent carries out its own card: it chooses the target, and the
      // Dominant is discarded once it has been played, as Son of God is.
      id: 'dominant-discards',
      kind: 'opponent',
      leavesBattleByAbility: [horsemen],
      bubble: tim('sad', 'They choose your Horsemen, who go to your discard pile. Then Angel of the Lord is discarded too.', undefined, horsemen),
      actions: [
        { type: 'discard', card: horsemen },
        { type: 'discard', card: angel },
      ],
    },
    {
      id: 'dominant-lesson',
      kind: 'say',
      bubbles: [
        tim('happy', 'Remember, a Dominant can be played at any time. And your opponent has Dominants too!', undefined, angel),
        tim('sad', 'Now nobody blocks Asahel, and a Hero who is not blocked rescues a Lost Soul.', atCard(asahel)),
        // The site owner's line (2026-11-28).
        tim('happy', 'Dominants like Angel of the Lord can be used to easily win battles without enhancements. They are very powerful cards.', undefined, angel),
      ],
    },
    {
      id: 'concede',
      kind: 'do',
      bubble: tim('question', 'Asahel won, so say so. Choose Battle Lost.', atControl('battle-lost'), asahel),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Battle Lost, beside the battle zone.', 'Asahel won this battle. Choose Battle Lost to say so.'],
    },
    {
      id: 'give-soul',
      kind: 'do',
      bubble: tim('question', 'This time you are losing a soul, so you choose. Pick a Lost Soul to give up.', atControl('soul-chooser')),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'souls', seat: OPPONENT, count: 1 }],
      notThatOne: ['Pick one of your Lost Souls to give up.', 'Any one of your Lost Souls will do. They are all worth the same.'],
    },
    {
      id: 'opp-ends-4',
      kind: 'opponent',
      bubble: tim('sad', 'Your opponent has a soul now, and they end their turn.', atZone('land-of-redemption', OPPONENT)),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 5, learner: their band, an enhancement's ability, the hand limit
    {
      id: 'turn-5',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your turn again, and three more cards.', atCards(...turn5Draw)),
        tim('happy', 'The Twelve-Fingered Giant is still over there, and he would undo a band again.', atCard(giant)),
      ],
    },
    {
      id: 'attack-alone',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'So instead of sending Deborah and Samson, just send Samson into battle.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: SAMSON_FROM_TERRITORY_NOT,
    },
    {
      // The Archer, who does the banding, takes the place nearest the middle,
      // and the Charioteers the place outside him (the site owner, 2026-11-28).
      id: 'opp-band-blocks',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with Philistine Archer, who says: May band to a Philistine. Philistine Charioteers join him, both from their hand!', undefined, philistineArcher),
      actions: [
        { type: 'block', character: philistineArcher },
        { type: 'block', character: philistineCharioteers, at: THEIR_OUTER_PLACE },
      ],
    },
    {
      id: 'their-band',
      kind: 'say',
      bubbles: [
        // The site owner's sentence (2026-11-28), with the card's name as printed.
        tim('happy', "He probably doesn't want to band to The Twelve-Fingered Giant, since that would undo his own band.", atCard(giant)),
        tim('happy', 'Together they are 9 / 13, and Samson is 10 / 10. Neither side can beat the other, so it is a stalemate.', atTotals, philistineCharioteers),
        tim('happy', 'They played the last card, so the initiative is yours.', atBanner),
      ],
    },
    {
      // Both lines ring the Dagger, the card they are about (the site owner,
      // 2026-11-28), so the learner may play it from the first of them.
      id: 'read-weapon',
      kind: 'say',
      bubbles: [
        tim('happy', `You drew Ehud's Dagger, a good enhancement ${GOOD_ENH}. It is gold like Samson, and adds 2 / 0, which makes him 12 / 10.`, atCard(dagger)),
        tim('happy', '12 is still short of 13. But under its picture it says: Discard an evil character.', atCard(dagger)),
      ],
    },
    {
      id: 'play-weapon',
      kind: 'do',
      bubble: tim('question', "An enhancement's ability happens when it is played. Play Ehud's Dagger on Samson: put it into battle with him.", atCard(dagger)),
      allow: { moves: [{ card: dagger, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: dagger, side: LEARNER }],
      notThatOne: [
        "Not quite. Play Ehud's Dagger, into battle with Samson.",
        "Take Ehud's Dagger from your hand and put it into battle, next to Samson.",
        "Try again. Ehud's Dagger, from your hand into battle.",
      ],
    },
    {
      // The script puts the Dagger on Samson the moment it is played, the way
      // the table shows a weapon its warrior carries: tucked in behind him,
      // wherever the learner set it down (the site owner, 2026-11-28: left
      // where it was dropped, on Samson's corner, it "looks really weird").
      // By the rules it becomes his to keep when the battle ends (see the top
      // of this file); attached now, it goes home with him then.
      id: 'wield-weapon',
      kind: 'opponent',
      abilityEffect: true,
      banner: YOU_CHOOSE,
      bubble: tim('happy', `Ehud's Dagger is a weapon ${WEAPON}, so Samson carries it: it tucks in behind him.`, atCards(samson, dagger), dagger),
      actions: [{ type: 'equip', weapon: dagger, on: samson }],
    },
    {
      // The numbers say a stalemate with the opponent to play, while the
      // learner is carrying out the Dagger's ability.
      id: 'choose-target',
      kind: 'say',
      banner: YOU_CHOOSE,
      bubbles: [
        tim('happy', "Whoever plays a card chooses its target, so the choice is yours. Samson's 12 beats either of them alone.", atCards(philistineArcher, philistineCharioteers), dagger),
      ],
    },
    {
      // The learner's own choice (the site owner, 2026-11-28): either of the
      // two in battle. Samson's 12 beats the Archer's toughness of 5 and the
      // Charioteers' 8, and neither one's strength (3, 6) beats his 10, so the
      // battle is won whichever is left. The Giant in their territory is a
      // fair thing to try (the Dagger's words would allow it), and it has a
      // line of its own; turn 7 is when he goes.
      // Either discard pile is allowed: on a phone the learner's own side is
      // offered first, and a discarded card goes to its owner's pile anyway.
      id: 'discard-target',
      kind: 'do',
      banner: YOU_CHOOSE,
      leavesBattleByAbility: [philistineCharioteers, philistineArcher],
      bubble: tim('question', "Choose Philistine Archer or Philistine Charioteers, and put that card in your opponent's discard pile.", atCards(philistineArcher, philistineCharioteers), dagger),
      allow: {
        moves: [
          { card: philistineCharioteers, from: theirBattleSide, to: theirDiscard },
          { card: philistineCharioteers, from: theirBattleSide, to: myDiscard },
          { card: philistineArcher, from: theirBattleSide, to: theirDiscard },
          { card: philistineArcher, from: theirBattleSide, to: myDiscard },
        ],
      },
      expect: [
        {
          type: 'anyOf',
          of: [
            { type: 'cardInZone', card: philistineCharioteers, zone: 'discard', seat: OPPONENT },
            { type: 'cardInZone', card: philistineArcher, zone: 'discard', seat: OPPONENT },
          ],
        },
      ],
      notThatOne: [
        "Not quite. Put Philistine Archer or Philistine Charioteers in your opponent's discard pile.",
        "A discarded card goes to its owner's pile. Put Philistine Archer or Philistine Charioteers in your opponent's.",
        "Try again. Philistine Archer or Philistine Charioteers, from the battle to your opponent's discard pile.",
      ],
      notThisCard: [
        { card: giant, line: 'Leave the Giant for later and focus on winning this battle. Discard Philistine Archer or Philistine Charioteers.' },
      ],
    },
    {
      id: 'numbers-weapon',
      kind: 'say',
      bubbles: [
        tim('happy', "Samson's 12 beats the one that is left, which cannot beat his 10. The numbers could not win this battle, but the ability did.", atTotals, samson),
      ],
    },
    {
      // Weapons and warriors (the site owner's review, 2026-11-27). Both cards
      // carry a small shield under the corner box; the rules are quoted at the
      // top of this file.
      id: 'weapon-class',
      kind: 'say',
      bubbles: [
        tim('happy', `Look under the corner box of Ehud's Dagger: this icon ${WEAPON} marks a weapon.`, atCard(dagger)),
        tim('happy', `Samson has this icon ${WARRIOR}, which makes him a warrior. A warrior may keep one weapon when the battle ends.`, atCard(samson)),
      ],
    },
    {
      id: 'win-2',
      kind: 'do',
      bubble: tim('question', 'Your opponent has the initiative, but nothing to play. Choose Win Battle.', atControl('win-battle'), samson),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Samson is beating their last blocker'),
    },
    {
      // Whichever of the two the learner left in battle is the one defeated.
      // The other is in the discard pile already, and that action is passed
      // over as done.
      id: 'soul-2',
      kind: 'opponent',
      bubble: tim('happy', 'Their last blocker is defeated, and your opponent gives up another Lost Soul. Two rescued, two to go!'),
      actions: [
        { type: 'discard', card: philistineCharioteers },
        { type: 'discard', card: philistineArcher },
        { type: 'chooseSoul', soul: theirSecondSoul },
      ],
    },
    {
      id: 'keep-weapon',
      kind: 'say',
      bubbles: [
        tim('happy', "Samson took Ehud's Dagger home with him. When he next enters battle carrying it, its ability happens again.", atCards(samson, dagger), dagger),
      ],
    },
    {
      id: 'hand-limit',
      kind: 'say',
      bubbles: [
        tim('happy', 'One more rule. You hold nine cards, and at the end of your turn you may keep only eight.', atZone('hand', LEARNER)),
      ],
    },
    {
      id: 'place-for-limit',
      kind: 'do',
      bubble: tim('question', 'You may discard a card, or put a character in your territory. Put Gideon there, and you keep him.', atCard(gideon)),
      allow: { moves: [{ card: gideon, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: gideon, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Take Gideon from your hand and put him in your territory.',
        'Gideon goes in your territory, the area marked Territory on your side of the table.',
        'Try again. Gideon, from your hand into your territory.',
      ],
    },
    {
      id: 'end-turn-5',
      kind: 'do',
      bubble: tim('question', 'Eight cards, so you may end your turn. Choose End Turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 6, opponent: no attack ----------------------------------------
    {
      id: 'opp-waits',
      kind: 'opponent',
      phase: 'preparation',
      // The site owner's words (2026-11-28), over this line and the next.
      bubble: tim('happy', 'Your opponent puts Philistine Governors in their territory and makes no rescue attempt for the turn. Their hand must be really weak!', atCard(governors)),
      actions: [
        // Beside the Giant, in their Evil Characters' row.
        { type: 'playToTerritory', card: governors, at: THEIR_EVIL_ROW[1] },
        // Gideon takes his place in the Heroes' row.
        { type: 'arrange', card: gideon, at: HERO_ROW[2] },
      ],
      waitForNext: 'after',
    },
    {
      id: 'no-attack',
      kind: 'say',
      bubbles: [
        tim('happy', 'Sometimes it can be smart not to make a rescue attempt.'),
      ],
    },
    {
      id: 'opp-ends-6',
      kind: 'opponent',
      bubble: tim('happy', 'So they end their turn.'),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 7, learner: the weapon again, the learner's negate, Son of God -
    {
      // Son of God is drawn here and held for one battle, as in the first
      // lesson. The last line is the site owner's, with the count made true
      // for a game to four; it rings Samson, whom the next step asks for.
      id: 'turn-7',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your turn, and three new cards.', atCards(...turn7Draw)),
        tim('happy', 'You drew Son of God again! Hold it in your hand for the right moment, as you did last time.', atCard(sonOfGod)),
        tim('happy', 'One more rescue and Son of God can win the game. So send Samson again, even though you could attack with any of your Heroes.', atCard(samson)),
      ],
    },
    {
      // The Dagger is attached to Samson, so the table takes it into battle
      // with him.
      id: 'attack-last',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', "Put Samson into battle from your territory. Ehud's Dagger goes with him.", atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: SAMSON_FROM_TERRITORY_NOT,
    },
    {
      // A weapon's ability happens again when its warrior enters battle
      // carrying it, before any block. With no location on the card, "Discard
      // an evil character." may take one from anywhere in play (the rules are
      // quoted at the top of this file). The table's own banner here would
      // say "No blocker in battle".
      id: 'weapon-again',
      kind: 'say',
      banner: YOU_CHOOSE,
      bubbles: [
        tim('happy', "Samson entered battle carrying Ehud's Dagger, so its ability happens again: Discard an evil character.", atCards(samson, dagger), dagger),
        tim('happy', 'Nobody has blocked yet. But the Dagger may pick any Evil Character in play: in battle or in a territory.', atZone('territory', OPPONENT), dagger),
      ],
    },
    {
      // Either discard pile is allowed, as on turn 5.
      id: 'discard-again',
      kind: 'do',
      banner: YOU_CHOOSE,
      bubble: tim('question', "The Twelve-Fingered Giant gave us problems. Let's get rid of him once and for all. Use the discard ability of Ehud's Dagger to discard him.", atCard(giant)),
      allow: {
        moves: [
          { card: giant, from: theirTerritory, to: theirDiscard },
          { card: giant, from: theirTerritory, to: myDiscard },
        ],
      },
      expect: [{ type: 'cardInZone', card: giant, zone: 'discard', seat: OPPONENT }],
      notThatOne: [
        "Not quite. Take The Twelve-Fingered Giant from their territory and put him in your opponent's discard pile.",
        "A discarded card goes to its owner's pile. Put The Twelve-Fingered Giant in your opponent's discard pile.",
        "Try again. The Twelve-Fingered Giant, from their territory to your opponent's discard pile.",
      ],
    },
    {
      // A block, then the numbers, then the initiative: only then a card.
      id: 'opp-blocks-last',
      kind: 'opponent',
      bubble: tim('happy', 'They block with Philistine Governors, from their territory. At 2 / 4 they are losing, so the initiative is theirs.', atBanner, governors),
      actions: [{ type: 'block', character: governors, at: THEIR_OUTER_PLACE }],
    },
    {
      // Its own step, so the banner changes when Sword lands and not when the
      // Governors block. By the numbers the opponent is still losing; by the
      // rules the learner now has one chance to answer.
      id: 'opp-plays-sword',
      kind: 'opponent',
      banner: ONE_CHANCE,
      bubble: tim('surprised', `They play Sword, an evil enhancement ${EVIL_ENH} and a weapon ${WEAPON}. It adds 3 / 4, and under its picture it says: Discard a card.`, undefined, sword),
      actions: [{ type: 'playEnhancement', card: sword, on: governors }],
    },
    {
      id: 'one-chance',
      kind: 'say',
      banner: ONE_CHANCE,
      bubbles: [
        tim('sad', 'Whoever plays a card chooses its target, and they choose Samson.', atCard(samson)),
        // The site owner's words (2026-11-28), over two lines.
        tim('happy', `That would leave you with no Hero ${CROSS} in battle. When that happens, you get one chance to stop it.`, atBanner),
        tim('happy', 'It is called "Special Initiative." It only happens when your last character is being removed from battle.', atBanner),
      ],
    },
    {
      id: 'play-negate',
      kind: 'do',
      banner: ONE_CHANCE,
      bubble: tim('question', `The Sword of Gideon ${GOOD_ENH} says: Negate an Evil Enhancement ${EVIL_ENH}. Play it on Samson: put it into battle with him.`, atCard(swordOfGideon)),
      allow: { moves: [{ card: swordOfGideon, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: swordOfGideon, side: LEARNER }],
      notThatOne: [
        'Not quite. Play The Sword of Gideon, into battle with Samson.',
        'Take The Sword of Gideon from your hand and put it into battle, next to Samson.',
        'Try again. The Sword of Gideon, from your hand into battle.',
      ],
    },
    {
      // Sword leaves play with the battle, which takes the stamp off by itself.
      id: 'negated',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Their Sword is negated. Its ability never happened, so Samson stays in battle.', atCard(sword)),
      actions: [{ type: 'setNote', card: sword, text: 'Negated' }],
    },
    {
      id: 'negate-stays',
      kind: 'say',
      bubbles: [
        tim('happy', 'A negated card is not removed. It stays on the table, and its numbers still count.', atCard(sword)),
        tim('happy', "So the Governors are 5 / 8. Samson, with Ehud's Dagger and The Sword of Gideon, is 14 / 12.", atTotals, governors),
        tim('happy', 'His 14 beats their toughness of 8, and their 5 cannot beat his 12.', atTotals),
      ],
    },
    {
      id: 'win-3',
      kind: 'do',
      bubble: tim('question', 'They have the initiative, and nothing more to play. Choose Win Battle.', atControl('win-battle'), samson),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Samson beat the Governors'),
    },
    {
      id: 'soul-3',
      kind: 'opponent',
      bubble: tim('happy', 'The Governors are defeated, and your opponent gives up a third Lost Soul.', undefined, governors),
      actions: [
        { type: 'discard', card: governors },
        { type: 'chooseSoul', soul: theirThirdSoul },
      ],
    },
    {
      // The Sword of Gideon is a weapon too. A warrior keeps one, and which
      // one is his player's choice (the site owner, 2026-11-28); the lesson
      // keeps the Dagger, so the table discarded the other with the battle.
      id: 'one-weapon',
      kind: 'say',
      bubbles: [
        tim('happy', `A warrior keeps one weapon ${WEAPON}, and you choose which. Here we keep Ehud's Dagger, so The Sword of Gideon is discarded.`, atCards(samson, dagger), swordOfGideon),
      ],
    },

    // --- Son of God ends the game, told as the first lesson tells it ---------
    {
      id: 'why-dominant',
      kind: 'say',
      bubbles: [
        tim('happy', 'Three souls rescued, and one to go.', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'This is the moment for Son of God. Under its picture it says: Rescue a Lost Soul.', atCard(sonOfGod)),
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
        tim('happy', 'That is the game! You rescued three souls in battle, and the fourth with Son of God.', atZone('land-of-redemption', LEARNER), sonOfGod),
        tim('happy', 'Next lesson, we will learn about prevent and interrupt, two more crucial terms in Redemption. Good game!'),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Four Lost Souls rescued. You won again!'),
      // A few words each: the end screen shows them on one line (six ran to two).
      learned: ['Banding', 'Negate', 'Stalemates', 'Weapons', 'The hand limit'],
      // Not "Next lesson": there is none to start yet, and the end screen has
      // a button with those words when there is.
      note: 'Still to come: prevent and interrupt, two more crucial terms in Redemption.',
    },
  ],
};
