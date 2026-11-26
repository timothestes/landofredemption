// The first-battle lesson: both decks in dealt order, the opening hand sizes,
// the steps, and everything Baboony Tim says. This is a draft for the site
// owner to edit. All wording is here; the runner holds none.
//
// Writing Tim's lines: friendly, plain, brief. One or two short sentences a
// bubble. An instruction names the outcome ("Put Othniel into battle"), never
// the gesture, because a phone taps where a desktop drags.

import type { Bubble, CardRef, Lesson, LessonCard, LessonControl, LessonTarget, LessonZone, Mood, Seat } from '../types';
import {
  ABISHAI,
  ASAHEL,
  BRAVERY_OF_DAVID,
  DEDICATION_OF_SAMUEL,
  GIDEON,
  GOLIATH,
  GOLIATHS_SPEAR,
  JOAB,
  JONATHAN,
  LANCE,
  LOST_SOUL_CAPTIVE,
  LOST_SOUL_LOST_BOY,
  LOST_SOUL_PRISONER,
  LOST_SOUL_SHUT_DOOR,
  LOST_SOUL_WIDOW,
  LOYALTY_OF_JONATHAN,
  OTHNIEL,
  PHARAOH,
  PHILISTINE_SHIELD_BEARER,
  SAMSON,
  SAMUEL,
  SON_OF_GOD,
  STRENGTH,
  TASKMASTER,
  toDeckData,
} from './cards';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;

// ---------------------------------------------------------------------------
// The decks, top card first
// ---------------------------------------------------------------------------
// The deal is not shuffled. Lost Souls drawn on the way to a hand go to the
// Land of Bondage and are replaced, so each deck opens with its three souls
// and then its opening hand. After that, every line is one three-card draw.
// There is no draw on the first turn of the game.
//
// Fillers are placed so that what Tim says stays true. Moving one can make a
// line false or change who wins a battle; the tests check the three places
// where it matters.

