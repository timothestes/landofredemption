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
// The game, turn by turn (the learner's souls / the opponent's):
//   1  learner   Samson attacks; Goliath blocks. Strength, then their Come
//                and Fight: the battle from the first lesson. Pillar of Fire
//                puts Come and Fight under their deck, numbers and all.  1 / 0
//   2  opponent  The Giant goes in their territory. Abishai attacks; nothing
//                in the learner's hand can block him, so Christian Martyr
//                discards him on their turn.
//   3  learner   Samson attacks; the Giant blocks from their territory: a
//                stalemate. Angel of the Lord discards him. Samson alone
//                would rescue, so they play the Christian Martyr they held,
//                and the battle is gone.
//   4  opponent  Benaiah attacks; Tall Egyptian blocks. Royal Parade, then
//                Ruthless, then their Pillar of Fire puts Ruthless under the
//                learner's deck. The battle is lost.                    1 / 1
//   5  learner   New Jerusalem is drawn. Eli rescues one in battle; then, in
//                the Discard Phase, Son of God takes the third and New
//                Jerusalem, copying it, the fourth.                     4 / 1
//
// Every idea comes round more than once: a Dominant in battle (Pillar of Fire
// both ways, Angel of the Lord, Christian Martyr), on the other player's turn
// (Christian Martyr both ways), out of battle (the last two rescues), held
// for the moment it counts (Son of God, and their Christian Martyr), and
// Special Initiative with no answer to a Dominant (both ways).
//
// The rules, checked against the official rules (REG 11.1, page numbers as
// printed on the pages):
//   - "A Dominant can be played at any time on the active player's turn
//     regardless of initiative provided no effects are resolving. Dominants
//     are discarded after they are played" (Dominant, p. 103). Either player
//     may play one (Action Priority, p. 90); none in the Pre-Game Phase
//     (p. 117). Lamb, good; grim reaper, evil (p. 98).
//   - "All abilities on Dominants cannot be negated": no interrupt, prevent
//     or negate affects them (Cannot be Negated, p. 18), so Special
//     Initiative, which allows only an enhancement that interrupts or
//     negates, has no answer to one (p. 122).
//   - One battle a turn (Battle Phase, p. 94). A card that rescues in your
//     battle is that battle's rescue: "no more Lost Souls can be rescued by
//     cards played in battle" (Rescue Attempt, p. 120). So Son of God waits
//     until the battle is over.
//   - Underdeck: "moves cards to the bottom of their owner's deck" (p. 84).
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
  ABISHAI,
  ANGEL_OF_THE_LORD,
  ASAHEL,
  BENAIAH,
  CHRISTIAN_MARTYR,
  COME_AND_FIGHT,
  DAVID,
  EGYPTIAN_HARVESTERS,
  EGYPTIAN_SOOTHSAYERS,
  ELEAZAR,
  ELHANAN,
  ELI,
  GIDEON,
  GOLIATH,
  HANNAH,
  HUSHAI,
  ISHBIBENOB,
  JEPHTHAH,
  JOAB,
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
  ROYAL_PARADE,
  SAMSON,
  SAMSONS_STRENGTH,
  SERVANTS_OF_ACHISH,
  SON_OF_GOD,
  STRENGTH,
  TALL_EGYPTIAN,
  TWELVE_FINGERED_GIANT,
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
//   - Turn 1: Strength is the learner's only good enhancement (no Honey from
//     a Lion, no Ehud's Dagger) and it holds no Angel of the Lord (that would
//     discard Goliath outright). Come and Fight is the opponent's only
//     enhancement, and it holds no Dominant (Christian Martyr would take
//     Samson).
//   - Turn 2: Pharaoh's Butler is the learner's only Evil Character in hand
//     (no Pharaoh, Hard Hearted: "Protected from lone heroes" would make a
//     block that saves the soul). The opponent holds no interrupt or negate.
//   - Turn 3: the Giant is the only character in the opponent's territory.
//     It holds Christian Martyr, no enhancement, and no other Dominant. The
//     learner holds no good enhancement, so Angel of the Lord is its answer.
//   - Turn 4: Ruthless is the learner's only evil enhancement, Royal Parade
//     the opponent's only good one, and Son of God the learner's only
//     Dominant.
//   - Turn 5: the opponent holds no enhancement, no Dominant and no blocker
//     that beats Eli, and three souls are in its Land of Bondage.
//   - Hands are eight or fewer at the end of each turn.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand.
  LOST_SOUL_PRISONER, LOST_SOUL_SHUT_DOOR,
  SAMSON, STRENGTH, PILLAR_OF_FIRE, SON_OF_GOD, CHRISTIAN_MARTYR, PHARAOHS_BUTLER, GIDEON, ELI,
  // Turn 3.
  ANGEL_OF_THE_LORD, TALL_EGYPTIAN, PALE_GREEN_ENHANCEMENT,
  // Turn 5: the Dominant that copies Son of God.
  NEW_JERUSALEM, JEPHTHAH, HANNAH,
  // Never drawn. They keep the deck from running out.
  EGYPTIAN_SOOTHSAYERS, SAMSONS_STRENGTH, EGYPTIAN_HARVESTERS,
];

