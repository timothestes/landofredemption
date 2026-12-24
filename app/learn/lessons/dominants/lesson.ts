// The fourth lesson: Dominants. A short game to four Lost Souls, as the first
// three are, the last two taken by Son of God and the New Jerusalem that
// copies it. Both decks in dealt order, eight-card opening hands, the steps,
// and everything BaboonyTim says. Design, signed off by the reviewer Tim asked
// for: docs/superpowers/specs/2026-11-28-learn-lesson-4-design.md.
//
// His lines follow the earlier lessons' rules: one or two short sentences (a
// card's own words, read out, count as one), the outcome and never the
// gesture, the whole instruction again in every "not that one" line, and a
// card shown in the preview whenever a line names one. He reads a card's
// ability aloud before it is used.
//
// The game, turn by turn (the learner's souls / the opponent's). Revision 3,
// after the site owner's review: blue Genesis heroes against brown Genesis
// foes, Action Priority, and Burial. Revision 4 (Tim's review of 2026-11-30,
// docs/superpowers/specs/2026-11-30-learn-lessons-4-5-review.md): the
// opponent's Heroes are White (the Exodus) instead of purple, and Action
// Priority is asked for and granted on the table: the toolbar's Priority
// button, and the centre prompt where the other seat asks.
//   1  learner   Jacob attacks; Esau, his brother, blocks. Jacob's Ladder,
//                then their Esau's Anger. Pillar of Fire puts Esau's Anger
//                under their deck, numbers and all.                     1 / 0
//   2  opponent  Laban goes in their territory. Joshua attacks; nothing in
//                the learner's hand can block him. They have the first
//                chance to play a Dominant (Action Priority): the learner
//                asks with Priority, they pass by granting it, and the
//                learner's Christian Martyr discards him on their turn.
//   3  learner   Jacob attacks; Laban blocks from their territory: a
//                stalemate. Angel of the Lord discards him. The learner keeps
//                its Dominants; they ask for priority, the learner grants it,
//                and they play the Christian Martyr they held: Jacob goes,
//                and the battle with him.
//   4  opponent  Caleb attacks; Tall Egyptian blocks. Hands Held Up, then
//                Ruthless, then their Pillar of Fire puts Ruthless under the
//                learner's deck. The learner asks for priority, they grant
//                it, and the learner's Burial puts both its Lost Souls under
//                its deck: Caleb wins and rescues nobody.               1 / 0
//   5  learner   New Jerusalem is drawn. Abraham rescues one in battle; then,
//                in the Discard Phase, Son of God takes the third and New
//                Jerusalem, copying it, the fourth.                      4 / 0
//
// Every idea comes round more than once: a Dominant in battle (Pillar of Fire
// both ways, Angel of the Lord, Christian Martyr, Burial), on the other
// player's turn after Action Priority (Christian Martyr both ways, Burial),
// out of battle (the last two rescues), held for the moment it counts (Son of
// God, Burial, and their Christian Martyr), and Special Initiative, which
// allows only an enhancement, with no answer to a Dominant (both ways).
//
// The rules, checked against the official rules (REG 11.1, page numbers as
// printed on the pages):
//   - "A Dominant can be played at any time on the active player's turn
//     regardless of initiative provided no effects are resolving. Dominants
//     are discarded after they are played" (Dominant, p. 103). None in the
//     Pre-Game Phase (p. 117). Lamb, good; grim reaper, evil (p. 98).
//   - "The priority to play a Dominant is laid out under Action Priority"
//     (p. 103): the active player has it first, then the other player, in
//     the Battle Phase "regardless of initiative" (Action Priority, p. 90).
//   - "All abilities on Dominants cannot be negated": no interrupt, prevent
//     or negate affects them (Cannot be Negated, p. 18). Special Initiative
//     lets a player "play an Enhancement that will interrupt or negate" the
//     removal (p. 122): not a Dominant, and nothing that can interrupt or
//     negate one.
//   - One battle a turn (Battle Phase, p. 94).
//   - Underdeck: "moves cards to the bottom of their owner's deck" (p. 84).
//     Burial underdecks Lost Souls; with none in the learner's Land of
//     Bondage, Battle Lost ends the battle with no soul to give up
//     (resolve_battle, spacetimedb/src/index.ts).
//   - New Jerusalem's "last good Dominant played during this phase" is
//     targeted "regardless of the current location of those cards, but can
//     only target cards played in the current phase" (Targeting, p. 12), so
//     it copies Son of God from the discard pile (Copy, p. 37). Son of God is
//     discarded first: a player controls one Dominant at a time (p. 104).
//
// Abilities are not carried out by the table. The learner or the script acts
// each one out with ordinary moves. The learner discards their own Dominant on
// turns 1 and 2; from turn 3 the script does it (`abilityEffect`), to keep the
// pace. The opponent carries out its own Dominants: it chooses the target.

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
  JOSHUA,
  ABRAHAM,
  ANGEL_OF_THE_LORD,
  MIRIAM,
  CALEB,
  BURIAL,
  CHRISTIAN_MARTYR,
  MOSES,
  EGYPTIAN_HARVESTERS,
  EGYPTIAN_SOOTHSAYERS,
  BEZALEL,
  JETHRO,
  ESAU,
  ESAUS_ANGER,
  HANNAH,
  SEVENTY_ELDERS,
  ISAAC,
  ISHBIBENOB,
  JACOB,
  JACOBS_LADDER,
  AARON,
  LABAN,
  LAHMI,
  LOST_SOUL_CAPTIVE,
  LOST_SOUL_LOST_BOY,
  LOST_SOUL_PRISONER,
  LOST_SOUL_SHEPHERDS,
  LOST_SOUL_SHUT_DOOR,
  LOST_SOUL_WIDOW,
  NEW_JERUSALEM,
  NO_BLACKSMITHS,
  PALE_GREEN_ENHANCEMENT,
  PHARAOHS_BUTLER,
  PHILISTINE_GOVERNORS,
  PILLAR_OF_FIRE,
  HANDS_HELD_UP,
  SAMSONS_STRENGTH,
  SERVANTS_OF_ACHISH,
  SON_OF_GOD,
  TALL_EGYPTIAN,
} from '../cards';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;

