// The first-battle lesson: a whole game to five Lost Souls, with both decks in
// dealt order, eight-card opening hands, the steps, and everything BaboonyTim
// says. This is a draft for the site owner to edit. All wording is here; the
// runner holds none.
//
// Writing his lines: friendly, plain, brief. One or two short sentences a
// bubble. An instruction names the outcome ("Put Samson into battle"), never
// the gesture, because a phone taps where a desktop drags. Every "not that
// one" line says the whole instruction again, since it replaces the bubble.
//
// Step ids name the part a card plays ("place-hero", "read-blocker"), not the
// card, so the cast can change without renaming steps.
//
// The game, turn by turn (the learner's souls / the opponent's):
//   1  learner   Samson is not blocked.                                  1 / 0
//   2  opponent  Asahel attacks; Egyptian Charioteers block and win.
//   3  learner   Samson against Goliath: Strength, Come and Fight, Honey. 2 / 0
//   4  opponent  Abishai attacks; Pharaoh's Horsemen block for their
//                ability (draw 2) and lose.                              2 / 1
//   5  learner   Samson beats the Governors; Son of God; hand limit.     4 / 1
//   6  opponent  Abishai attacks again; Tall Egyptian blocks and wins.
//   7  learner   A stalemate with the Giant, broken by Ehud's Dagger.    5 / 1

import type { Bubble, CardRef, Lesson, LessonCard, LessonControl, LessonTarget, LessonZone, Mood, Seat } from '../types';
import {
  ABISHAI,
  ASAHEL,
  BARAK,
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
  GIDEON,
  GOLIATH,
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
  PHILISTINE_GOVERNORS,
  SAMSON,
  SAMUEL,
  SERVANTS_OF_ACHISH,
  SHAMGAR,
  SON_OF_GOD,
  STRENGTH,
  TALL_EGYPTIAN,
  TOLA,
  TWELVE_FINGERED_GIANT,
  toDeckData,
} from './cards';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;

// ---------------------------------------------------------------------------
// The decks, top card first
// ---------------------------------------------------------------------------
// The deal is not shuffled. Lost Souls drawn on the way to a hand go to the
// Land of Bondage and are replaced, so each deck opens with two souls and then
// its eight-card hand. After that, every line is one draw: three cards at the
// start of a turn (a soul on top of them is extra), or the two cards Pharaoh's
// Horsemen draw. There is no draw on the first turn of the game.
//
// What each hand holds is what makes BaboonyTim's lines true. Moving a card
// can make a line false or change who wins a battle; the tests check the
// places where it matters. The rules the order keeps:
//   - The learner never holds an evil enhancement (turn 4 is lost for want of one).
//   - The learner's only gold enhancements on turn 3 are Strength and Honey
//     from a Lion; Ehud's Dagger arrives on turn 7.
//   - No Evil Character the learner holds on turn 4 can survive Abishai's 8.
//   - The opponent opens with no Evil Character (turn 1 is not blocked), never
//     holds a good enhancement (its Heroes get no help), and holds exactly one
//     black enhancement on turn 3 and one on turn 5.
//   - The learner's hand is eight or fewer at the end of every turn but turn
//     5, where the hand limit is taught.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand.
  LOST_SOUL_PRISONER, LOST_SOUL_SHUT_DOOR,
  SAMSON, GIDEON, JEPHTHAH, TOLA, STRENGTH, EGYPTIAN_CHARIOTEERS, PHARAOHS_HORSEMEN, PHARAOHS_BUTLER,
  // Turn 3: a soul, then the second enhancement Samson needs against Goliath.
  LOST_SOUL_CAPTIVE,
  HONEY_FROM_A_LION, EGYPTIAN_ARCHER, BARAK,
  // Turn 4: the two cards Pharaoh's Horsemen draw. Tall Egyptian wins turn 6.
  TALL_EGYPTIAN, SAMUEL,
  // Turn 5.
  SON_OF_GOD, EGYPTIAN_HARVESTERS, SHAMGAR,
  // Turn 7.
  EHUDS_DAGGER, DEBORAH, EGYPTIAN_SOOTHSAYERS,
  // Never drawn. Keeps the deck from running out.
  PHARAOH,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal: seven Heroes and one black enhancement.
  LOST_SOUL_WIDOW, LOST_SOUL_LOST_BOY,
  ASAHEL, JOAB, HUSHAI, ELEAZAR, DAVID, BENAIAH, JONATHAN, COME_AND_FIGHT,
  // Turn 2.
  LOST_SOUL_PRISONER,
  GOLIATH, ABISHAI, PHILISTINE_GOVERNORS,
  // Turn 4.
  LOST_SOUL_CAPTIVE,
  NO_BLACKSMITHS, ELHANAN, SERVANTS_OF_ACHISH,
  // Turn 6.
  LOST_SOUL_SHEPHERDS,
  TWELVE_FINGERED_GIANT, PHILISTINE_ARCHER, LAHMI,
  // Never drawn.
  ISHBIBENOB,
];