const OPPONENT_DECK: LessonCard[] = [
  LOST_SOUL_WIDOW, LOST_SOUL_LOST_BOY,
  GOLIATH, COME_AND_FIGHT, ABISHAI, TWELVE_FINGERED_GIANT, BENAIAH, ASAHEL, JOAB, HUSHAI,
  // Turn 2: a soul, and the Christian Martyr it holds for turn 3.
  LOST_SOUL_CAPTIVE,
  CHRISTIAN_MARTYR, PHILISTINE_GOVERNORS, SERVANTS_OF_ACHISH,
  // Turn 4: the fourth soul, Royal Parade and Pillar of Fire.
  LOST_SOUL_SHEPHERDS,
  ROYAL_PARADE, PILLAR_OF_FIRE, ELEAZAR,
  // Never drawn.
  DAVID, ELHANAN, LAHMI, NO_BLACKSMITHS, ISHBIBENOB,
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
const theirBattleSide = { zone: 'battle', seat: OPPONENT } as const;
const theirDiscard = { zone: 'discard', seat: OPPONENT } as const;
const theirBondage = { zone: 'land-of-bondage', seat: OPPONENT } as const;

const samson = mine(SAMSON);
const strength = mine(STRENGTH);
const myPillar = mine(PILLAR_OF_FIRE);
const sonOfGod = mine(SON_OF_GOD);
const myMartyr = mine(CHRISTIAN_MARTYR);
const butler = mine(PHARAOHS_BUTLER);
const eli = mine(ELI);
const angel = mine(ANGEL_OF_THE_LORD);
const tallEgyptian = mine(TALL_EGYPTIAN);
const ruthless = mine(PALE_GREEN_ENHANCEMENT);
const newJerusalem = mine(NEW_JERUSALEM);
// The three cards of each of the learner's turn draws, as they lie in the hand.
const turn3Draw = [angel, tallEgyptian, ruthless];
const turn5Draw = [newJerusalem, mine(JEPHTHAH), mine(HANNAH)];

const goliath = theirs(GOLIATH);
const comeAndFight = theirs(COME_AND_FIGHT);
const abishai = theirs(ABISHAI);
const giant = theirs(TWELVE_FINGERED_GIANT);
const benaiah = theirs(BENAIAH);
const theirMartyr = theirs(CHRISTIAN_MARTYR);
const royalParade = theirs(ROYAL_PARADE);
const theirPillar = theirs(PILLAR_OF_FIRE);
// The order the opponent's souls leave in. The last two go without a battle.
const theirFirstSoul = theirs(LOST_SOUL_WIDOW);
const theirSecondSoul = theirs(LOST_SOUL_LOST_BOY);
const theirThirdSoul = theirs(LOST_SOUL_CAPTIVE);
const theirFourthSoul = theirs(LOST_SOUL_SHEPHERDS);

// Where each side keeps its characters, as in the second and third lessons:
// Heroes in a row along the top of a territory, Evil Characters in a row below
// and to the side (a phone's territory is one card tall, so there the rows are
// one line).
const THEIR_HERO_ROW = { x: 0.42, y: 0.3 };
const THEIR_EVIL_ROW = { x: 0.33, y: 0.63 };
const HERO_ROW = { x: 0.03, y: 0.05 };
// Where the opponent sets its Dominant down for the moment it is in play: in
// line with its Heroes, on the far side of them from its Evil Characters (the
// second lesson's spot).
const THEIR_DOMINANT_SPOT = { x: 0.6, y: 0.3 };

// The banner lines for the places the numbers alone would say the wrong
// thing. About 30 characters fit between the cards on a phone.
const THEIR_ONE_CHANCE = 'Special Initiative: Opponent';
const ONE_CHANCE = 'Special Initiative: You';

const END_TURN_NOT = ['Nothing else to do this turn. Choose End Turn.', 'End Turn hands the game over to your opponent. Choose it now.'];
const winNot = (why: string) => ['Not that. Choose Win Battle, beside the battle zone.', `${why}, so the battle is yours. Choose Win Battle.`];
const THEY_END_TURN = 'Your opponent has nothing more to do, so they end their turn.';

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

  stopped: tim('sad', 'Something went wrong. Restart the lesson and we will try again.'),

  steps: [
    // --- Start --------------------------------------------------------------
    {
      id: 'welcome',
      kind: 'say',
      bubbles: [
        tim('happy', "Welcome back! It's me, BaboonyTim."),
        tim('happy', 'Last time a negate stopped a card before it started. Today: Dominants, the cards no negate can stop.'),
        tim('happy', 'As before, the first to rescue four Lost Souls wins.'),
      ],
    },

    // --- Turn 1, learner: a Dominant in battle, in place of an enhancement ---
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
      id: 'play-strength',
      kind: 'do',
      bubble: tim('question', `Strength is a good enhancement ${GOOD_ENH} that matches the brigade of Samson. Put it into battle with him.`, atCard(strength)),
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
        tim('happy', "Samson is 14 / 14. His 14 beats Goliath's toughness of 12, and Goliath's 12 cannot beat 14.", atTotals, samson),
        tim('happy', 'Goliath is losing, so the initiative is theirs.', atBanner, goliath),
      ],
    },
    {
      id: 'opp-plays-cf',
      kind: 'opponent',
      bubble: tim('surprised', `They play Come and Fight, an evil enhancement ${EVIL_ENH}. Goliath is 15 / 15.`, undefined, comeAndFight),
      actions: [{ type: 'playEnhancement', card: comeAndFight, on: goliath }],
    },
    {
      id: 'remember-1',
      kind: 'say',
      bubbles: [
        tim('sad', "Goliath's 15 beats Samson's toughness of 14, and Samson's 14 cannot beat 15.", atTotals, goliath),
        tim('happy', 'This is the battle from your first game, which Honey from a Lion won. Today you hold Dominants instead.', undefined, goliath),
        tim('happy', 'You are losing again, so the initiative is yours.', atBanner),
      ],
    },
    {
      id: 'read-dominant',
      kind: 'say',
      bubbles: [
        tim('happy', `A Dominant ${LAMB} is not played on a character. You play it from your hand, it does what it says, and it is discarded.`),
        tim('happy', `Pillar of Fire is a good Dominant ${LAMB}. Under its picture it says: Underdeck an evil card (except a character).`, undefined, myPillar),
      ],
    },
    {
      id: 'why-pillar',
      kind: 'say',
      bubbles: [
        tim('happy', 'Negating Come and Fight would do nothing: it has no ability, and its numbers would still count.', atCard(comeAndFight)),
        tim('happy', 'Underdeck takes it away, numbers and all. And a Dominant cannot be negated, so nothing can undo it.', atCard(myPillar)),
      ],
    },
    {
      id: 'play-pillar',
      kind: 'do',
      bubble: tim('question', 'Play Pillar of Fire: put it in your territory.', atCard(myPillar)),
      allow: { moves: [{ card: myPillar, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: myPillar, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Pillar of Fire by putting it in your territory.',
        'Take Pillar of Fire from your hand and put it in your territory.',
        'Try again. Pillar of Fire, from your hand into your territory.',
      ],
    },
    {
      // The card menu, met in the third lesson. The hint under the line says
      // how to open it with a mouse or on a phone.
      id: 'underdeck-cf',
      kind: 'do',
      bubble: {
        ...tim('question', 'Put Come and Fight on the bottom of their deck. Open its card menu and choose Bottom of Deck.', atCard(comeAndFight)),
        hint: 'card-menu',
      },
      allow: { menu: [{ card: comeAndFight, from: theirBattleSide, item: 'bottom-of-deck' }] },
      expect: [{ type: 'cardInZone', card: comeAndFight, zone: 'deck', seat: OPPONENT }],
      notThatOne: [
        "Not quite. Open the card menu of Come and Fight and choose Bottom of Deck.",
        'Come and Fight goes on the bottom of their deck. Open its card menu and choose Bottom of Deck.',
        'Try again. Come and Fight: card menu, then Bottom of Deck.',
      ],
      notThisCard: [
        { card: goliath, line: 'Pillar of Fire cannot take a character. Open the card menu of Come and Fight and choose Bottom of Deck.' },
      ],
    },
    {
      id: 'discard-pillar',
      kind: 'do',
      bubble: tim('question', 'Dominants are discarded once they are played. Put Pillar of Fire in your discard pile.', atCard(myPillar)),
      allow: { moves: [{ card: myPillar, from: myTerritory, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: myPillar, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Pillar of Fire has done its work, so put it in your discard pile.',
        'Take Pillar of Fire from your territory and put it in your discard pile.',
        'Try again. Pillar of Fire, from your territory to your discard pile.',
      ],
    },
    {
      id: 'numbers-pillar',
      kind: 'say',
      bubbles: [
        tim('happy', "Goliath is back to 12 / 12. Samson's 14 beats 12, and Goliath's 12 cannot beat 14.", atTotals, goliath),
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
        { type: 'arrange', card: samson, at: HERO_ROW },
      ],
    },
    {
      id: 'hold-son-of-god',
      kind: 'say',
      bubbles: [
        tim('happy', 'You hold another good Dominant, Son of God. Under its picture it says: Rescue a Lost Soul.', atCard(sonOfGod)),
        tim('happy', 'You could play it now. But it cannot be negated and works at any time, so many keep it for the winning soul.', atCard(sonOfGod)),
      ],
    },
    {
      id: 'end-turn-1',
      kind: 'do',
      bubble: tim('question', 'Hold it, then. That is all for this turn: choose End Turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 2, opponent: a Dominant on their turn, and no block needed ----
    {
      id: 'opp-prepares-2',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'Your opponent draws three cards and puts The Twelve-Fingered Giant in their territory. He is 6 / 12.', undefined, giant),
      actions: [{ type: 'playToTerritory', card: giant, at: THEIR_EVIL_ROW }],
      waitForNext: 'after',
    },
    {
      id: 'opp-attacks-2',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', 'Abishai attacks from their hand. He is 8 / 8.', undefined, abishai),
      actions: [{ type: 'attack', hero: abishai }],
    },
    {
      id: 'no-block-2',
      kind: 'say',
      bubbles: [
        tim('sad', "Your only Evil Character in hand is Pharaoh's Butler, 1 / 2. He cannot stop Abishai.", atCard(butler)),
        tim('happy', "But you don't need a block to stop him. And a Dominant can be played on their turn too.", atCard(abishai)),
      ],
    },
    {
      id: 'read-martyr',
      kind: 'say',
      bubbles: [
        tim('happy', `Christian Martyr is an evil Dominant ${REAPER}. Under its picture it says: Discard a Hero.`, undefined, myMartyr),
        tim('happy', 'Good or evil, either player can play any Dominant.', atCard(myMartyr)),
      ],
    },
    {
      id: 'play-martyr',
      kind: 'do',
      bubble: tim('question', 'Play Christian Martyr: put it in your territory.', atCard(myMartyr)),
      allow: { moves: [{ card: myMartyr, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: myMartyr, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Christian Martyr by putting it in your territory.',
        'Take Christian Martyr from your hand and put it in your territory.',
        'Try again. Christian Martyr, from your hand into your territory.',
      ],
    },
    {
      // Said before Abishai goes: Special Initiative comes while the discard
      // waits (REG 11.1 p. 122), as it does for the learner on turn 3.
      id: 'their-chance-2',
      kind: 'say',
      banner: THEIR_ONE_CHANCE,
      bubbles: [
        tim('happy', 'You aim it at Abishai. That would leave them nobody in battle, so they have Special Initiative.', atBanner, abishai),
        tim('happy', 'But Special Initiative cannot help them: no interrupt or negate can touch a Dominant.', atBanner),
      ],
    },
    {
      // Either discard pile is allowed: on a phone the learner's own side is
      // offered first, and a discarded card goes to its owner's pile anyway.
      id: 'discard-abishai',
      kind: 'do',
      leavesBattleByAbility: [abishai],
      bubble: tim('question', "Discard Abishai: put him in your opponent's discard pile.", atCard(abishai)),
      allow: {
        moves: [
          { card: abishai, from: theirBattleSide, to: theirDiscard },
          { card: abishai, from: theirBattleSide, to: myDiscard },
        ],
      },
      expect: [{ type: 'cardInZone', card: abishai, zone: 'discard', seat: OPPONENT }],
      notThatOne: [
        "Not quite. Put Abishai in your opponent's discard pile.",
        "A discarded card goes to its owner's pile. Put Abishai in your opponent's.",
        "Try again. Abishai, from the battle to your opponent's discard pile.",
      ],
    },
    {
      id: 'discard-martyr',
      kind: 'do',
      bubble: tim('question', 'Christian Martyr has done its work. Put it in your discard pile, as every Dominant goes.', atCard(myMartyr)),
      allow: { moves: [{ card: myMartyr, from: myTerritory, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: myMartyr, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Christian Martyr has done its work, so put it in your discard pile.',
        'Take Christian Martyr from your territory and put it in your discard pile.',
        'Try again. Christian Martyr, from your territory to your discard pile.',
      ],
    },
    {
      id: 'any-time',
      kind: 'say',
      bubbles: [
        tim('happy', 'A Dominant can go in on any turn, in battle or out, with or without the initiative.', undefined, myMartyr),
        tim('happy', 'Just not before the first turn, or while another card is still doing what it says.', undefined, myMartyr),
      ],
    },
    {
      id: 'opp-loses-2',
      kind: 'opponent',
      bubble: tim('happy', 'Abishai is gone, so their rescue attempt is over.', undefined, abishai),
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
        tim('happy', 'Your turn. These are the three cards you drew.', atCards(...turn3Draw)),
      ],
    },
    {
      id: 'attack-3',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Samson attacks again. Put him into battle from your territory.', atCard(samson)),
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
      bubble: tim('surprised', 'They block with The Twelve-Fingered Giant, from their territory. He is 6 / 12.', undefined, giant),
      actions: [{ type: 'block', character: giant }],
    },
    {
      id: 'stalemate-3',
      kind: 'say',
      bubbles: [
        tim('sad', "Samson's 10 cannot beat the Giant's 12, and the Giant's 6 cannot beat 10. It is a stalemate: nobody is rescued.", atTotals, giant),
        tim('happy', 'They played last, so the initiative is yours, though a Dominant needs none.', atBanner),
      ],
    },
    {
      id: 'read-angel',
      kind: 'say',
      bubbles: [
        tim('happy', 'You drew Angel of the Lord, the Dominant they used on you in lesson 2. It says: Discard an Evil Character.', atCard(angel)),
      ],
    },
    {
      id: 'play-angel',
      kind: 'do',
      bubble: tim('question', 'Play Angel of the Lord: put it in your territory.', atCard(angel)),
      allow: { moves: [{ card: angel, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: angel, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Angel of the Lord by putting it in your territory.',
        'Take Angel of the Lord from your hand and put it in your territory.',
        'Try again. Angel of the Lord, from your hand into your territory.',
      ],
    },
    {
      id: 'their-chance-3',
      kind: 'say',
      banner: THEIR_ONE_CHANCE,
      bubbles: [
        tim('happy', 'You aim it at the Giant. They have Special Initiative again, and again it cannot answer a Dominant.', atBanner, giant),
      ],
    },
    {
      id: 'discard-giant',
      kind: 'do',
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
      id: 'angel-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Angel of the Lord has done its work, so it goes to your discard pile.', undefined, angel),
      actions: [{ type: 'moveCard', card: angel, to: myDiscard }],
    },
    {
      // The opponent held it from turn 2 for this: their blocker is gone and
      // Samson, alone in battle, would rescue a soul.
      id: 'opp-plays-martyr',
      kind: 'opponent',
      bubble: tim('surprised', 'They play Christian Martyr, on your turn! Under its picture it says: Discard a Hero.', undefined, theirMartyr),
      actions: [{ type: 'playToTerritory', card: theirMartyr, at: THEIR_DOMINANT_SPOT }],
      waitForNext: 'after',
    },
    {
      id: 'your-chance-3',
      kind: 'say',
      banner: ONE_CHANCE,
      bubbles: [
        tim('sad', 'They aim it at Samson. That would leave you nobody in battle, so you have Special Initiative.', atBanner, samson),
        tim('sad', 'But Special Initiative cannot help you either: no interrupt or negate can touch a Dominant.', atBanner),
      ],
    },
    {
      // The opponent carries out its own card: it chose the target, and the
      // Dominant is discarded once it has been played.
      id: 'martyr-discards',
      kind: 'opponent',
      leavesBattleByAbility: [samson],
      bubble: tim('sad', 'Samson goes to your discard pile, and Christian Martyr to theirs.', undefined, samson),
      actions: [
        { type: 'discard', card: samson },
        { type: 'discard', card: theirMartyr },
      ],
    },
    {
      id: 'they-held',
      kind: 'say',
      bubbles: [
        tim('happy', 'They kept Christian Martyr until their blocker was gone. A Dominant held for the right moment is hard to beat.', undefined, theirMartyr),
        tim('sad', 'Samson is gone, and so is your battle: only one is allowed a turn.', undefined, samson),
      ],
    },
    {
      id: 'end-battle-3',
      kind: 'do',
      bubble: tim('question', 'Nobody is left in the battle, so it ends with no winner. Choose End Battle.', atControl('end-battle')),
      allow: { controls: ['end-battle'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: [
        'Not that. Choose End Battle, beside the battle zone.',
        'Nobody is left to win this battle. Choose End Battle.',
      ],
    },
    {
      id: 'end-turn-3',
      kind: 'do',
      bubble: tim('question', 'You still hold Son of God, and it will keep. Choose End Turn.', atControl('end-turn'), sonOfGod),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 4, opponent: underdeck done to you, in battle -----------------
    {
      id: 'opp-attacks-4',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('happy', 'Your opponent draws three cards, and Benaiah attacks from their hand. He is 8 / 8.', undefined, benaiah),
      actions: [{ type: 'attack', hero: benaiah }],
    },
    {
      id: 'read-block-4',
      kind: 'say',
      bubbles: [
        tim('happy', "Tall Egyptian is 9 / 9. His 9 beats Benaiah's toughness of 8, and Benaiah's 8 cannot beat 9.", atCard(tallEgyptian)),
      ],
    },
    {
      id: 'block-4',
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
      id: 'opp-plays-parade',
      kind: 'opponent',
      bubble: tim('surprised', `They play Royal Parade, a good enhancement ${GOOD_ENH}. Benaiah is 11 / 11.`, undefined, royalParade),
      actions: [{ type: 'playEnhancement', card: royalParade, on: benaiah }],
    },
    {
      id: 'numbers-4',
      kind: 'say',
      bubbles: [
        tim('sad', "Benaiah's 11 beats Tall Egyptian's toughness of 9, and Tall Egyptian's 9 cannot beat 11.", atTotals, benaiah),
        tim('happy', 'You are losing, so the initiative is yours.', atBanner),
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
        'Try again. Ruthless, from your hand into battle.',
      ],
    },
    {
      id: 'numbers-ruthless',
      kind: 'say',
      bubbles: [
        tim('happy', "Tall Egyptian is 12 / 12. His 12 beats Benaiah's toughness of 11, and Benaiah's 11 cannot beat 12.", atTotals, tallEgyptian),
        tim('happy', 'Benaiah is losing, so the initiative is theirs.', atBanner, benaiah),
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
      bubble: tim('sad', 'They put Ruthless on the bottom of your deck, numbers and all. Then Pillar of Fire is discarded.', undefined, theirPillar),
      actions: [
        { type: 'underdeck', card: ruthless },
        { type: 'discard', card: theirPillar },
      ],
    },
    {
      id: 'numbers-4b',
      kind: 'say',
      bubbles: [
        tim('sad', "Tall Egyptian is back to 9 / 9, and Benaiah's 11 beats him.", atTotals, tallEgyptian),
        tim('sad', 'The initiative is yours, but you hold nothing that helps. Son of God rescues a soul; it cannot win a battle.', atBanner, sonOfGod),
      ],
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
        'Try again. Tall Egyptian, from the battle to your discard pile.',
      ],
    },
    {
      id: 'concede-4',
      kind: 'do',
      bubble: tim('question', 'Benaiah won, so say so. Choose Battle Lost.', atControl('battle-lost'), benaiah),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Battle Lost, beside the battle zone.', 'Benaiah won this battle. Choose Battle Lost to say so.'],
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
      // Benaiah came from their hand, so he goes to his place in their Heroes' row.
      id: 'opp-has-soul',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('sad', 'Your opponent has a soul now, and Benaiah goes home.', atZone('land-of-redemption', OPPONENT), benaiah),
      actions: [{ type: 'arrange', card: benaiah, at: THEIR_HERO_ROW }],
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
        tim('happy', 'Your turn. These are the three cards you drew.', atCards(...turn5Draw)),
        tim('happy', `New Jerusalem is a good Dominant ${LAMB}. It says: Copy the last good Dominant played during this phase.`, atCard(newJerusalem)),
      ],
    },
    {
      id: 'plan-5',
      kind: 'say',
      bubbles: [
        tim('happy', 'Holding Son of God pays off: with New Jerusalem after it, it rescues two souls.', undefined, sonOfGod),
        tim('happy', 'You need three: a battle for one, then Son of God and New Jerusalem for two.', undefined, sonOfGod),
        tim('happy', "Played in your battle, Son of God would be that battle's rescue. After it, it rescues a soul of its own.", undefined, sonOfGod),
      ],
    },
    {
      id: 'read-eli',
      kind: 'say',
      bubbles: [
        tim('happy', 'So the battle comes first. Eli is 8 / 8, and he makes the rescue attempt.', atCard(eli)),
      ],
    },
    {
      id: 'attack-5',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Put Eli into battle, straight from your hand.', atCard(eli)),
      allow: { moves: [{ card: eli, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: eli, side: LEARNER }],
      notThatOne: [
        'Not quite. Eli makes the rescue attempt, so put him into battle.',
        'Take Eli from your hand and put him in the battle zone.',
        'Try again. Eli, from your hand into battle.',
      ],
    },
    {
      id: 'opp-no-block-5',
      kind: 'opponent',
      bubble: tim('happy', 'Their Evil Characters in hand are too small to stop Eli, so they do not block.', undefined, eli),
      actions: [],
    },
    {
      id: 'win-5',
      kind: 'do',
      bubble: tim('question', 'Nobody blocks Eli. Choose Win Battle.', atControl('win-battle'), eli),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Nobody blocks Eli'),
    },
    {
      id: 'soul-5',
      kind: 'opponent',
      bubble: tim('happy', 'Your opponent gives up another Lost Soul. Two rescued, two to go!', atZone('land-of-redemption', LEARNER)),
      actions: [
        { type: 'chooseSoul', soul: theirSecondSoul },
        { type: 'arrange', card: eli, at: HERO_ROW },
      ],
    },
    {
      id: 'any-phase',
      kind: 'say',
      phase: 'discard',
      bubbles: [
        tim('happy', 'Your battle is over, and this is your Discard Phase. A Dominant works in any phase, even this one.', atCard(sonOfGod)),
      ],
    },
    {
      id: 'play-son-of-god',
      kind: 'do',
      bubble: tim('question', 'Play Son of God: put it in your territory.', atCard(sonOfGod)),
      allow: { moves: [{ card: sonOfGod, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: sonOfGod, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Son of God by putting it in your territory.',
        'Take Son of God from your hand and put it in your territory.',
        'Try again. Son of God, from your hand into your territory.',
      ],
    },
    {
      id: 'take-soul-3',
      kind: 'do',
      bubble: tim('question', 'Son of God rescues a Lost Soul with no battle. Put their Lost Soul in your Land of Redemption.', atCard(theirThirdSoul)),
      allow: { moves: [{ card: theirThirdSoul, from: theirBondage, to: myRedemption }] },
      expect: [{ type: 'souls', seat: LEARNER, count: 3 }],
      notThatOne: [
        "Not quite. Take the Lost Soul from your opponent's Land of Bondage.",
        'The soul goes in your Land of Redemption, with the other two.',
        'Try again. Their Lost Soul, into your Land of Redemption.',
      ],
    },
    {
      // Discarded before New Jerusalem is played: a Dominant is discarded once
      // it is played, and a player controls one at a time (REG p. 103-104).
      id: 'son-of-god-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Three rescued! Son of God has done its work, so it goes to your discard pile.', undefined, sonOfGod),
      actions: [{ type: 'moveCard', card: sonOfGod, to: myDiscard }],
    },
    {
      id: 'play-new-jerusalem',
      kind: 'do',
      bubble: tim('question', 'Now play New Jerusalem: put it in your territory.', atCard(newJerusalem)),
      allow: { moves: [{ card: newJerusalem, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: newJerusalem, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play New Jerusalem by putting it in your territory.',
        'Take New Jerusalem from your hand and put it in your territory.',
        'Try again. New Jerusalem, from your hand into your territory.',
      ],
    },
    {
      id: 'copy',
      kind: 'say',
      bubbles: [
        tim('happy', 'New Jerusalem copies Son of God, on top of your discard pile: Rescue a Lost Soul.', atZone('discard', LEARNER), sonOfGod),
        tim('happy', 'Order matters: a copy needs a good Dominant played before it in the same phase.', undefined, newJerusalem),
      ],
    },
    {
      id: 'take-soul-4',
      kind: 'do',
      bubble: tim('question', 'That soul is your fourth, so it wins the game. Put their last Lost Soul in your Land of Redemption.', atCard(theirFourthSoul)),
      allow: { moves: [{ card: theirFourthSoul, from: theirBondage, to: myRedemption }] },
      expect: [{ type: 'souls', seat: LEARNER, count: 4 }],
      notThatOne: [
        "Not quite. Take the last Lost Soul from your opponent's Land of Bondage.",
        'The soul goes in your Land of Redemption, with the other three.',
        'Try again. Their Lost Soul, into your Land of Redemption.',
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
        tim('happy', 'That is the game! Once a Dominant is played, no prevent, interrupt or negate can stop it.', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'Next lesson is all about Lost Souls. Good game!'),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Four Lost Souls rescued. You won again!'),
      learned: ['Dominants', 'Any turn', 'Holding Son of God', 'New Jerusalem'],
    },
  ],
};