// ---------------------------------------------------------------------------
// The decks, top card first
// ---------------------------------------------------------------------------
// The deal is not shuffled. Lost Souls drawn on the way to a hand go to the
// Land of Bondage and are replaced. After the deal every line is one turn's
// draw of three cards (a soul on top of them is extra). There is no draw on
// the first turn.
//
// What each hand holds is what makes BaboonyTim's lines true, and the
// whole-script test checks each of these:
//   - Turn 1: Jacob's Ladder is the learner's only good enhancement, and it
//     holds no Angel of the Lord (that would discard Esau outright). Esau's
//     Anger is the opponent's only enhancement, and it holds no Dominant
//     (Christian Martyr would take Jacob).
//   - Turn 2: Pharaoh's Butler is the learner's only Evil Character in hand
//     (no Pharaoh, Hard Hearted: "Protected from lone heroes" would make a
//     block that saves the soul). The opponent holds no interrupt or negate,
//     and holds Christian Martyr when it passes Action Priority.
//   - Turn 3: Laban is the only character in the opponent's territory. It
//     holds Christian Martyr, no enhancement, and no other Dominant. The
//     learner holds no good enhancement and no enhancement that interrupts
//     or negates, so Angel of the Lord is its answer; it holds Son of God
//     and Burial, which Special Initiative cannot use.
//   - Turn 4: Ruthless is the learner's only evil enhancement, Hands Held Up
//     the opponent's only good one; after Pillar of Fire the opponent holds
//     no Dominant. The learner's Land of Bondage holds Prisoner and Shut Door.
//   - Turn 5: the opponent holds no enhancement, no Dominant and no blocker
//     that beats Abraham, and three souls are in its Land of Bondage.
//   - Moses (10 / 10) is never drawn: on turn 4 Caleb must be the biggest
//     Hero the opponent has, or "why not attack with Moses?" has no answer.
//   - Hands are eight or fewer at the end of each turn.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand.
  LOST_SOUL_PRISONER, LOST_SOUL_SHUT_DOOR,
  JACOB, JACOBS_LADDER, PILLAR_OF_FIRE, SON_OF_GOD, CHRISTIAN_MARTYR, PHARAOHS_BUTLER, BURIAL, ABRAHAM,
  // Turn 3.
  ANGEL_OF_THE_LORD, TALL_EGYPTIAN, PALE_GREEN_ENHANCEMENT,
  // Turn 5: the Dominant that copies Son of God.
  NEW_JERUSALEM, ISAAC, HANNAH,
  // Never drawn. They keep the deck from running out. Ruthless and the two
  // Lost Souls end up under them on turn 4.
  EGYPTIAN_SOOTHSAYERS, SAMSONS_STRENGTH, EGYPTIAN_HARVESTERS,
];