// ---------------------------------------------------------------------------
// Shorthand for the steps
// ---------------------------------------------------------------------------

const mine = (c: LessonCard): CardRef => ({ seat: LEARNER, name: c.name });
const theirs = (c: LessonCard): CardRef => ({ seat: OPPONENT, name: c.name });

const atCard = (card: CardRef): LessonTarget => ({ kind: 'card', card });
const atZone = (zone: LessonZone, seat: Seat): LessonTarget => ({ kind: 'zone', zone, seat });
const atControl = (control: LessonControl): LessonTarget => ({ kind: 'control', control });

const tim = (mood: Mood, text: string, pointAt?: LessonTarget): Bubble => ({ text, mood, pointAt });

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myDiscard = { zone: 'discard', seat: LEARNER } as const;
const myRedemption = { zone: 'land-of-redemption', seat: LEARNER } as const;
const theirBondage = { zone: 'land-of-bondage', seat: OPPONENT } as const;

const samson = mine(SAMSON);
const strength = mine(STRENGTH);
const honey = mine(HONEY_FROM_A_LION);
const dagger = mine(EHUDS_DAGGER);
const charioteers = mine(EGYPTIAN_CHARIOTEERS);
const horsemen = mine(PHARAOHS_HORSEMEN);
const tallEgyptian = mine(TALL_EGYPTIAN);
const butler = mine(PHARAOHS_BUTLER);
const sonOfGod = mine(SON_OF_GOD);
// The second card the Horsemen draw. The script never plays it.
const secondDrawn = mine(SAMUEL);

const asahel = theirs(ASAHEL);
const joab = theirs(JOAB);
const hushai = theirs(HUSHAI);
const abishai = theirs(ABISHAI);
const goliath = theirs(GOLIATH);
const governors = theirs(PHILISTINE_GOVERNORS);
const giant = theirs(TWELVE_FINGERED_GIANT);
const comeAndFight = theirs(COME_AND_FIGHT);
const noBlacksmiths = theirs(NO_BLACKSMITHS);
// The order the opponent's souls leave in. The fourth is taken with Son of God.
const theirFirstSoul = theirs(LOST_SOUL_WIDOW);
const theirSecondSoul = theirs(LOST_SOUL_LOST_BOY);
const theirThirdSoul = theirs(LOST_SOUL_PRISONER);
const theirFourthSoul = theirs(LOST_SOUL_CAPTIVE);
const theirLastSoul = theirs(LOST_SOUL_SHEPHERDS);