const LEARNER_DECK: LessonCard[] = [
  // The deal: three souls to the Land of Bondage, two cards to hand.
  LOST_SOUL_PRISONER, LOST_SOUL_SHUT_DOOR, LOST_SOUL_CAPTIVE,
  OTHNIEL, PHILISTINE_SHIELD_BEARER,
  // Turn 3. Only Heroes beside Strength: an evil card here could save the
  // Shield Bearer on turn 4, and a second gold enhancement would muddy turn 3.
  STRENGTH, SAMUEL, GIDEON,
  // Turn 5.
  SON_OF_GOD, SAMSON, DEDICATION_OF_SAMUEL,
  // Never drawn. Keeps the deck from running out.
  GOLIATH, GOLIATHS_SPEAR,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal. No Evil Character in hand, so turn 1 really is unblocked.
  LOST_SOUL_WIDOW, LOST_SOUL_LOST_BOY, LOST_SOUL_PRISONER,
  ASAHEL, JOAB,
  // Turn 2. No purple enhancement (it would help Asahel) and no Lance (it
  // would win Pharaoh the battle on turn 3).
  PHARAOH, JONATHAN, TASKMASTER,
  // Turn 4.
  ABISHAI, BRAVERY_OF_DAVID, LOYALTY_OF_JONATHAN,
  // Never drawn.
  LANCE,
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

const othniel = mine(OTHNIEL);
const strength = mine(STRENGTH);
const shieldBearer = mine(PHILISTINE_SHIELD_BEARER);
const sonOfGod = mine(SON_OF_GOD);
const asahel = theirs(ASAHEL);
const abishai = theirs(ABISHAI);
const pharaoh = theirs(PHARAOH);
// The order the opponent gives its souls up in. The last one is taken with Son of God.
const theirFirstSoul = theirs(LOST_SOUL_WIDOW);
const theirSecondSoul = theirs(LOST_SOUL_LOST_BOY);
const theirLastSoul = theirs(LOST_SOUL_PRISONER);

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const firstBattleLesson: Lesson = {
  id: 'first-battle',
  learnerSeat: LEARNER,
  firstSeat: LEARNER,
  seats: [
    { displayName: 'You', deck: LEARNER_DECK, handSize: 2 },
    { displayName: 'Opponent', deck: OPPONENT_DECK, handSize: 2 },
  ],

  stopped: tim('sad', 'Something went wrong. Restart the lesson and we will try again.'),

  steps: [
    // --- Start --------------------------------------------------------------
    {
      id: 'welcome',
      kind: 'say',
      bubbles: [
        tim('excited', "Hi, I'm Tim! Let's play your first game of Redemption."),
        tim('excited', 'You win by rescuing Lost Souls. A real game goes to five, but today we stop at three.'),
        tim('happy', 'This is your hand. Only you can see it.', atZone('hand', LEARNER)),
        tim('happy', 'A real game starts with eight cards. Today you start with two.', atZone('hand', LEARNER)),
        tim('happy', 'This is your deck. You draw three cards at the start of each turn, but not on the very first turn.', atZone('deck', LEARNER)),
        tim('happy', 'Lost Souls you draw go to your Land of Bondage, and you draw again to replace them.', atZone('land-of-bondage', LEARNER)),
        tim('happy', 'Your opponent has Lost Souls too. Those are the ones you want to rescue.', atZone('land-of-bondage', OPPONENT)),
        tim('happy', 'This is your territory. Your characters go here.', atZone('territory', LEARNER)),
      ],
    },

    // --- Turn 1, learner: an unblocked rescue -------------------------------
    {
      id: 'read-othniel',
      kind: 'say',
      bubbles: [tim('happy', 'This is Othniel. He is a Hero, and Heroes rescue Lost Souls.', atCard(othniel))],
    },
    {
      id: 'place-othniel',
      kind: 'do',
      phase: 'preparation',
      bubble: tim('question', 'Put Othniel in your territory.', atCard(othniel)),
      allow: { moves: [{ card: othniel, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: othniel, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not that one. Pick up Othniel.',
        'Othniel goes in your territory, the open space in front of you.',
        'Try again. Othniel, into your territory.',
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
      bubble: tim('question', 'Now make a rescue attempt. Put Othniel into battle.', atCard(othniel)),
      allow: { moves: [{ card: othniel, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: othniel, side: LEARNER }],
      notThatOne: [
        'Not that one. Othniel is the one going into battle.',
        'Put Othniel in the battle zone, in the middle of the table.',
        'Almost. Othniel, into battle.',
      ],
    },
    {
      id: 'unblocked',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your opponent may block with an Evil Character.'),
        tim('excited', 'They have none this turn. Nobody stands in Othniel\'s way!'),
      ],
    },
    {
      id: 'win-1',
      kind: 'do',
      bubble: tim('question', 'A Hero who is not blocked rescues a Lost Soul. Claim the win.', atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Win Battle.', 'Win Battle is beside the battle zone.'],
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
        tim('excited', 'That soul is in your Land of Redemption now. One rescued, two to go!', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'Othniel went back to your territory, ready for next time.', atCard(othniel)),
      ],
    },
    {
      id: 'end-turn-1',
      kind: 'do',
      bubble: tim('question', 'That is all for this turn. End your turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: ['Nothing else to do this turn. End your turn.', 'Choose End Turn to hand over to your opponent.'],
    },

    // --- Turn 2, opponent: the learner blocks and wins ----------------------
    {
      id: 'opp-plays-asahel',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'Now it is your opponent\'s turn. They draw three cards and play a Hero.'),
      actions: [{ type: 'playToTerritory', card: asahel }],
    },
    {
      id: 'opp-attacks-1',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', 'Asahel is attacking! He wants one of your Lost Souls.'),
      actions: [{ type: 'attack', hero: asahel }],
    },
    {
      id: 'read-shield-bearer',
      kind: 'say',
      bubbles: [
        tim('happy', 'You hold evil cards too. Philistine Shield Bearer is an Evil Character, and Evil Characters block.', atCard(shieldBearer)),
        tim('happy', 'The first number is strength and the second is toughness. He is 6 / 6.', atCard(shieldBearer)),
      ],
    },
    {
      id: 'block-1',
      kind: 'do',
      bubble: tim('question', 'Block the rescue. Put Philistine Shield Bearer into battle.', atCard(shieldBearer)),
      allow: { moves: [{ card: shieldBearer, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: shieldBearer, side: LEARNER }],
      notThatOne: [
        'Not that one. The Shield Bearer is your blocker.',
        'Put Philistine Shield Bearer in the battle zone to block Asahel.',
        'Try again. The Shield Bearer, into battle.',
      ],
    },
    {
      id: 'numbers-1',
      kind: 'say',
      bubbles: [
        tim('happy', 'A character is defeated when the strength against it is equal to or more than its toughness.'),
        tim('excited', 'Your strength is 6. Asahel\'s toughness is only 4, so Asahel is defeated.', atCard(asahel)),
        tim('happy', 'Asahel\'s strength of 4 cannot reach a toughness of 6. Your Shield Bearer stands.', atCard(shieldBearer)),
      ],
    },
    {
      id: 'opp-loses-1',
      kind: 'opponent',
      bubble: tim('happy', 'A defeated character goes to its owner\'s discard pile, and its owner puts it there.'),
      actions: [
        { type: 'discard', card: asahel },
        { type: 'concedeBattle', as: 'attacker' },
        { type: 'endTurn' },
      ],
    },

    // --- Turn 3, learner: a blocked rescue, won with an enhancement ---------
    {
      id: 'turn-3',
      kind: 'say',
      bubbles: [tim('happy', 'Your turn again. You drew three new cards.', atZone('hand', LEARNER))],
    },
    {
      id: 'attack-2',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Go for another soul. Put Othniel into battle.', atCard(othniel)),
      allow: { moves: [{ card: othniel, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: othniel, side: LEARNER }],
      notThatOne: [
        'Not that one. Othniel makes the rescue attempt.',
        'Othniel is in your territory. Put him into battle.',
        'Try again. Othniel, into battle.',
      ],
    },
    {
      id: 'opp-blocks',
      kind: 'opponent',
      bubble: tim('surprised', 'This time your opponent blocks with Pharaoh!'),
      actions: [{ type: 'block', character: pharaoh }],
    },
    {
      id: 'losing',
      kind: 'say',
      bubbles: [
        tim('sad', 'Pharaoh is 6 / 6 and Othniel is 4 / 4. Right now Othniel is losing.', atCard(pharaoh)),
        tim('happy', 'The player who is losing may play next. That is you.'),
        tim('happy', 'Strength is an enhancement. It adds its numbers to a character of the same brigade, which means the same colour.', atCard(strength)),
        tim('happy', 'Strength is gold and so is Othniel. It fits.', atCard(strength)),
      ],
    },
    {
      id: 'play-strength',
      kind: 'do',
      bubble: tim('question', 'Play Strength on Othniel. Put it into battle with him.', atCard(strength)),
      allow: { moves: [{ card: strength, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: strength, side: LEARNER }],
      notThatOne: [
        'Not that one. Strength is the enhancement.',
        'Strength goes into battle, next to Othniel.',
        'Try again. Strength, into battle.',
      ],
    },
    {
      id: 'numbers-2',
      kind: 'say',
      bubbles: [
        tim('excited', 'Now Othniel is 7 / 7. His 7 beats Pharaoh\'s toughness of 6.', atCard(othniel)),
        tim('happy', 'Your opponent is losing now, and has nothing to play. The battle is yours.'),
      ],
    },
    {
      id: 'win-2',
      kind: 'do',
      bubble: tim('question', 'Claim the win.', atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Win Battle.', 'Win Battle is beside the battle zone.'],
    },
    {
      id: 'soul-2',
      kind: 'opponent',
      bubble: tim('happy', 'Pharaoh is defeated, so your opponent discards him. Then they give up another Lost Soul.'),
      actions: [
        { type: 'discard', card: pharaoh },
        { type: 'chooseSoul', soul: theirSecondSoul },
      ],
    },
    {
      id: 'redeemed-2',
      kind: 'say',
      bubbles: [
        tim('excited', 'Two souls rescued! One more to go.', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'Strength is used up. It went to your discard pile.', atZone('discard', LEARNER)),
      ],
    },
    {
      id: 'end-turn-2',
      kind: 'do',
      bubble: tim('question', 'End your turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: ['Nothing else to do this turn. End your turn.', 'Choose End Turn to hand over to your opponent.'],
    },

    // --- Turn 4, opponent: the learner blocks and loses ---------------------
    {
      id: 'opp-plays-abishai',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'Your opponent plays a bigger Hero this time.'),
      actions: [{ type: 'playToTerritory', card: abishai }],
    },
    {
      id: 'opp-attacks-2',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', 'Abishai attacks! He is 8 / 8.'),
      actions: [{ type: 'attack', hero: abishai }],
    },
    {
      id: 'block-2',
      kind: 'do',
      bubble: tim('question', 'Block with Philistine Shield Bearer again. Put him into battle.', atCard(shieldBearer)),
      allow: { moves: [{ card: shieldBearer, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: shieldBearer, side: LEARNER }],
      notThatOne: [
        'Not that one. The Shield Bearer is your only blocker.',
        'He is in your territory. Put him into battle.',
        'Try again. The Shield Bearer, into battle.',
      ],
    },
    {
      id: 'losing-2',
      kind: 'say',
      bubbles: [
        tim('sad', 'Abishai\'s strength is 8. That beats your Shield Bearer\'s toughness of 6.', atCard(abishai)),
        tim('sad', 'You have no evil enhancement to help him. This battle is lost.'),
      ],
    },
    {
      id: 'discard-shield-bearer',
      kind: 'do',
      bubble: tim('question', 'Your Shield Bearer is defeated. Put him in your discard pile.', atCard(shieldBearer)),
      allow: { moves: [{ card: shieldBearer, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: shieldBearer, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not that one. The Shield Bearer is the one who was defeated.',
        'A defeated character goes to its owner\'s discard pile. Put him there.',
        'Try again. The Shield Bearer, to your discard pile.',
      ],
    },
    {
      id: 'concede',
      kind: 'do',
      bubble: tim('question', 'Abishai won, so say so. Choose Battle Lost.', atControl('battle-lost')),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Battle Lost.', 'Battle Lost is beside the battle zone.'],
    },
    {
      id: 'give-soul',
      kind: 'do',
      bubble: tim('question', 'This time you are losing a soul, so you choose. Pick a Lost Soul to give up.', atControl('soul-chooser')),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'souls', seat: OPPONENT, count: 1 }],
      notThatOne: ['Pick one of your Lost Souls to give up.', 'Any one will do. They are all worth the same.'],
    },
    {
      id: 'opp-ends-2',
      kind: 'opponent',
      bubble: tim('sad', 'Your opponent has a soul now. They are racing you!', atZone('land-of-redemption', OPPONENT)),
      actions: [{ type: 'endTurn' }],
    },

    // --- Turn 5, learner: a Dominant ----------------------------------------
    {
      id: 'dominant',
      kind: 'say',
      bubbles: [
        tim('excited', 'Look what you drew: Son of God! It is a Dominant.', atCard(sonOfGod)),
        tim('happy', 'A Dominant can be played at any time. This one rescues a Lost Soul with no battle at all.', atCard(sonOfGod)),
      ],
    },
    {
      id: 'play-son-of-god',
      kind: 'do',
      bubble: tim('question', 'Play Son of God. Put it in your territory.', atCard(sonOfGod)),
      allow: { moves: [{ card: sonOfGod, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: sonOfGod, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not that one. Son of God is the card to play.',
        'Son of God goes in your territory.',
        'Try again. Son of God, into your territory.',
      ],
    },
    {
      id: 'take-soul',
      kind: 'do',
      bubble: tim('question', 'Now rescue your opponent\'s last Lost Soul. Put it in your Land of Redemption.', atCard(theirLastSoul)),
      allow: { moves: [{ card: theirLastSoul, from: theirBondage, to: myRedemption }] },
      expect: [{ type: 'souls', seat: LEARNER, count: 3 }],
      notThatOne: [
        'Not that one. Take the Lost Soul in your opponent\'s Land of Bondage.',
        'The soul goes in your Land of Redemption, with the other two.',
        'Try again. Their last Lost Soul, into your Land of Redemption.',
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('excited', 'Three Lost Souls rescued. You just played Redemption!'),
      learned: [
        'Heroes make rescue attempts, and Evil Characters block them.',
        'A character is defeated when the strength against it is equal to or more than its toughness.',
        'An enhancement adds its numbers to a character of the same brigade.',
        'The player who is losing a battle may play next.',
        'A Dominant can be played at any time.',
      ],
      note: 'A real game goes to five Lost Souls, with a full deck and a hand of eight.',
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