const OPPONENT_DECK: LessonCard[] = [
  LOST_SOUL_WIDOW, LOST_SOUL_LOST_BOY,
  ESAU, ESAUS_ANGER, JOSHUA, LABAN, CALEB, MIRIAM, AARON, SEVENTY_ELDERS,
  // Turn 2: a soul, and the Christian Martyr it holds for turn 3.
  LOST_SOUL_CAPTIVE,
  CHRISTIAN_MARTYR, PHILISTINE_GOVERNORS, SERVANTS_OF_ACHISH,
  // Turn 4: the fourth soul, Hands Held Up and Pillar of Fire.
  LOST_SOUL_SHEPHERDS,
  HANDS_HELD_UP, PILLAR_OF_FIRE, BEZALEL,
  // Never drawn.
  MOSES, JETHRO, LAHMI, NO_BLACKSMITHS, ISHBIBENOB,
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
const GOOD_ENH = LINE_ICONS.goodEnhancement.char;
const EVIL_ENH = LINE_ICONS.evilEnhancement.char;
const LAMB = LINE_ICONS.goodDominant.char;
const REAPER = LINE_ICONS.evilDominant.char;

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myDiscard = { zone: 'discard', seat: LEARNER } as const;
const myRedemption = { zone: 'land-of-redemption', seat: LEARNER } as const;
const myBondage = { zone: 'land-of-bondage', seat: LEARNER } as const;
const theirBattleSide = { zone: 'battle', seat: OPPONENT } as const;
const theirDiscard = { zone: 'discard', seat: OPPONENT } as const;
const theirBondage = { zone: 'land-of-bondage', seat: OPPONENT } as const;

const jacob = mine(JACOB);
const ladder = mine(JACOBS_LADDER);
const myPillar = mine(PILLAR_OF_FIRE);
const sonOfGod = mine(SON_OF_GOD);
const myMartyr = mine(CHRISTIAN_MARTYR);
const butler = mine(PHARAOHS_BUTLER);
const burial = mine(BURIAL);
const abraham = mine(ABRAHAM);
const angel = mine(ANGEL_OF_THE_LORD);
const tallEgyptian = mine(TALL_EGYPTIAN);
const ruthless = mine(PALE_GREEN_ENHANCEMENT);
const newJerusalem = mine(NEW_JERUSALEM);
// The learner's two Lost Souls, which Burial puts under its deck on turn 4.
const prisoner = mine(LOST_SOUL_PRISONER);
const shutDoor = mine(LOST_SOUL_SHUT_DOOR);
// The three cards of each of the learner's turn draws, as they lie in the hand.
const turn3Draw = [angel, tallEgyptian, ruthless];
const turn5Draw = [newJerusalem, mine(ISAAC), mine(HANNAH)];

const esau = theirs(ESAU);
const esausAnger = theirs(ESAUS_ANGER);
const joshua = theirs(JOSHUA);
const laban = theirs(LABAN);
const caleb = theirs(CALEB);
const theirMartyr = theirs(CHRISTIAN_MARTYR);
const handsHeldUp = theirs(HANDS_HELD_UP);
const theirPillar = theirs(PILLAR_OF_FIRE);
// The order the opponent's souls leave in. The last two go without a battle.
const theirFirstSoul = theirs(LOST_SOUL_WIDOW);
const theirSecondSoul = theirs(LOST_SOUL_LOST_BOY);
const theirThirdSoul = theirs(LOST_SOUL_CAPTIVE);
const theirFourthSoul = theirs(LOST_SOUL_SHEPHERDS);

// Where the opponent sets its Dominant down for the moment it is in play (the
// second lesson's spot). The table lays every other card out by itself.
const THEIR_DOMINANT_SPOT = { x: 0.6, y: 0.3 };

// The banner lines for the places the numbers alone would say the wrong
// thing. About 30 characters fit between the cards on a phone.
const THEIR_ONE_CHANCE = 'Special Initiative: Opponent';
const ONE_CHANCE = 'Special Initiative: You';

const END_TURN_NOT = ["There's nothing else to do this turn. Choose End Turn.", "End Turn starts your opponent's turn. Choose it now."];
const winNot = (why: string) => ['Not that one. Choose Win Battle, next to the battle zone.', `${why}, so you won the battle! Choose Win Battle.`];
const THEY_END_TURN = "They don't have anything else to do, so they end their turn.";
// Asking for priority is about a Dominant: enhancements in battle go by the
// initiative (Action Priority, REG 11.1 p. 90), as Ruthless does on turn 4.
const PRIORITY_NOT = (dominant: string) => [
  'Not quite. Choose Priority, to ask for your chance to play a Dominant.',
  'Ask for priority first. Choose Priority.',
  `Try again. Choose Priority, then you can play ${dominant}.`,
];

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const dominantsLesson: Lesson = {
  id: 'dominants',
  learnerSeat: LEARNER,
  firstSeat: LEARNER,
  seats: [
    { displayName: 'You', deck: LEARNER_DECK, handSize: 8 },
    { displayName: 'Opponent', deck: OPPONENT_DECK, handSize: 8 },
  ],

  stopped: tim('sad', "Something went wrong. Restart the lesson and we'll try again."),

  // The toolbar's Priority button, taught on turns 2 and 4.
  tableButtons: ['priority'],

  steps: [
    // --- Start --------------------------------------------------------------
    {
      id: 'welcome',
      kind: 'say',
      bubbles: [
        tim('happy', "Welcome back! It's me, BaboonyTim."),
        tim('happy', "Last lesson taught about prevent and interrupt. Today we'll learn about Dominants, the cards that no negate can stop!"),
        tim('happy', 'Just like before, the first person to rescue 4 Lost Souls wins.'),
      ],
    },

    // --- Turn 1, learner: a Dominant in battle, in place of an enhancement ---
    {
      id: 'attack-1',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', "Let's attack! Put Jacob into battle, straight from your hand.", atCard(jacob)),
      allow: { moves: [{ card: jacob, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: jacob, side: LEARNER }],
      notThatOne: [
        'Not quite. Jacob makes the rescue attempt, so put him into battle.',
        'Take Jacob from your hand and put him in the battle zone.',
        'Try again. Move Jacob from your hand into battle.',
      ],
    },
    {
      id: 'opp-blocks-1',
      kind: 'opponent',
      bubble: tim('surprised', "They block with Esau, Jacob's brother, from their hand! He's 12 / 12.", undefined, esau),
      actions: [{ type: 'block', character: esau }],
    },
    {
      id: 'numbers-1',
      kind: 'say',
      bubbles: [
        tim('sad', "Esau's strength 12 beats Jacob's toughness 10, and Jacob's strength 10 can't beat Esau's toughness 12.", atTotals, esau),
        tim('happy', "You're losing, so it's your initiative. That means you can play an enhancement.", atBanner),
      ],
    },
    {
      id: 'play-ladder',
      kind: 'do',
      bubble: tim('question', `Jacob's Ladder is a good enhancement ${GOOD_ENH} that matches the brigade of Jacob. Put it into battle with him.`, atCard(ladder)),
      allow: { moves: [{ card: ladder, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: ladder, side: LEARNER }],
      notThatOne: [
        "Not quite. Play Jacob's Ladder, into battle with Jacob.",
        "Take Jacob's Ladder from your hand and put it into battle, next to Jacob.",
        "Try again. Move Jacob's Ladder from your hand into battle.",
      ],
    },
    {
      id: 'numbers-ladder',
      kind: 'say',
      bubbles: [
        tim('happy', "Jacob is 14 / 14 now. His strength 14 beats Esau's toughness 12, and Esau's strength 12 can't beat Jacob's toughness 14.", atTotals, jacob),
        tim('happy', "Esau is losing, so it's their initiative.", atBanner, esau),
      ],
    },
    {
      id: 'opp-plays-anger',
      kind: 'opponent',
      bubble: tim('surprised', `They play Esau's Anger, an evil enhancement ${EVIL_ENH}. Esau is 15 / 15.`, undefined, esausAnger),
      actions: [{ type: 'playEnhancement', card: esausAnger, on: esau }],
    },
    {
      id: 'numbers-anger',
      kind: 'say',
      bubbles: [
        tim('sad', "Esau's strength 15 beats Jacob's toughness 14, and Jacob's strength 14 can't beat Esau's toughness 15.", atTotals, esau),
        tim('happy', "You're losing again, so it's your initiative.", atBanner),
      ],
    },
    {
      id: 'read-dominant',
      kind: 'say',
      bubbles: [
        tim('happy', `A Dominant ${LAMB} isn't played on a character. You play it from your hand, it does what it says, and then it's discarded.`),
        tim('happy', `Pillar of Fire is a good Dominant ${LAMB}. Its special ability says: Underdeck an evil card (except a character).`, undefined, myPillar),
      ],
    },
    {
      id: 'why-pillar',
      kind: 'say',
      bubbles: [
        tim('happy', "Underdecking a card takes away its numbers too. And a Dominant can't be negated, so nothing can undo it!", atCard(myPillar)),
      ],
    },
    {
      id: 'play-pillar',
      kind: 'do',
      bubble: tim('question', "Let's play Pillar of Fire! Put it in your territory.", atCard(myPillar)),
      allow: { moves: [{ card: myPillar, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: myPillar, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Pillar of Fire by putting it in your territory.',
        'Take Pillar of Fire from your hand and put it in your territory.',
        'Try again. Move Pillar of Fire from your hand into your territory.',
      ],
    },
    {
      // The card menu, met in the third lesson. The hint under the line says
      // how to open it with a mouse or on a phone.
      id: 'underdeck-anger',
      kind: 'do',
      bubble: {
        ...tim('question', "Put Esau's Anger on the bottom of their deck. Open its card menu and choose Bottom of Deck.", atCard(esausAnger)),
        hint: 'card-menu',
      },
      allow: { menu: [{ card: esausAnger, from: theirBattleSide, item: 'bottom-of-deck' }] },
      expect: [{ type: 'cardInZone', card: esausAnger, zone: 'deck', seat: OPPONENT }],
      notThatOne: [
        "Not quite. Open the card menu of Esau's Anger and choose Bottom of Deck.",
        "Esau's Anger goes on the bottom of their deck. Open its card menu and choose Bottom of Deck.",
        "Try again. Esau's Anger: card menu, then Bottom of Deck.",
      ],
      notThisCard: [
        { card: esau, line: "Pillar of Fire can't take a character. Open the card menu of Esau's Anger and choose Bottom of Deck." },
      ],
    },
    {
      id: 'discard-pillar',
      kind: 'do',
      bubble: tim('question', "Dominants are discarded once they're played. Put Pillar of Fire in your discard pile.", atCard(myPillar)),
      allow: { moves: [{ card: myPillar, from: myTerritory, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: myPillar, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Pillar of Fire has been played, so put it in your discard pile.',
        'Take Pillar of Fire from your territory and put it in your discard pile.',
        'Try again. Move Pillar of Fire from your territory to your discard pile.',
      ],
    },
    {
      id: 'numbers-pillar',
      kind: 'say',
      bubbles: [
        tim('happy', "Esau is back to 12 / 12. Jacob's strength 14 beats toughness 12, and Esau's strength 12 can't beat toughness 14.", atTotals, esau),
      ],
    },
    {
      id: 'win-1',
      kind: 'do',
      bubble: tim('question', "It's their initiative, but they don't have anything to play. They lose the battle, so choose Win Battle!", atControl('win-battle'), esau),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Jacob beats Esau'),
    },
    {
      id: 'soul-1',
      kind: 'opponent',
      bubble: tim('happy', 'Esau is defeated, and your opponent gives up a Lost Soul. One rescued, three to go!', undefined, esau),
      actions: [
        { type: 'discard', card: esau },
        { type: 'chooseSoul', soul: theirFirstSoul },
      ],
    },
    {
      // The second and third bubbles are one sentence the site owner wrote
      // (2026-11-28), split where it runs past a bubble.
      id: 'hold-son-of-god',
      kind: 'say',
      bubbles: [
        tim('happy', 'You have another good Dominant, Son of God. Its special ability says: Rescue a Lost Soul.', atCard(sonOfGod)),
        tim('happy', 'You could play it now. But it cannot be negated and works at any time, so many keep it for the winning soul,', atCard(sonOfGod)),
        tim('happy', 'or if they need to get down to the 8 card hand size limit.', atCard(sonOfGod)),
      ],
    },
    {
      id: 'end-turn-1',
      kind: 'do',
      bubble: tim('question', "Let's hold on to it for now. That's everything for this turn, so choose End Turn.", atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 2, opponent: Action Priority, then a Dominant on their turn ---
    {
      id: 'opp-prepares-2',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', "Your opponent draws three cards and puts Laban in their territory. He's 6 / 12.", undefined, laban),
      actions: [{ type: 'playToTerritory', card: laban }],
      waitForNext: 'after',
    },
    {
      id: 'opp-attacks-2',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', "Joshua attacks from their hand, and he's 8 / 8. Watch out!", undefined, joshua),
      actions: [{ type: 'attack', hero: joshua }],
    },
    {
      id: 'no-block-2',
      kind: 'say',
      bubbles: [
        tim('sad', "The only Evil Character in your hand is Pharaoh's Butler, and he's only 1 / 2. He can't stop Joshua.", atCard(butler)),
        // The site owner's line, 2026-11-28.
        tim('happy', "But you have an evil Dominant that could stop him cold. Dominants can be played on your opponent's turn too.", atCard(myMartyr)),
      ],
    },
    {
      id: 'read-martyr',
      kind: 'say',
      bubbles: [
        tim('happy', `Christian Martyr is an evil Dominant ${REAPER}. Its special ability says: Discard a Hero.`, undefined, myMartyr),
        tim('happy', 'Good or evil, either player can play any Dominant.', atCard(myMartyr)),
      ],
    },
    {
      // Action Priority (REG 11.1 p. 90): on their turn they have the first
      // chance to play a Dominant (the site owner, 2026-11-28: "we need to
      // give them an opportunity to play a dominant first").
      id: 'priority-2',
      kind: 'say',
      bubbles: [
        tim('happy', "It's their turn, so they get the first chance to play a Dominant. This is called Action Priority.", atZone('hand', OPPONENT)),
      ],
    },
    {
      // The toolbar's Priority button (Tim, 2026-11-30: "start teaching them
      // about using the "priority" button to request priority on someone
      // elses turn"). On a phone the toolbar is folded: the hint says how to open it.
      id: 'ask-priority-2',
      kind: 'do',
      bubble: {
        ...tim('question', 'To play a Dominant on their turn, you need to ask for priority first. Choose Priority.', atControl('priority'), myMartyr),
        hint: 'game-actions',
      },
      allow: { controls: ['priority'] },
      expect: [{ type: 'request', zone: 'action-priority', from: LEARNER, state: 'pending' }],
      notThatOne: PRIORITY_NOT('Christian Martyr'),
    },
    {
      // They hold Christian Martyr of their own, and keep it for turn 3: they
      // pass, which on the table is granting the ask.
      id: 'opp-passes-2',
      kind: 'opponent',
      bubble: tim('happy', 'They pass and grant you priority. Now you can play your Dominant!', undefined, myMartyr),
      actions: [{ type: 'grantPriority' }],
    },
    {
      id: 'play-martyr',
      kind: 'do',
      bubble: tim('question', "Let's play Christian Martyr! Put it in your territory.", atCard(myMartyr)),
      allow: { moves: [{ card: myMartyr, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: myMartyr, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Christian Martyr by putting it in your territory.',
        'Take Christian Martyr from your hand and put it in your territory.',
        'Try again. Move Christian Martyr from your hand into your territory.',
      ],
    },
    {
      // Said before Joshua goes: Special Initiative comes while the discard
      // waits (REG 11.1 p. 122), as it does for the learner on turn 3.
      id: 'their-chance-2',
      kind: 'say',
      banner: THEIR_ONE_CHANCE,
      bubbles: [
        tim('happy', 'You choose Joshua. That would leave them with nobody in battle, so they get Special Initiative.', atBanner, joshua),
        tim('happy', "But it can't save Joshua. Special Initiative only allows enhancements, and nothing can interrupt or negate a Dominant.", atBanner, joshua),
      ],
    },
    {
      // Either discard pile is allowed: on a phone the learner's own side is
      // offered first, and a discarded card goes to its owner's pile anyway.
      id: 'discard-joshua',
      kind: 'do',
      leavesBattleByAbility: [joshua],
      bubble: tim('question', "Discard Joshua: put him in your opponent's discard pile.", atCard(joshua)),
      allow: {
        moves: [
          { card: joshua, from: theirBattleSide, to: theirDiscard },
          { card: joshua, from: theirBattleSide, to: myDiscard },
        ],
      },
      expect: [{ type: 'cardInZone', card: joshua, zone: 'discard', seat: OPPONENT }],
      notThatOne: [
        "Not quite. Put Joshua in your opponent's discard pile.",
        "A discarded card goes to its owner's pile. Put Joshua in your opponent's.",
        "Try again. Move Joshua from the battle to your opponent's discard pile.",
      ],
    },
    {
      id: 'discard-martyr',
      kind: 'do',
      bubble: tim('question', 'Christian Martyr has been played. Put it in your discard pile, just like every other Dominant.', atCard(myMartyr)),
      allow: { moves: [{ card: myMartyr, from: myTerritory, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: myMartyr, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Christian Martyr has been played, so put it in your discard pile.',
        'Take Christian Martyr from your territory and put it in your discard pile.',
        'Try again. Move Christian Martyr from your territory to your discard pile.',
      ],
    },
    {
      id: 'any-time',
      kind: 'say',
      bubbles: [
        tim('happy', 'A Dominant can be played on any turn, in battle or out, with or without normal initiative.', undefined, myMartyr),
        // The site owner's line, 2026-11-28.
        tim('happy', 'Just not before the first turn, or while another card is still doing what it says. Dominants cannot be played in Special Initiative.', undefined, myMartyr),
      ],
    },
    {
      id: 'opp-loses-2',
      kind: 'opponent',
      bubble: tim('happy', 'Joshua is gone, so their rescue attempt is over.', undefined, joshua),
      actions: [{ type: 'concedeBattle', as: 'attacker' }],
    },
    {
      id: 'opp-ends-2',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 3, learner: a Dominant in battle, answered by theirs -----------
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
      bubble: tim('question', "Let's attack with Jacob again. Put him into battle from your territory.", atCard(jacob)),
      allow: { moves: [{ card: jacob, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: jacob, side: LEARNER }],
      notThatOne: [
        'Not quite. Jacob makes the rescue attempt, so put him into battle.',
        'Jacob is in your territory. Take him from there and put him into battle.',
        'Try again. Move Jacob from your territory into battle.',
      ],
    },
    {
      id: 'opp-blocks-3',
      kind: 'opponent',
      bubble: tim('surprised', "They block with Laban, from their territory. He's 6 / 12.", undefined, laban),
      actions: [{ type: 'block', character: laban }],
    },
    {
      id: 'stalemate-3',
      kind: 'say',
      bubbles: [
        tim('sad', "Jacob's strength 10 can't beat Laban's toughness 12, and Laban's strength 6 can't beat toughness 10. It's a stalemate!", atTotals, laban),
        tim('happy', "It's your initiative because they played the last card. But you don't need initiative to play a Dominant!", atBanner),
      ],
    },
    {
      id: 'read-angel',
      kind: 'say',
      bubbles: [
        tim('happy', 'You drew Angel of the Lord. It says: Discard an Evil Character.', atCard(angel)),
      ],
    },
    {
      id: 'play-angel',
      kind: 'do',
      bubble: tim('question', "Let's play Angel of the Lord! Put it in your territory.", atCard(angel)),
      allow: { moves: [{ card: angel, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: angel, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Angel of the Lord by putting it in your territory.',
        'Take Angel of the Lord from your hand and put it in your territory.',
        'Try again. Move Angel of the Lord from your hand into your territory.',
      ],
    },
    {
      id: 'their-chance-3',
      kind: 'say',
      banner: THEIR_ONE_CHANCE,
      bubbles: [
        tim('happy', "You choose Laban. They get Special Initiative again, but it still can't stop a Dominant.", atBanner, laban),
      ],
    },
    {
      id: 'discard-laban',
      kind: 'do',
      leavesBattleByAbility: [laban],
      bubble: tim('question', "Discard Laban: put him in your opponent's discard pile.", atCard(laban)),
      allow: {
        moves: [
          { card: laban, from: theirBattleSide, to: theirDiscard },
          { card: laban, from: theirBattleSide, to: myDiscard },
        ],
      },
      expect: [{ type: 'cardInZone', card: laban, zone: 'discard', seat: OPPONENT }],
      notThatOne: [
        "Not quite. Put Laban in your opponent's discard pile.",
        "A discarded card goes to its owner's pile. Put Laban in your opponent's.",
        "Try again. Move Laban from the battle to your opponent's discard pile.",
      ],
    },
    {
      id: 'angel-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Angel of the Lord has been played, so it goes to your discard pile.', undefined, angel),
      actions: [{ type: 'moveCard', card: angel, to: myDiscard }],
    },
    {
      // Tim, 2026-11-30: "when opponent wants to play a dominant, introduce
      // the asking for priority screen so we can see that".
      id: 'opp-asks-priority-3',
      kind: 'opponent',
      bubble: tim('happy', 'Now they ask you for priority. This is what it looks like when someone wants to play a Dominant on your turn.', atControl('priority-request')),
      actions: [{ type: 'requestPriority' }],
    },
    {
      id: 'grant-priority-3',
      kind: 'do',
      bubble: tim('question', "You're keeping your Dominants for later, so choose Grant.", atControl('grant-priority')),
      allow: { controls: ['grant-priority'] },
      expect: [{ type: 'request', zone: 'action-priority', from: OPPONENT, state: 'approved' }],
      // A Deny is refused and lands here. The learner holds Son of God and
      // Burial, so no line says they have nothing to play.
      notThatOne: [
        "You don't have any Dominants you want to play right now, so go ahead and choose Grant.",
        'Not quite. Choose Grant, to let them play their Dominant.',
      ],
    },
    {
      // The opponent held it from turn 2 for this: their blocker is gone and
      // Jacob, alone in battle, would rescue a soul. Granted, it plays, then
      // closes its ask (the line, which shows the card, waits for the play).
      id: 'opp-plays-martyr',
      kind: 'opponent',
      bubble: tim('surprised', 'Then they play Christian Martyr, on your turn! Its special ability says: Discard a Hero.', undefined, theirMartyr),
      actions: [{ type: 'playToTerritory', card: theirMartyr, at: THEIR_DOMINANT_SPOT }, { type: 'closePriority' }],
      waitForNext: 'after',
    },
    {
      id: 'your-chance-3',
      kind: 'say',
      banner: ONE_CHANCE,
      bubbles: [
        tim('sad', 'They choose Jacob. That would leave you with nobody in battle, so you get Special Initiative.', atBanner, jacob),
        tim('sad', "But it can't save Jacob. Special Initiative only allows enhancements, and nothing can interrupt or negate a Dominant.", atBanner, jacob),
      ],
    },
    {
      // The opponent carries out its own card: it chose the target, and the
      // Dominant is discarded once it has been played.
      id: 'martyr-discards',
      kind: 'opponent',
      leavesBattleByAbility: [jacob],
      bubble: tim('sad', 'Jacob goes to your discard pile, and Christian Martyr to theirs.', undefined, jacob),
      actions: [
        { type: 'discard', card: jacob },
        { type: 'discard', card: theirMartyr },
      ],
    },
    {
      id: 'they-held',
      kind: 'say',
      bubbles: [
        tim('happy', 'Notice how they held Christian Martyr until their blocker was gone. Playing a Dominant at the right time is really powerful!', undefined, theirMartyr),
        tim('sad', "Jacob is gone, and you can't attack again. Usually only one battle is allowed each turn.", undefined, jacob),
      ],
    },
    {
      id: 'end-battle-3',
      kind: 'do',
      bubble: tim('question', "There's nobody left in the battle, so it ends without a winner. Choose End Battle.", atControl('end-battle')),
      allow: { controls: ['end-battle'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: [
        'Not that one. Choose End Battle, next to the battle zone.',
        'Nobody is left to win this battle. Choose End Battle.',
      ],
    },
    {
      id: 'end-turn-3',
      kind: 'do',
      bubble: tim('question', "That's everything for this turn. Choose End Turn.", atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 4, opponent: underdeck done to you, and Burial ----------------
    {
      id: 'opp-attacks-4',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('happy', "Your opponent draws three cards, and Caleb attacks from their hand. He's 8 / 8.", undefined, caleb),
      actions: [{ type: 'attack', hero: caleb }],
    },
    {
      id: 'read-block-4',
      kind: 'say',
      bubbles: [
        tim('happy', "Tall Egyptian is 9 / 9. His strength 9 beats Caleb's toughness 8, and Caleb's strength 8 can't beat toughness 9.", atCard(tallEgyptian)),
      ],
    },
    {
      id: 'block-4',
      kind: 'do',
      bubble: tim('question', "Let's block with Tall Egyptian! Put him into battle, straight from your hand.", atCard(tallEgyptian)),
      allow: { moves: [{ card: tallEgyptian, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: tallEgyptian, side: LEARNER }],
      notThatOne: [
        'Not quite. The blocker is Tall Egyptian, so put that card into battle.',
        'Take Tall Egyptian from your hand and put him in the battle zone.',
        'Try again. Move Tall Egyptian from your hand into battle.',
      ],
    },
    {
      id: 'opp-plays-parade',
      kind: 'opponent',
      bubble: tim('surprised', `They play Hands Held Up, a good enhancement ${GOOD_ENH}. Caleb is 11 / 11.`, undefined, handsHeldUp),
      actions: [{ type: 'playEnhancement', card: handsHeldUp, on: caleb }],
    },
    {
      id: 'numbers-4',
      kind: 'say',
      bubbles: [
        tim('sad', "Caleb's strength 11 beats Tall Egyptian's toughness 9, and Tall Egyptian's strength 9 can't beat Caleb's toughness 11.", atTotals, caleb),
        tim('happy', "You're losing, so it's your initiative. That means you can play an enhancement.", atBanner),
      ],
    },
    {
      id: 'play-ruthless',
      kind: 'do',
      bubble: tim('question', `Ruthless is an evil enhancement ${EVIL_ENH} that matches the brigade of Tall Egyptian. Put it into battle with him.`, atCard(ruthless)),
      allow: { moves: [{ card: ruthless, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: ruthless, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Ruthless, into battle with Tall Egyptian.',
        'Take Ruthless from your hand and put it into battle, next to Tall Egyptian.',
        'Try again. Move Ruthless from your hand into battle.',
      ],
    },
    {
      id: 'numbers-ruthless',
      kind: 'say',
      bubbles: [
        tim('happy', "Tall Egyptian is 12 / 12 now. His strength 12 beats Caleb's toughness 11, and Caleb's strength 11 can't beat toughness 12.", atTotals, tallEgyptian),
        tim('happy', "Caleb is losing, so it's their initiative.", atBanner, caleb),
      ],
    },
    {
      id: 'opp-plays-pillar',
      kind: 'opponent',
      bubble: tim('surprised', `They play Pillar of Fire, a good Dominant ${LAMB}! It says: Underdeck an evil card (except a character).`, undefined, theirPillar),
      actions: [{ type: 'playToTerritory', card: theirPillar, at: THEIR_DOMINANT_SPOT }],
      waitForNext: 'after',
    },
    {
      // The opponent carries out its own card and chooses the target, as the
      // learner did on turn 1. The line shows Pillar of Fire: Ruthless is in
      // the deck by then, where the preview never looks.
      id: 'pillar-underdecks',
      kind: 'opponent',
      bubble: tim('sad', 'They put Ruthless on the bottom of your deck, so you lose its numbers too. Then Pillar of Fire is discarded.', undefined, theirPillar),
      actions: [
        { type: 'underdeck', card: ruthless },
        { type: 'discard', card: theirPillar },
      ],
    },
    {
      id: 'numbers-4b',
      kind: 'say',
      bubbles: [
        tim('sad', "Tall Egyptian is back to 9 / 9, and Caleb's strength 11 beats his toughness 9.", atTotals, tallEgyptian),
        tim('sad', "It's your initiative, but you don't have any enhancements that can help. You can't win this battle now.", atBanner),
      ],
    },
    {
      // Burial, before the battle ends (the site owner, 2026-11-28: "play
      // before we die to prevent the opponent from rescuing even though we
      // die").
      id: 'read-burial',
      kind: 'say',
      bubbles: [
        tim('happy', `But Burial is an evil Dominant ${REAPER}. Its special ability says: Underdeck any number of Lost Souls.`, undefined, burial),
        tim('happy', 'If you are able to put your own Lost Souls under your deck, Caleb will have no soul to rescue if he wins.', atZone('land-of-bondage', LEARNER), burial),
      ],
    },
    {
      id: 'priority-4',
      kind: 'say',
      bubbles: [
        tim('happy', "It's their turn, so they get the first chance to play a Dominant, even though it's your initiative.", atZone('hand', OPPONENT)),
      ],
    },
    {
      id: 'ask-priority-4',
      kind: 'do',
      bubble: {
        ...tim('question', 'Ask for priority again. Choose Priority.', atControl('priority'), burial),
        hint: 'game-actions',
      },
      allow: { controls: ['priority'] },
      expect: [{ type: 'request', zone: 'action-priority', from: LEARNER, state: 'pending' }],
      notThatOne: PRIORITY_NOT('Burial'),
    },
    {
      id: 'opp-passes-4',
      kind: 'opponent',
      bubble: tim('happy', "They don't have any Dominants left, so they grant you priority. Now you can play yours!", undefined, burial),
      actions: [{ type: 'grantPriority' }],
    },
    {
      id: 'play-burial',
      kind: 'do',
      bubble: tim('question', "Let's play Burial! Put it in your territory.", atCard(burial)),
      allow: { moves: [{ card: burial, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: burial, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Burial by putting it in your territory.',
        'Take Burial from your hand and put it in your territory.',
        'Try again. Move Burial from your hand into your territory.',
      ],
    },
    {
      id: 'bury-first',
      kind: 'do',
      bubble: {
        ...tim('question', 'Put this Lost Soul on the bottom of your deck. Open its card menu and choose Bottom of Deck.', atCard(prisoner)),
        hint: 'card-menu',
      },
      allow: { menu: [{ card: prisoner, from: myBondage, item: 'bottom-of-deck' }] },
      expect: [{ type: 'cardInZone', card: prisoner, zone: 'deck', seat: LEARNER }],
      notThatOne: [
        'Not quite. Open the card menu of the ringed Lost Soul and choose Bottom of Deck.',
        'The ringed Lost Soul goes under your deck. Open its card menu and choose Bottom of Deck.',
        'Try again. The ringed Lost Soul: card menu, then Bottom of Deck.',
      ],
    },
    {
      id: 'bury-second',
      kind: 'do',
      bubble: {
        ...tim('question', 'Now the other one. Open its card menu and choose Bottom of Deck.', atCard(shutDoor)),
        hint: 'card-menu',
      },
      allow: { menu: [{ card: shutDoor, from: myBondage, item: 'bottom-of-deck' }] },
      expect: [{ type: 'cardInZone', card: shutDoor, zone: 'deck', seat: LEARNER }],
      notThatOne: [
        'Not quite. Open the card menu of the ringed Lost Soul and choose Bottom of Deck.',
        'The last Lost Soul goes under your deck too. Open its card menu and choose Bottom of Deck.',
        'Try again. The ringed Lost Soul: card menu, then Bottom of Deck.',
      ],
    },
    {
      id: 'burial-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Your Land of Bondage is empty. Burial has been played, so it goes to your discard pile.', undefined, burial),
      actions: [{ type: 'moveCard', card: burial, to: myDiscard }],
    },
    {
      id: 'discard-blocker',
      kind: 'do',
      bubble: tim('question', 'Tall Egyptian is defeated. Put him in your discard pile.', atCard(tallEgyptian)),
      allow: { moves: [{ card: tallEgyptian, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: tallEgyptian, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Take Tall Egyptian out of the battle and put him in your discard pile.',
        "A defeated character goes to its owner's discard pile. Put Tall Egyptian in yours.",
        'Try again. Move Tall Egyptian from the battle to your discard pile.',
      ],
    },
    {
      // With no soul at stake, Battle Lost ends the battle (resolve_battle).
      id: 'concede-4',
      kind: 'do',
      bubble: tim('question', 'Caleb won this one. Choose Battle Lost.', atControl('battle-lost'), caleb),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Caleb won this battle. Choose Battle Lost.'],
    },
    {
      id: 'no-rescue-4',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', "Caleb won the battle, but your Land of Bondage is empty. There's nobody for him to rescue!", atZone('land-of-bondage', LEARNER), caleb),
      actions: [],
    },
    {
      id: 'opp-ends-4',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 5, learner: holding pays ---------------------------------------
    {
      id: 'turn-5',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(...turn5Draw)), dim: false },
        tim('happy', `New Jerusalem is a good Dominant ${LAMB}. It says: Copy the last good Dominant played during this phase.`, atCard(newJerusalem)),
      ],
    },
    {
      id: 'plan-5',
      kind: 'say',
      bubbles: [
        tim('happy', 'Holding Son of God pays off! If you play New Jerusalem right after it, you rescue two Lost Souls instead of one.', undefined, sonOfGod),
        tim('happy', 'You need three more to win this game. Son of God and New Jerusalem make up two. So we will now just need to win another battle.', undefined, sonOfGod),
      ],
    },
    {
      id: 'read-abraham',
      kind: 'say',
      bubbles: [
        tim('happy', "Let's start with the battle. Abraham is 8 / 8, so let's attack with him!", atCard(abraham)),
      ],
    },
    {
      id: 'attack-5',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Put Abraham into battle, straight from your hand.', atCard(abraham)),
      allow: { moves: [{ card: abraham, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: abraham, side: LEARNER }],
      notThatOne: [
        'Not quite. Abraham makes the rescue attempt, so put him into battle.',
        'Take Abraham from your hand and put him in the battle zone.',
        'Try again. Move Abraham from your hand into battle.',
      ],
    },
    {
      id: 'opp-no-block-5',
      kind: 'opponent',
      bubble: tim('happy', "The Evil Characters in their hand are too small to stop Abraham, so they don't block.", undefined, abraham),
      actions: [],
    },
    {
      id: 'win-5',
      kind: 'do',
      bubble: tim('question', 'Nobody blocks Abraham, so you win the battle! Choose Win Battle.', atControl('win-battle'), abraham),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Nobody blocks Abraham'),
    },
    {
      id: 'soul-5',
      kind: 'opponent',
      bubble: tim('happy', 'Your opponent gives up another Lost Soul. Two rescued, two to go!', atZone('land-of-redemption', LEARNER)),
      actions: [
        { type: 'chooseSoul', soul: theirSecondSoul },
      ],
    },
    {
      id: 'any-phase',
      kind: 'say',
      phase: 'discard',
      bubbles: [
        tim('happy', "The battle is over, and now it's your Discard Phase. A Dominant can be played in any phase, even this one!", atCard(sonOfGod)),
      ],
    },
    {
      id: 'play-son-of-god',
      kind: 'do',
      bubble: tim('question', "Let's play Son of God! Put it in your territory.", atCard(sonOfGod)),
      allow: { moves: [{ card: sonOfGod, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: sonOfGod, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Son of God by putting it in your territory.',
        'Take Son of God from your hand and put it in your territory.',
        'Try again. Move Son of God from your hand into your territory.',
      ],
    },
    {
      id: 'take-soul-3',
      kind: 'do',
      bubble: {
        ...tim('question', "Son of God rescues with no battle. Choose Rescue from their Lost Soul's menu, or move it to your Land of Redemption.", atCard(theirThirdSoul)),
        hint: 'card-menu',
      },
      allow: {
        moves: [{ card: theirThirdSoul, from: theirBondage, to: myRedemption }],
        menu: [{ card: theirThirdSoul, from: theirBondage, item: 'rescue' }],
      },
      expect: [{ type: 'souls', seat: LEARNER, count: 3 }],
      notThatOne: [
        "Not quite. Rescue the ringed Lost Soul from its menu, or move it to your Land of Redemption.",
        'The soul goes in your Land of Redemption, with the other two. Use its menu or move it.',
        'Try again. Their Lost Soul: Rescue from its menu, or into your Land of Redemption.',
      ],
    },
    {
      // Discarded before New Jerusalem is played: a Dominant is discarded once
      // it is played, and a player controls one at a time (REG p. 103-104).
      id: 'son-of-god-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Three rescued! Son of God has been played, so it goes to your discard pile.', undefined, sonOfGod),
      actions: [{ type: 'moveCard', card: sonOfGod, to: myDiscard }],
    },
    {
      id: 'play-new-jerusalem',
      kind: 'do',
      bubble: tim('question', "Now let's play New Jerusalem! Put it in your territory.", atCard(newJerusalem)),
      allow: { moves: [{ card: newJerusalem, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: newJerusalem, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play New Jerusalem by putting it in your territory.',
        'Take New Jerusalem from your hand and put it in your territory.',
        'Try again. Move New Jerusalem from your hand into your territory.',
      ],
    },
    {
      id: 'copy',
      kind: 'say',
      bubbles: [
        tim('happy', 'New Jerusalem copies Son of God, on top of your discard pile: Rescue a Lost Soul.', atZone('discard', LEARNER), sonOfGod),
        tim('happy', 'The order matters! New Jerusalem needs a good Dominant to be played before it in the same phase.', undefined, newJerusalem),
      ],
    },
    {
      id: 'take-soul-4',
      kind: 'do',
      bubble: {
        ...tim('question', 'Your fourth soul wins the game. Rescue their last Lost Soul, from its menu or by moving it.', atCard(theirFourthSoul)),
        hint: 'card-menu',
      },
      allow: {
        moves: [{ card: theirFourthSoul, from: theirBondage, to: myRedemption }],
        menu: [{ card: theirFourthSoul, from: theirBondage, item: 'rescue' }],
      },
      expect: [{ type: 'souls', seat: LEARNER, count: 4 }],
      notThatOne: [
        'Not quite. Rescue their last Lost Soul from its menu, or move it to your Land of Redemption.',
        'The soul goes in your Land of Redemption, with the other three. Use its menu or move it.',
        'Try again. Their last Lost Soul: Rescue from its menu, or into your Land of Redemption.',
      ],
    },
    {
      id: 'new-jerusalem-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'New Jerusalem goes to your discard pile too.', undefined, newJerusalem),
      actions: [{ type: 'moveCard', card: newJerusalem, to: myDiscard }],
    },
    {
      id: 'outro',
      kind: 'say',
      bubbles: [
        tim('happy', "That's the game! Once a Dominant is played, no prevent, interrupt or negate can stop it.", atZone('land-of-redemption', LEARNER)),
        tim('happy', 'Next lesson is all about Lost Souls. Good game!'),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Four Lost Souls rescued. You won again!'),
      learned: ['Dominants', 'Any turn', 'Burial', 'Holding Son of God', 'New Jerusalem'],
    },
  ],
};