// Where the opponent sets its characters down, in its own coordinates, so
// they sit side by side instead of in a pile.
const LEFT = { x: 0.2, y: 0.3 };
const MIDDLE = { x: 0.42, y: 0.3 };
const RIGHT = { x: 0.64, y: 0.3 };
const FAR_RIGHT = { x: 0.84, y: 0.3 };

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const firstBattleLesson: Lesson = {
  id: 'first-battle',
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
        tim('happy', "Hi, I'm BaboonyTim! Let's play a game of Redemption together."),
        tim('happy', 'You win by rescuing five Lost Souls before your opponent does.'),
        tim('happy', 'These are your opponent\'s Lost Souls, in their Land of Bondage. They are the ones you rescue.', atZone('land-of-bondage', OPPONENT)),
        tim('happy', 'And these are yours. Your opponent is after them.', atZone('land-of-bondage', LEARNER)),
        tim('happy', 'This is your hand. You start with eight cards, and only you can see them.', atZone('hand', LEARNER)),
        tim('happy', 'Every deck has Heroes to rescue with and Evil Characters to block with. You hold both.', atZone('hand', LEARNER)),
      ],
    },

    // --- Turn 1, learner: an unblocked rescue -------------------------------
    {
      id: 'read-hero',
      kind: 'say',
      bubbles: [
        tim('happy', 'This is Samson. He is a Hero, and Heroes rescue Lost Souls.', atCard(samson)),
        tim('happy', 'A character fights from your territory. That is the open space in front of you.', atZone('territory', LEARNER)),
      ],
    },
    {
      id: 'place-hero',
      kind: 'do',
      phase: 'preparation',
      bubble: tim('question', 'Put Samson in your territory.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: samson, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Take Samson from your hand and put him in your territory.',
        'Samson goes in your territory, the open space in front of you.',
        'Try again. Samson, from your hand into your territory.',
      ],
    },
    {
      id: 'phase-bar',
      kind: 'say',
      bubbles: [
        tim('happy', 'A turn moves through phases, and this bar shows where you are. I will move it for you today.', atControl('phase-bar')),
      ],
    },
    {
      id: 'attack-1',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Now make a rescue attempt. Put Samson into battle, in the middle of the table.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: [
        'Not quite. Take Samson from your territory and put him into battle.',
        'Put Samson in the battle zone, in the middle of the table.',
        'Almost. Samson, from your territory into battle.',
      ],
    },
    {
      id: 'unblocked',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your opponent may block with an Evil Character.'),
        tim('happy', 'They have none to play this turn. Nobody stands in Samson\'s way!'),
      ],
    },
    {
      id: 'win-1',
      kind: 'do',
      bubble: tim('question', 'A Hero who is not blocked rescues a Lost Soul. Choose Win Battle.', atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Win Battle, beside the battle zone.', 'Samson was not blocked, so the battle is yours. Choose Win Battle.'],
    },
    {
      id: 'soul-1',
      kind: 'opponent',
      bubble: tim('happy', 'The player losing a soul chooses which one to give up.', atZone('land-of-bondage', OPPONENT)),
      actions: [{ type: 'chooseSoul', soul: theirFirstSoul }],
    },
    {
      id: 'redeemed-1',
      kind: 'say',
      bubbles: [
        tim('happy', 'That soul is in your Land of Redemption now. One rescued, four to go!', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'Samson went back to your territory, ready for next time.', atCard(samson)),
      ],
    },
    {
      id: 'end-turn-1',
      kind: 'do',
      bubble: tim('question', 'That is all for this turn. Choose End Turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: ['Nothing else to do this turn. Choose End Turn.', 'End Turn hands the game over to your opponent. Choose it now.'],
    },

    // --- Turn 2, opponent: the learner blocks and wins ----------------------
    {
      id: 'opp-draws',
      kind: 'say',
      bubbles: [
        tim('happy', 'Now it is your opponent\'s turn. Every turn after the first starts by drawing three cards.'),
        tim('happy', 'They drew a Lost Soul. A Lost Soul goes straight to the Land of Bondage, and another card is drawn instead.', atZone('land-of-bondage', OPPONENT)),
      ],
    },
    {
      id: 'opp-plays-1',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'They put three characters in their territory. You may play as many as you like on your turn.'),
      actions: [
        { type: 'playToTerritory', card: asahel, at: LEFT },
        { type: 'playToTerritory', card: joab, at: MIDDLE },
        { type: 'playToTerritory', card: goliath, at: RIGHT },
      ],
    },
    {
      id: 'opp-attacks-1',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', 'Asahel is attacking! He wants one of your Lost Souls.'),
      actions: [{ type: 'attack', hero: asahel }],
    },
    {
      id: 'read-blocker',
      kind: 'say',
      bubbles: [
        tim('happy', 'Egyptian Charioteers is an Evil Character, and Evil Characters block.', atCard(charioteers)),
        tim('happy', 'The first number on a character is its strength and the second is its toughness. This one is 6 / 8.', atCard(charioteers)),
        tim('happy', 'It has a special ability written under its picture too. We will come to those soon.', atCard(charioteers)),
      ],
    },
    {
      id: 'block-1',
      kind: 'do',
      bubble: tim('question', 'Block the rescue. Put Egyptian Charioteers into battle.', atCard(charioteers)),
      allow: { moves: [{ card: charioteers, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: charioteers, side: LEARNER }],
      notThatOne: [
        'Not quite. Your blocker is Egyptian Charioteers, so put that card into battle.',
        'Take Egyptian Charioteers from your hand and put them in the battle zone.',
        'Try again. Egyptian Charioteers, from your hand into battle.',
      ],
    },
    {
      id: 'numbers-1',
      kind: 'say',
      bubbles: [
        tim('happy', 'A character is defeated when the strength against it is equal to or more than its toughness.'),
        tim('happy', 'Your Charioteers have a strength of 6. Asahel\'s toughness is only 4, so Asahel is defeated.', atCard(asahel)),
        tim('happy', 'Asahel\'s strength of 4 cannot reach a toughness of 8. Your Charioteers stand.', atCard(charioteers)),
      ],
    },
    {
      id: 'opp-loses-1',
      kind: 'opponent',
      bubble: tim('happy', 'A defeated character goes to its owner\'s discard pile, and the rescue fails.'),
      actions: [
        { type: 'discard', card: asahel },
        { type: 'concedeBattle', as: 'attacker' },
        { type: 'endTurn' },
      ],
    },

    // --- Turn 3, learner: Samson against Goliath ----------------------------
    // The lead changes hands with every card: Goliath blocks (ahead), Strength
    // (Samson ahead), Come and Fight (Goliath ahead), Honey from a Lion (Samson wins).
    {
      id: 'turn-3',
      kind: 'say',
      bubbles: [
        tim('happy', 'You stopped the rescue! Your Charioteers wait in your territory for the next one.', atCard(charioteers)),
        tim('happy', 'Your turn. You drew a Lost Soul, which went to your Land of Bondage, and three new cards.', atZone('hand', LEARNER)),
      ],
    },
    {
      id: 'attack-2',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Go for another soul. Put Samson into battle.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: [
        'Not quite. Samson makes the rescue attempt, so put him into battle.',
        'Samson is in your territory. Take him from there and put him into battle.',
        'Try again. Samson, from your territory into battle.',
      ],
    },
    {
      id: 'opp-blocks',
      kind: 'opponent',
      bubble: tim('surprised', 'This time your opponent blocks with Goliath!'),
      actions: [{ type: 'block', character: goliath }],
    },
    {
      id: 'losing',
      kind: 'say',
      bubbles: [
        tim('sad', 'Goliath is 12 / 12 and Samson is 10 / 10. Right now Samson is losing.', atCard(goliath)),
        tim('happy', 'The player who is losing may play next. That is you.'),
        tim('happy', 'You hold an enhancement called Strength. It adds its numbers, 4 / 4, to a character of the same brigade.', atCard(strength)),
        tim('happy', 'Brigade means colour. The Strength card is gold and so is Samson, so it fits.', atCard(strength)),
      ],
    },
    {
      id: 'play-strength',
      kind: 'do',
      bubble: tim('question', 'Play the Strength card on Samson. Put it into battle with him.', atCard(strength)),
      allow: { moves: [{ card: strength, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: strength, side: LEARNER }],
      notThatOne: [
        'Not quite. Play the Strength card, into battle with Samson.',
        'Take the Strength card from your hand and put it into battle, next to Samson.',
        'Try again. The Strength card, from your hand into battle.',
      ],
    },
    {
      id: 'numbers-2',
      kind: 'say',
      bubbles: [
        tim('happy', '10 and 4 make 14. Samson is 14 / 14 now, and his 14 beats Goliath\'s toughness of 12.', atCard(samson)),
        tim('happy', 'So now your opponent is losing, and they may play next.'),
      ],
    },
    {
      id: 'opp-enhances',
      kind: 'opponent',
      bubble: tim('surprised', 'They play Come and Fight! It is an evil enhancement, black like Goliath, and it adds 3 / 3.'),
      actions: [{ type: 'playEnhancement', card: comeAndFight, on: goliath }],
    },
    {
      id: 'losing-again',
      kind: 'say',
      bubbles: [
        tim('sad', 'Goliath is 15 / 15 now. His 15 beats Samson\'s toughness of 14.', atCard(goliath)),
        tim('happy', 'You are losing again, so you may play next. Honey from a Lion is gold too, and adds 2 / 2.', atCard(honey)),
      ],
    },
    {
      id: 'play-second',
      kind: 'do',
      bubble: tim('question', 'Play Honey from a Lion on Samson. Put it into battle with him.', atCard(honey)),
      allow: { moves: [{ card: honey, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: honey, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Honey from a Lion, into battle with Samson.',
        'Take Honey from a Lion from your hand and put it into battle, next to Samson.',
        'Try again. Honey from a Lion, from your hand into battle.',
      ],
    },
    {
      id: 'numbers-3',
      kind: 'say',
      bubbles: [
        tim('happy', 'Samson is 16 / 16. His 16 beats Goliath\'s toughness of 15.', atCard(samson)),
        tim('happy', 'Your opponent is losing again, and has no black enhancement left to play. The battle is yours.'),
      ],
    },
    {
      id: 'win-2',
      kind: 'do',
      bubble: tim('question', 'Choose Win Battle.', atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Win Battle, beside the battle zone.', 'Samson beat Goliath, so the battle is yours. Choose Win Battle.'],
    },
    {
      id: 'soul-2',
      kind: 'opponent',
      bubble: tim('happy', 'Goliath is defeated, so your opponent discards him. Then they give up another Lost Soul.'),
      actions: [
        { type: 'discard', card: goliath },
        { type: 'chooseSoul', soul: theirSecondSoul },
      ],
    },
    {
      id: 'redeemed-2',
      kind: 'say',
      bubbles: [
        tim('happy', 'Two souls rescued! Three to go.', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'Enhancements are used up by the battle. Yours went to your discard pile.', atZone('discard', LEARNER)),
      ],
    },
    {
      id: 'end-turn-2',
      kind: 'do',
      bubble: tim('question', 'Choose End Turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: ['Nothing else to do this turn. Choose End Turn.', 'End Turn hands the game over to your opponent. Choose it now.'],
    },

    // --- Turn 4, opponent: a special ability, and a lost battle --------------
    {
      id: 'opp-plays-2',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'Your opponent draws, and plays two more characters. One is a bigger Hero.'),
      actions: [
        { type: 'playToTerritory', card: abishai, at: LEFT },
        { type: 'playToTerritory', card: governors, at: RIGHT },
      ],
    },
    {
      id: 'opp-attacks-2',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', 'Abishai attacks! He is 8 / 8.'),
      actions: [{ type: 'attack', hero: abishai }],
    },
    {
      id: 'read-ability',
      kind: 'say',
      bubbles: [
        tim('sad', 'A strength of 8 defeats every Evil Character you have. None of them is tougher than 8.'),
        tim('happy', 'But Pharaoh\'s Horsemen has a special ability. Under its picture it says: Draw 2 cards.', atCard(horsemen)),
        tim('happy', 'A character\'s special ability happens when it enters battle. So this block gets you two new cards.', atCard(horsemen)),
      ],
    },
    {
      id: 'block-2',
      kind: 'do',
      bubble: tim('question', 'Block with Pharaoh\'s Horsemen. Put them into battle.', atCard(horsemen)),
      allow: { moves: [{ card: horsemen, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: horsemen, side: LEARNER }],
      notThatOne: [
        'Not quite. The blocker this time is Pharaoh\'s Horsemen, so put that card into battle.',
        'Take Pharaoh\'s Horsemen from your hand and put them in the battle zone.',
        'Try again. Pharaoh\'s Horsemen, from your hand into battle.',
      ],
    },
    {
      id: 'use-ability',
      kind: 'do',
      bubble: tim('question', 'Now do what the card says. Take two cards from the top of your deck.', atZone('deck', LEARNER)),
      allow: { controls: ['draw'] },
      draws: 2,
      expect: [
        { type: 'cardInZone', card: tallEgyptian, zone: 'hand', seat: LEARNER },
        { type: 'cardInZone', card: secondDrawn, zone: 'hand', seat: LEARNER },
      ],
      notThatOne: [
        'Not that. Take two cards from the top of your deck, the pile on your side of the table.',
        'The Horsemen say draw two cards. Take them from your own deck, one at a time.',
      ],
    },
    {
      id: 'numbers-4',
      kind: 'say',
      bubbles: [
        tim('happy', 'Two new cards, thanks to the Horsemen. One is Tall Egyptian, a 9 / 9 blocker for later.', atCard(tallEgyptian)),
        tim('sad', 'Back to the battle. Abishai\'s strength is 8 and the Horsemen\'s toughness is 6, so they are defeated.', atCard(abishai)),
        tim('sad', 'You are losing, so you may play next. But you hold no evil enhancement, so this battle is lost.'),
      ],
    },
    {
      id: 'discard-blocker',
      kind: 'do',
      bubble: tim('question', 'Your Horsemen are defeated. Put them in your discard pile.', atCard(horsemen)),
      allow: { moves: [{ card: horsemen, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: horsemen, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Take Pharaoh\'s Horsemen out of the battle and put them in your discard pile.',
        'A defeated character goes to its owner\'s discard pile. Put the Horsemen in yours.',
        'Try again. Pharaoh\'s Horsemen, from the battle to your discard pile.',
      ],
    },
    {
      id: 'concede',
      kind: 'do',
      bubble: tim('question', 'Abishai won, so say so. Choose Battle Lost.', atControl('battle-lost')),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Battle Lost, beside the battle zone.', 'Abishai won this battle. Choose Battle Lost to say so.'],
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
      id: 'opp-ends-2',
      kind: 'opponent',
      bubble: tim('sad', 'Your opponent has a soul now. They are racing you!', atZone('land-of-redemption', OPPONENT)),
      actions: [{ type: 'endTurn' }],
    },

    // --- Turn 5, learner: an easy battle, a Dominant, the hand limit --------
    {
      id: 'turn-5',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your turn, and look what you drew: Son of God! It is a Dominant.', atCard(sonOfGod)),
        tim('happy', 'A Dominant can be played at any time. Keep it for a moment and get a blocker ready first.', atCard(sonOfGod)),
      ],
    },
    {
      id: 'place-blocker',
      kind: 'do',
      phase: 'preparation',
      bubble: tim('question', 'Put Tall Egyptian in your territory, so he is ready to block.', atCard(tallEgyptian)),
      allow: { moves: [{ card: tallEgyptian, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: tallEgyptian, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Take Tall Egyptian from your hand and put him in your territory.',
        'Tall Egyptian goes in your territory, next to Samson.',
        'Try again. Tall Egyptian, from your hand into your territory.',
      ],
    },
    {
      id: 'attack-3',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Now attack. Put Samson into battle.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: [
        'Not quite. Samson makes the rescue attempt, so put him into battle.',
        'Samson is in your territory. Take him from there and put him into battle.',
        'Try again. Samson, from your territory into battle.',
      ],
    },
    {
      id: 'opp-blocks-2',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with Philistine Governors, and play an evil enhancement on them straight away.'),
      actions: [
        { type: 'block', character: governors },
        { type: 'playEnhancement', card: noBlacksmiths, on: governors },
      ],
    },
    {
      id: 'numbers-5',
      kind: 'say',
      bubbles: [
        tim('happy', 'The Governors are 2 / 4. No Blacksmiths in Israel adds 4 / 2, which makes them 6 / 6.', atCard(governors)),
        tim('happy', 'Samson\'s 10 still beats a toughness of 6, and their 6 cannot reach his 10. You win without playing a card.'),
      ],
    },
    {
      id: 'win-3',
      kind: 'do',
      bubble: tim('question', 'Choose Win Battle.', atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Win Battle, beside the battle zone.', 'Samson beat the Governors, so the battle is yours. Choose Win Battle.'],
    },
    {
      id: 'soul-3',
      kind: 'opponent',
      bubble: tim('happy', 'Your opponent discards the Governors and gives up a Lost Soul. That is three!'),
      actions: [
        { type: 'discard', card: governors },
        { type: 'chooseSoul', soul: theirThirdSoul },
      ],
    },
    {
      id: 'play-son-of-god',
      kind: 'do',
      bubble: tim('question', 'Now play Son of God. Put it in your territory.', atCard(sonOfGod)),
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
        'Not quite. Take the Lost Soul from your opponent\'s Land of Bondage.',
        'The soul goes in your Land of Redemption, with the other three.',
        'Try again. Their Lost Soul, into your Land of Redemption.',
      ],
    },
    {
      id: 'discard-dominant',
      kind: 'do',
      bubble: tim('question', 'A Dominant is used once. Put Son of God in your discard pile.', atCard(sonOfGod)),
      allow: { moves: [{ card: sonOfGod, from: myTerritory, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: sonOfGod, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Son of God has done its work, so put it in your discard pile.',
        'Take Son of God from your territory and put it in your discard pile.',
        'Try again. Son of God, from your territory to your discard pile.',
      ],
    },
    {
      id: 'hand-limit',
      kind: 'say',
      bubbles: [
        tim('happy', 'Four souls! One more wins the game.', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'You may keep eight cards at the end of your turn. You hold nine, which is one too many.', atZone('hand', LEARNER)),
        tim('happy', 'You can put a character in your territory, or discard a card. Pharaoh\'s Butler is your weakest, so let him go.', atCard(butler)),
      ],
    },
    {
      id: 'discard-down',
      kind: 'do',
      phase: 'discard',
      bubble: tim('question', 'Put Pharaoh\'s Butler in your discard pile.', atCard(butler)),
      allow: { moves: [{ card: butler, from: myHand, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: butler, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Let go of Pharaoh\'s Butler by putting him in your discard pile.',
        'Take Pharaoh\'s Butler from your hand and put him in your discard pile.',
        'Try again. Pharaoh\'s Butler, from your hand to your discard pile.',
      ],
    },
    {
      id: 'end-turn-3',
      kind: 'do',
      bubble: tim('question', 'Eight cards. Choose End Turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: ['Nothing else to do this turn. Choose End Turn.', 'End Turn hands the game over to your opponent. Choose it now.'],
    },

    // --- Turn 6, opponent: the learner blocks and wins ----------------------
    {
      id: 'opp-plays-3',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'Your opponent draws again, and plays two more characters.'),
      actions: [
        { type: 'playToTerritory', card: giant, at: RIGHT },
        { type: 'playToTerritory', card: hushai, at: FAR_RIGHT },
      ],
    },
    {
      id: 'opp-attacks-3',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', 'Abishai attacks again!'),
      actions: [{ type: 'attack', hero: abishai }],
    },
    {
      id: 'block-3',
      kind: 'do',
      bubble: tim('question', 'You are ready for him this time. Block with Tall Egyptian.', atCard(tallEgyptian)),
      allow: { moves: [{ card: tallEgyptian, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: tallEgyptian, side: LEARNER }],
      notThatOne: [
        'Not quite. The blocker this time is Tall Egyptian, so put him into battle.',
        'Tall Egyptian is in your territory. Take him from there and put him into battle.',
        'Try again. Tall Egyptian, from your territory into battle.',
      ],
    },
    {
      id: 'numbers-6',
      kind: 'say',
      bubbles: [
        tim('happy', 'Tall Egyptian\'s strength is 9 and Abishai\'s toughness is 8, so Abishai is defeated.', atCard(abishai)),
        tim('happy', 'Abishai\'s 8 cannot reach a toughness of 9, and your opponent has no good enhancement to help him.'),
      ],
    },
    {
      id: 'opp-loses-2',
      kind: 'opponent',
      bubble: tim('happy', 'Abishai goes to the discard pile, and your Lost Souls are safe.'),
      actions: [
        { type: 'discard', card: abishai },
        { type: 'concedeBattle', as: 'attacker' },
        { type: 'endTurn' },
      ],
    },

    // --- Turn 7, learner: a stalemate, broken by an enhancement's ability ---
    {
      id: 'turn-7',
      kind: 'say',
      bubbles: [tim('happy', 'Your turn. One more soul wins the game!')],
    },
    {
      id: 'attack-4',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Put Samson into battle.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: [
        'Not quite. Samson makes the rescue attempt, so put him into battle.',
        'Samson is in your territory. Take him from there and put him into battle.',
        'Try again. Samson, from your territory into battle.',
      ],
    },
    {
      id: 'opp-blocks-3',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with The Twelve-Fingered Giant!'),
      actions: [{ type: 'block', character: giant }],
    },
    {
      id: 'stalemate',
      kind: 'say',
      bubbles: [
        tim('sad', 'The Giant is 6 / 12. Samson\'s 10 cannot reach 12, and the Giant\'s 6 cannot reach Samson\'s 10.', atCard(giant)),
        tim('sad', 'Neither can defeat the other. That is a stalemate, and a stalemate rescues nothing.'),
        tim('question', 'In a stalemate, the player who did not play the last card may play next. They played the Giant, so that is you.'),
        tim('happy', 'And you just drew Ehud\'s Dagger. It is a gold enhancement, and enhancements can have special abilities too.', atCard(dagger)),
        tim('happy', 'Under its picture it says: Discard an evil character.', atCard(dagger)),
      ],
    },
    {
      id: 'play-ability',
      kind: 'do',
      bubble: tim('question', 'Play Ehud\'s Dagger on Samson. Put it into battle with him.', atCard(dagger)),
      allow: { moves: [{ card: dagger, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: dagger, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Ehud\'s Dagger, into battle with Samson.',
        'Take Ehud\'s Dagger from your hand and put it into battle, next to Samson.',
        'Try again. Ehud\'s Dagger, from your hand into battle.',
      ],
    },
    {
      id: 'ability-works',
      kind: 'opponent',
      bubble: tim('happy', 'You played the card, so you choose which Evil Character: the Giant. He goes to their discard pile!'),
      actions: [{ type: 'discard', card: giant }],
    },
    {
      id: 'win-4',
      kind: 'do',
      bubble: tim('question', 'Nobody blocks Samson now. Choose Win Battle.', atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Win Battle, beside the battle zone.', 'The Giant is gone, so the battle is yours. Choose Win Battle.'],
    },
    {
      id: 'soul-5',
      kind: 'opponent',
      bubble: tim('happy', 'Your opponent gives up their last Lost Soul.'),
      actions: [{ type: 'chooseSoul', soul: theirLastSoul }],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Five Lost Souls rescued. You won your first game of Redemption!'),
      learned: [
        'Heroes make rescue attempts, and Evil Characters block them.',
        'A character is defeated when the strength against it is equal to or more than its toughness.',
        'An enhancement adds its numbers to a character of the same brigade.',
        'The player who is losing a battle may play next.',
        'You carry out a special ability yourself, when its card enters battle.',
        'A Dominant can be played at any time.',
      ],
      note: 'You played with small decks. A full deck has 50 cards or more, and many more special abilities.',
    },
  ],
};

/** The arguments `create_lesson_game` needs, apart from the game code. */
export function firstBattleGameSetup() {
  const [learner, opponent] = firstBattleLesson.seats;
  return {
    lessonId: firstBattleLesson.id,
    displayNameLearner: learner.displayName,
    displayNameOpponent: opponent.displayName,
    deckDataLearner: toDeckData(learner.deck),
    deckDataOpponent: toDeckData(opponent.deck),
    handSizeLearner: learner.handSize,
    handSizeOpponent: opponent.handSize,
    firstSeat: firstBattleLesson.firstSeat,
  };
}
