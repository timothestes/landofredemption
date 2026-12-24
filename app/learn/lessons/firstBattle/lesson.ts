// The first-battle lesson: a short game to four Lost Souls, with both decks in
// dealt order, eight-card opening hands, the steps, and everything BaboonyTim
// says. This is a draft for the site owner to edit. All wording is here; the
// runner holds none.
//
// Writing his lines: friendly, plain, brief. One or two short sentences a
// bubble (a line the site owner wrote himself stays as he wrote it; the test
// lists them). An instruction names the outcome ("Put Samson into battle"),
// never the gesture, because a phone taps where a desktop drags. Every "not
// that one" line says the whole instruction again, since it replaces the
// bubble.
//
// A card Tim rings can be moved from that bubble on, when moving it is what
// the next step asks for: the runner takes the move and skips the instruction
// (and any lines of his still to come before it). So a line that has to be
// read before the move should not ring the card.
//
// Step ids name the part a card plays ("place-hero", "read-blocker"), not the
// card, so the cast can change without renaming steps.
//
// The game, turn by turn (the learner's souls / the opponent's):
//   1  learner   Samson attacks from hand and is not blocked.            1 / 0
//   2  opponent  Asahel attacks from territory; Egyptian Charioteers
//                block from hand and win. Initiative is named here.
//   3  learner   Samson attacks from territory; Goliath blocks from hand.
//                Strength, Come and Fight, Honey.                        2 / 0
//   4  opponent  Abishai attacks from hand; Pharaoh's Horsemen block for
//                their ability (draw 2) and draw an evil enhancement.
//                It puts them ahead; Royal Parade puts Abishai back.     2 / 1
//   5  learner   Samson and the Governors destroy each other, which
//                still rescues a soul; Son of God wins the game.         4 / 1
//
// A character can attack or block straight from a hand as well as from a
// territory. The site owner asked (2026-11-27) for the lesson to say so again
// and again, so both are shown, by both players, and Tim says which it is.
//
// Tim's lines about the numbers in a battle point at the battle's totals (each
// side's numbers added up). His lines about who has the initiative point at
// the banner over the battle, which says so. Any line that names a card shows
// it in the card preview beside the table: through `pointAt`, or `preview`
// when the line points somewhere else.
//
// The lesson stops for the learner wherever the opponent does something on
// its own turn that is worth a look: it waits for Next after the opponent has
// set its characters down, and before the opponent ends its turn (the site
// owner, 2026-11-27: "Pressing next should have it become our turn").
//
// Nobody plays an enhancement "straight away": a block comes first, then the
// numbers say who is losing, and the losing player has initiative. Tim says
// that each time, because a Dominant can be played in between.
//
// A full game goes to five. The site owner cut this one to four (2026-11-27) to
// keep the first lesson short; the hand limit, stalemates and an enhancement's
// ability are left for the next lesson.

import {
  LINE_ICONS,
  type Bubble,
  type CardPart,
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
  ISHBIBENOBS_SPEAR,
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
  PALE_GREEN_ENHANCEMENT,
  PHARAOH,
  PHARAOHS_BUTLER,
  PHARAOHS_HORSEMEN,
  PHILISTINE_ARCHER,
  PHILISTINE_GOVERNORS,
  ROYAL_PARADE,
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
//   - The learner holds no evil enhancement until the Horsemen draw one on
//     turn 4, and that one is the only one (the battle is lost for want of a
//     second).
//   - The learner's only gold enhancements are Strength and Honey from a
//     Lion. Both are spent on turn 3, so nothing can save Samson on turn 5.
//   - No Evil Character the learner holds on turn 4 can survive Abishai's 8,
//     and none of them can band another one in.
//   - The opponent opens with no Evil Character (turn 1 is not blocked), holds
//     no good enhancement before turn 4 (Asahel gets no help), holds exactly
//     one black enhancement on turn 3, and exactly two on turn 5.
//   - The learner's hand is eight or fewer at the end of every turn.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand.
  LOST_SOUL_PRISONER, LOST_SOUL_SHUT_DOOR,
  SAMSON, GIDEON, JEPHTHAH, TOLA, STRENGTH, EGYPTIAN_CHARIOTEERS, PHARAOHS_HORSEMEN, PHARAOHS_BUTLER,
  // Turn 3: a soul, then the second enhancement Samson needs against Goliath.
  LOST_SOUL_CAPTIVE,
  HONEY_FROM_A_LION, EGYPTIAN_SOOTHSAYERS, BARAK,
  // Turn 4: the two cards Pharaoh's Horsemen draw.
  PALE_GREEN_ENHANCEMENT, SAMUEL,
  // Turn 5: Son of God ends the game.
  SON_OF_GOD, EGYPTIAN_HARVESTERS, SHAMGAR,
  // Never drawn. They keep the deck from running out.
  EHUDS_DAGGER, DEBORAH, EGYPTIAN_ARCHER, TALL_EGYPTIAN, PHARAOH,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal: seven Heroes and one black enhancement.
  LOST_SOUL_WIDOW, LOST_SOUL_LOST_BOY,
  ASAHEL, JOAB, HUSHAI, ELEAZAR, DAVID, BENAIAH, JONATHAN, COME_AND_FIGHT,
  // Turn 2.
  LOST_SOUL_PRISONER,
  GOLIATH, ABISHAI, PHILISTINE_GOVERNORS,
  // Turn 4: the purple enhancement Abishai wins with, and the two black ones
  // the Governors use on turn 5.
  LOST_SOUL_CAPTIVE,
  ROYAL_PARADE, ISHBIBENOBS_SPEAR, NO_BLACKSMITHS,
  // Never drawn.
  LOST_SOUL_SHEPHERDS,
  ELHANAN, SERVANTS_OF_ACHISH, TWELVE_FINGERED_GIANT, PHILISTINE_ARCHER, LAHMI, ISHBIBENOB,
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
const closeUp = (card: CardRef, part: CardPart): LessonTarget => ({ kind: 'cardPart', card, part });

const tim = (mood: Mood, text: string, pointAt?: LessonTarget, preview?: CardRef): Bubble => ({ text, mood, pointAt, preview });

// The icon printed in a card's corner box, drawn in the line where it is named.
const CROSS = LINE_ICONS.hero.char;
const DRAGON = LINE_ICONS.evilCharacter.char;
const GOOD_ENH = LINE_ICONS.goodEnhancement.char;
const EVIL_ENH = LINE_ICONS.evilEnhancement.char;
const LAMB = LINE_ICONS.goodDominant.char;

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myDiscard = { zone: 'discard', seat: LEARNER } as const;
const myRedemption = { zone: 'land-of-redemption', seat: LEARNER } as const;
const theirBondage = { zone: 'land-of-bondage', seat: OPPONENT } as const;

const samson = mine(SAMSON);
const strength = mine(STRENGTH);
const honey = mine(HONEY_FROM_A_LION);
const tola = mine(TOLA);
const charioteers = mine(EGYPTIAN_CHARIOTEERS);
const horsemen = mine(PHARAOHS_HORSEMEN);
const sonOfGod = mine(SON_OF_GOD);
// The evil enhancement the Horsemen draw, and the card drawn with it, which
// the script never plays.
const greenBoost = mine(PALE_GREEN_ENHANCEMENT);
const secondDrawn = mine(SAMUEL);
// The three cards of each of the learner's turn draws, as they lie in the hand.
const turn3Draw = [honey, mine(EGYPTIAN_SOOTHSAYERS), mine(BARAK)];
const turn5Draw = [sonOfGod, mine(EGYPTIAN_HARVESTERS), mine(SHAMGAR)];

const asahel = theirs(ASAHEL);
const joab = theirs(JOAB);
const hushai = theirs(HUSHAI);
const abishai = theirs(ABISHAI);
const goliath = theirs(GOLIATH);
const governors = theirs(PHILISTINE_GOVERNORS);
const comeAndFight = theirs(COME_AND_FIGHT);
const royalParade = theirs(ROYAL_PARADE);
const spear = theirs(ISHBIBENOBS_SPEAR);
const noBlacksmiths = theirs(NO_BLACKSMITHS);
// The order the opponent's souls leave in. The fourth is taken with Son of God.
const theirFirstSoul = theirs(LOST_SOUL_WIDOW);
const theirSecondSoul = theirs(LOST_SOUL_LOST_BOY);
const theirThirdSoul = theirs(LOST_SOUL_PRISONER);
const theirFourthSoul = theirs(LOST_SOUL_CAPTIVE);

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

  stopped: tim('sad', "Something went wrong. Restart the lesson and we'll try again."),

  steps: [
    // --- Start --------------------------------------------------------------
    {
      id: 'welcome',
      kind: 'say',
      bubbles: [
        tim('happy', "Hi, I'm BaboonyTim! Let's play a game of Redemption together."),
        tim('happy', 'A full game is won by rescuing five Lost Souls before your opponent does.'),
        tim('happy', "Today, we'll play a shorter game. Whoever rescues 4 will be the winner."),
        tim('happy', "These are your opponent's Lost Souls, in their Land of Bondage. They're the ones you're trying to rescue.", atCards(theirFirstSoul, theirSecondSoul)),
        tim('happy', "And these are your Lost Souls. Your opponent is trying to rescue them, so you'll need to defend them!", atCards(mine(LOST_SOUL_PRISONER), mine(LOST_SOUL_SHUT_DOOR))),
        tim('happy', 'This is your hand. You start with eight cards, and only you can see them.', atZone('hand', LEARNER)),
        tim('happy', `Every deck has Heroes ${CROSS} to rescue with and Evil Characters ${DRAGON} to block with. You have both in your hand!`, atZone('hand', LEARNER)),
      ],
    },
    // One card large over the table, a part at a time (the site owner,
    // 2026-12-16: "being very explicit about the structure of a card"). The
    // six lines about Tola are the ones he approved, word for word. It is
    // Tola because he is in the opening hand, he has an ability, and his
    // 6 / 4 tells strength from toughness where Samson's 10 / 10 cannot.
    {
      id: 'read-card',
      kind: 'say',
      bubbles: [
        tim('happy', "Let's take a closer look at a card. This is Tola.", closeUp(tola, 'whole')),
        tim('happy', `The cross ${CROSS} means he's a Hero.`, closeUp(tola, 'icon')),
        tim('happy', '6 is his strength, which is how hard he hits. 4 is his toughness, which is how much he can take.', closeUp(tola, 'numbers')),
        tim('happy', "The color of this box is his brigade. Tola's brigade is gold.", closeUp(tola, 'brigade')),
        tim('happy', "This is his special ability. Tola's lets you draw 2 cards.", closeUp(tola, 'ability')),
        tim('happy', 'And this is the Bible verse he comes from.', closeUp(tola, 'verse')),
        tim('happy', `Evil Characters have a dragon ${DRAGON} in the top corner, not a cross ${CROSS}. You're holding three of them.`, atCards(charioteers, horsemen, mine(PHARAOHS_BUTLER)), charioteers),
      ],
    },

    // --- Turn 1, learner: an unblocked rescue, straight from the hand --------
    {
      id: 'phase-bar',
      kind: 'say',
      bubbles: [
        tim('happy', "Every turn moves through phases, and this bar shows which phase you're in. I'll move it for you today.", atControl('phase-bar')),
      ],
    },
    {
      id: 'read-hero',
      kind: 'say',
      bubbles: [
        tim('happy', `This is Samson. He's a Hero ${CROSS}, and Heroes rescue Lost Souls.`, atCard(samson)),
        tim('happy', "A Hero can go into battle straight from your hand. He doesn't have to be on the table first.", atCard(samson)),
      ],
    },
    {
      id: 'attack-1',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', "Let's make a rescue attempt! Put Samson into battle, straight from your hand.", atCard(samson)),
      allow: { moves: [{ card: samson, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: [
        'Not quite. Take Samson from your hand and put him into battle.',
        'Put Samson in the battle zone, in the middle of the table.',
        'Almost! Move Samson from your hand into battle.',
      ],
    },
    {
      id: 'unblocked',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your opponent can block with an Evil Character, from their hand or from their territory.'),
        tim('happy', "They don't have any Evil Characters to block with this turn. Nobody is standing in Samson's way!", undefined, samson),
      ],
    },
    {
      id: 'win-1',
      kind: 'do',
      bubble: tim('question', "A Hero who isn't blocked rescues a Lost Soul, so you win the battle! Choose Win Battle.", atControl('win-battle'), samson),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Win Battle, next to the battle zone.', "Samson wasn't blocked, so you won the battle! Choose Win Battle."],
    },
    {
      id: 'soul-1',
      kind: 'opponent',
      bubble: tim('happy', 'The player losing a Lost Soul gets to choose which one to give up.', atZone('land-of-bondage', OPPONENT)),
      actions: [{ type: 'chooseSoul', soul: theirFirstSoul }],
    },
    {
      id: 'redeemed-1',
      kind: 'say',
      bubbles: [
        tim('happy', 'That Lost Soul is in your Land of Redemption now. One rescued, three to go!', atZone('land-of-redemption', LEARNER)),
        tim('happy', "Samson wasn't defeated, so he stays in play. After the battle, he goes to your territory.", atCard(samson)),
        tim('happy', 'Your territory is where your characters wait between battles.', atZone('territory', LEARNER)),
        tim('happy', 'A character in your territory can go into battle from there on a later turn.', atZone('territory', LEARNER)),
      ],
    },
    {
      id: 'end-turn-1',
      kind: 'do',
      bubble: tim('question', "That's everything for this turn. Choose End Turn.", atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: ["There's nothing else to do this turn. Choose End Turn.", "End Turn starts your opponent's turn. Choose it now."],
    },

    // --- Turn 2, opponent: the learner blocks and wins ----------------------
    {
      id: 'opp-draws',
      kind: 'say',
      bubbles: [
        tim('happy', "Now it's your opponent's turn. Every turn after the first starts by drawing three cards."),
        tim('happy', 'They drew a Lost Soul. A Lost Soul goes straight to the Land of Bondage, and another card is drawn instead.', atCard(theirThirdSoul)),
      ],
    },
    {
      id: 'opp-plays-1',
      kind: 'opponent',
      phase: 'preparation',
      waitForNext: 'after',
      bubble: tim('happy', 'They put three Heroes in their territory. You can put as many characters in your territory as you like.'),
      actions: [
        { type: 'playToTerritory', card: asahel },
        { type: 'playToTerritory', card: joab },
        { type: 'playToTerritory', card: hushai },
      ],
    },
    {
      id: 'opp-attacks-1',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', "Asahel attacks from their territory! He's trying to rescue one of your Lost Souls.", undefined, asahel),
      actions: [{ type: 'attack', hero: asahel }],
    },
    {
      id: 'read-blocker',
      kind: 'say',
      bubbles: [
        // The site owner's line (2026-11-28).
        tim('happy', "We'll want to block him. Try blocking with Egyptian Charioteers by placing them into battle.", atCard(charioteers)),
        tim('happy', `They're an Evil Character ${DRAGON}, and blockers can come straight from your hand, just like Samson did.`, atCard(charioteers)),
        tim('happy', "They're 6 / 8: strength 6, toughness 8. We'll learn about special abilities soon.", atCard(charioteers)),
      ],
    },
    {
      id: 'block-1',
      kind: 'do',
      bubble: tim('question', "Let's block the rescue! Put Egyptian Charioteers into battle, straight from your hand.", atCard(charioteers)),
      allow: { moves: [{ card: charioteers, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: charioteers, side: LEARNER }],
      notThatOne: [
        'Not quite. Your blocker is Egyptian Charioteers, so put that card into battle.',
        'Take Egyptian Charioteers from your hand and put them in the battle zone.',
        'Try again. Move Egyptian Charioteers from your hand into battle.',
      ],
    },
    {
      id: 'numbers-1',
      kind: 'say',
      bubbles: [
        tim('happy', 'A character is defeated when the strength against it is equal to or greater than its toughness.'),
        // Both comparisons, with every number named: Asahel's 4 / 4 once let a
        // learner take either number for his toughness (feedback, 2026-11-30).
        tim('happy', 'Asahel is 4 / 5: strength 4, toughness 5.', atCard(asahel)),
        tim('happy', "Your Charioteers' strength 6 beats Asahel's toughness 5, so Asahel is losing.", atCard(asahel)),
        tim('happy', "Asahel's strength 4 can't beat your Charioteers' toughness 8, so they're winning!", atCard(charioteers)),
        tim('happy', "These numbers add up each side of the battle, so you can see who's winning. Yours are on the right.", atTotals),
        tim('happy', "The battle isn't over yet. The player who's losing has initiative, which means they can play an enhancement.", atBanner),
        // Where enhancements are first met: both kinds, each with its icon
        // (the site owner, 2026-11-28).
        tim('happy', `Enhancements raise strength and toughness. Good enhancements ${GOOD_ENH} are for Heroes ${CROSS}, evil enhancements ${EVIL_ENH} for Evil Characters ${DRAGON}.`),
        tim('happy', `Your opponent doesn't have any good enhancements ${GOOD_ENH} that Asahel can use.`, atCard(asahel)),
      ],
    },
    {
      id: 'opp-loses-1',
      kind: 'opponent',
      bubble: tim('happy', 'So Asahel is defeated. He goes to his owner\'s discard pile, and the rescue fails.', undefined, asahel),
      actions: [
        { type: 'discard', card: asahel },
        { type: 'concedeBattle', as: 'attacker' },
      ],
    },
    {
      id: 'blocked',
      kind: 'say',
      bubbles: [
        tim('happy', 'You stopped the rescue! Your Charioteers go to your territory, ready for another turn.', atCard(charioteers)),
        // The way players lay a territory out (the site owner, 2026-11-28).
        tim('happy', `Most players keep Heroes ${CROSS} in a row along the top of their territory, and Evil Characters ${DRAGON} in a row below.`, atZone('territory', LEARNER)),
      ],
    },
    {
      id: 'opp-ends-1',
      kind: 'opponent',
      waitForNext: 'before',
      bubble: tim('happy', "They don't have anything else to do, so they end their turn."),
      actions: [{ type: 'endTurn' }],
    },

    // --- Turn 3, learner: Samson against Goliath ----------------------------
    // The lead changes hands with every card: Goliath blocks (ahead), Strength
    // (Samson ahead), Come and Fight (Goliath ahead), Honey from a Lion (Samson wins).
    {
      id: 'turn-3',
      kind: 'say',
      bubbles: [
        tim('happy', "Now it's your turn. Every turn after the first begins with the draw phase.", atControl('phase-bar')),
        tim('happy', 'In the draw phase you draw three cards. These are the three you just drew.', atCards(...turn3Draw)),
        tim('happy', 'You drew a Lost Soul too. It went to your Land of Bondage, and another card was drawn in its place.', atCard(mine(LOST_SOUL_CAPTIVE))),
      ],
    },
    {
      id: 'attack-2',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', "Let's attack with Samson again. Place him into battle from your territory.", atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: [
        'Not quite. Samson makes the rescue attempt, so put him into battle.',
        'Samson is in your territory. Take him from there and put him into battle.',
        'Try again. Move Samson from your territory into battle.',
      ],
    },
    {
      id: 'opp-blocks',
      kind: 'opponent',
      bubble: tim('surprised', "Your opponent blocks with Goliath, straight from their hand! You couldn't see him coming.", undefined, goliath),
      actions: [{ type: 'block', character: goliath }],
    },
    {
      id: 'losing',
      kind: 'say',
      bubbles: [
        tim('sad', 'Goliath is 12 / 12 and Samson is only 10 / 10. Right now, Samson is losing.', atTotals, goliath),
        tim('happy', "You're losing, so this time it's your initiative. That means you can play an enhancement!", atBanner),
        // Before the line that rings Strength: from that line on the learner
        // may play it at once, and the rest of this step is skipped.
        tim('happy', "Remember, brigade is the color of the corner box, not the border. Samson's is gold, just like Tola's.", atCard(samson)),
        tim('happy', `You have a good enhancement ${GOOD_ENH} called Strength. It adds 4 / 4 to a character of the same brigade, or color.`, atCard(strength)),
      ],
    },
    {
      id: 'play-strength',
      kind: 'do',
      bubble: tim('question', "Strength matches the same brigade on Samson, so he can use it. Play it on him in battle.", atCard(strength)),
      allow: { moves: [{ card: strength, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: strength, side: LEARNER }],
      notThatOne: [
        'Not quite. Play the Strength card, into battle with Samson.',
        'Take the Strength card from your hand and put it into battle, next to Samson.',
        'Try again. Move the Strength card from your hand into battle.',
      ],
    },
    {
      id: 'numbers-2',
      kind: 'say',
      bubbles: [
        tim('happy', "10 plus 4 is 14. Samson is 14 / 14 now, and his strength 14 beats Goliath's toughness 12!", atTotals, samson),
        tim('happy', "Now your opponent is losing, so it's their initiative.", atBanner),
      ],
    },
    {
      id: 'opp-enhances',
      kind: 'opponent',
      bubble: tim('surprised', `They play Come and Fight! It's an evil enhancement ${EVIL_ENH}, black like Goliath, and it adds 3 / 3.`, undefined, comeAndFight),
      actions: [{ type: 'playEnhancement', card: comeAndFight, on: goliath }],
    },
    {
      id: 'losing-again',
      kind: 'say',
      bubbles: [
        tim('sad', "Goliath is 15 / 15 now. His strength 15 beats Samson's toughness 14.", atTotals, goliath),
        tim('happy', 'You are losing again, so the initiative is yours. Honey from a Lion is gold too, and adds 2 / 2. You could win the battle yet!', atCard(honey)),
      ],
    },
    {
      id: 'play-second',
      kind: 'do',
      bubble: tim('question', "Let's play Honey from a Lion on Samson! Put it into battle with him.", atCard(honey)),
      allow: { moves: [{ card: honey, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: honey, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Honey from a Lion, into battle with Samson.',
        'Take Honey from a Lion from your hand and put it into battle, next to Samson.',
        'Try again. Move Honey from a Lion from your hand into battle.',
      ],
    },
    {
      id: 'numbers-3',
      kind: 'say',
      bubbles: [
        tim('happy', "Samson is 16 / 16 now. His strength 16 beats Goliath's toughness 15!", atTotals, samson),
        tim('happy', "It's their initiative again, but they don't have any more black enhancements to play. They lose the battle!", atBanner),
      ],
    },
    {
      id: 'win-2',
      kind: 'do',
      bubble: tim('question', 'You won this battle! Choose Win Battle.', atControl('win-battle'), samson),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Win Battle, next to the battle zone.', 'Samson beat Goliath, so you won the battle! Choose Win Battle.'],
    },
    {
      id: 'soul-2',
      kind: 'opponent',
      bubble: tim('happy', 'Goliath is defeated, so your opponent discards him. Then they give up another Lost Soul.', undefined, goliath),
      actions: [
        { type: 'discard', card: goliath },
        { type: 'chooseSoul', soul: theirSecondSoul },
      ],
    },
    {
      id: 'redeemed-2',
      kind: 'say',
      bubbles: [
        tim('happy', 'Two souls rescued! Two to go.', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'After the battle, any enhancements that were played are discarded.', atZone('discard', LEARNER)),
      ],
    },
    {
      id: 'end-turn-2',
      kind: 'do',
      bubble: tim('question', "That's everything for this turn. Choose End Turn.", atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: ["There's nothing else to do this turn. Choose End Turn.", "End Turn starts your opponent's turn. Choose it now."],
    },

    // --- Turn 4, opponent: a special ability, enhancements both ways, a loss --
    // Abishai 8 / 8 against the Horsemen 7 / 6. The enhancement they draw makes
    // them 10 / 9 (ahead); Royal Parade makes Abishai 11 / 11 (ahead for good).
    {
      id: 'opp-plays-2',
      kind: 'opponent',
      phase: 'preparation',
      waitForNext: 'after',
      bubble: tim('happy', 'Your opponent draws three cards, and puts Philistine Governors in their territory.', undefined, governors),
      actions: [{ type: 'playToTerritory', card: governors }],
    },
    {
      id: 'opp-attacks-2',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', "Abishai attacks straight from their hand, and he's 8 / 8. Watch out!", undefined, abishai),
      actions: [{ type: 'attack', hero: abishai }],
    },
    {
      id: 'read-ability',
      kind: 'say',
      bubbles: [
        tim('sad', 'Abishai is stronger than every Evil Character you have. None of them have enough toughness to hold him back.', undefined, abishai),
        tim('happy', "When the numbers can't win you a battle, sometimes a special ability can!"),
        tim('happy', "Pharaoh's Horsemen has a special ability, written under its picture: Draw 2 cards.", atCard(horsemen)),
        tim('happy', "Maybe one of those two cards can win you this battle. Let's find out!", atCard(horsemen)),
        tim('happy', "A character's special ability usually happens when it enters battle. So blocking with them gets you two new cards!", atCard(horsemen)),
      ],
    },
    {
      id: 'block-2',
      kind: 'do',
      bubble: tim('question', "Let's block with Pharaoh's Horsemen! Put them into battle from your hand.", atCard(horsemen)),
      allow: { moves: [{ card: horsemen, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: horsemen, side: LEARNER }],
      notThatOne: [
        'Not quite. The blocker this time is Pharaoh\'s Horsemen, so put that card into battle.',
        'Take Pharaoh\'s Horsemen from your hand and put them in the battle zone.',
        "Try again. Move Pharaoh's Horsemen from your hand into battle.",
      ],
    },
    {
      // The ring is on the Draw button. On a phone that button is folded away,
      // so the ring falls back to the deck (see LessonLayer); both draw a card.
      id: 'use-ability',
      kind: 'do',
      bubble: tim('question', 'Now do what the card says and draw two cards. Choose Draw, once for each card.', atControl('draw'), horsemen),
      allow: { controls: ['draw'] },
      draws: 2,
      expect: [
        { type: 'cardInZone', card: greenBoost, zone: 'hand', seat: LEARNER },
        { type: 'cardInZone', card: secondDrawn, zone: 'hand', seat: LEARNER },
      ],
      notThatOne: [
        'Not that one. Choose Draw to draw a card: the ring shows you where.',
        'The Horsemen let you draw two cards. Draw them one at a time, where the ring is.',
      ],
    },
    {
      id: 'numbers-4',
      kind: 'say',
      bubbles: [
        tim('happy', `You drew two new cards, thanks to the Horsemen! One is ${PALE_GREEN_ENHANCEMENT.name}, an evil enhancement ${EVIL_ENH} that adds 3 / 3.`, atCard(greenBoost)),
        tim('sad', "Now back to the battle! Abishai's strength is 8 and the Horsemen's toughness is only 6, so they're losing.", atTotals, abishai),
        tim('happy', "You're losing, so it's your initiative. Your new card is pale green like the Horsemen, so they can use it!", atCard(greenBoost)),
      ],
    },
    {
      id: 'play-evil',
      kind: 'do',
      bubble: tim('question', `Let's play ${PALE_GREEN_ENHANCEMENT.name} on your Horsemen! Put it into battle with them.`, atCard(greenBoost)),
      allow: { moves: [{ card: greenBoost, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: greenBoost, side: LEARNER }],
      notThatOne: [
        `Not quite. Play ${PALE_GREEN_ENHANCEMENT.name}, into battle with your Horsemen.`,
        `Take ${PALE_GREEN_ENHANCEMENT.name} from your hand and put it into battle, next to the Horsemen.`,
        `Try again. Move ${PALE_GREEN_ENHANCEMENT.name} from your hand into battle.`,
      ],
    },
    {
      id: 'numbers-5',
      kind: 'say',
      bubbles: [
        tim('happy', "The Horsemen are 10 / 9 now. Their strength 10 beats Abishai's toughness 8, and his strength 8 can't beat their toughness 9.", atTotals, horsemen),
        tim('happy', "Now your opponent is losing, so it's their initiative.", atBanner),
      ],
    },
    {
      id: 'opp-enhances-2',
      kind: 'opponent',
      bubble: tim('surprised', `They play Royal Parade! It's a good enhancement ${GOOD_ENH}, purple like Abishai, and it adds 3 / 3.`, undefined, royalParade),
      actions: [{ type: 'playEnhancement', card: royalParade, on: abishai }],
    },
    {
      id: 'lost',
      kind: 'say',
      bubbles: [
        tim('sad', "Abishai is 11 / 11 now. His strength 11 beats the Horsemen's toughness 9, and their strength 10 can't beat his toughness 11.", atTotals, abishai),
        tim('sad', `It's your initiative again, but you don't have any evil enhancements ${EVIL_ENH} left. Oh no, you lost this battle!`, atBanner),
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
        "Try again. Move Pharaoh's Horsemen from the battle to your discard pile.",
      ],
    },
    {
      id: 'concede',
      kind: 'do',
      bubble: tim('question', 'Abishai won this one. Choose Battle Lost.', atControl('battle-lost'), abishai),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Abishai won this battle. Choose Battle Lost.'],
    },
    {
      id: 'give-soul',
      kind: 'do',
      bubble: tim('question', 'You lost this one, so you pick which Lost Soul to give up.', atControl('soul-chooser')),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'souls', seat: OPPONENT, count: 1 }],
      notThatOne: ['Pick one of your Lost Souls to give up.', "Any of your Lost Souls will do. They're all worth the same."],
    },
    {
      id: 'opp-ends-2',
      kind: 'opponent',
      waitForNext: 'before',
      bubble: tim('sad', "Your opponent rescued one Lost Soul, so now it's a race! They don't have anything else to do, so they end their turn.", atZone('land-of-redemption', OPPONENT)),
      actions: [{ type: 'endTurn' }],
    },

    // --- Turn 5, learner: mutual destruction, then a Dominant wins the game --
    // Samson 10 / 10 against the Governors 2 / 4. Ishbibenob's Spear makes them
    // 7 / 4 (still losing), No Blacksmiths in Israel 11 / 6: both sides defeated.
    {
      id: 'turn-5',
      kind: 'say',
      bubbles: [
        tim('happy', 'Your turn again, so you draw three cards.', atCards(...turn5Draw)),
        tim('happy', `Look what you drew: Son of God! It's a Dominant ${LAMB}, and a Dominant can be played at any time.`, atCard(sonOfGod)),
        tim('happy', "Let's keep it in your hand for now and play it later. You don't have to play a Dominant right away.", atCard(sonOfGod)),
        tim('happy', "Usually it's a good idea to hold a Dominant in your hand until the right opportunity.", atCard(sonOfGod)),
      ],
    },
    {
      id: 'attack-3',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', "Let's keep attacking with Samson, though another Hero could attack instead. Put him into battle from your territory.", atCard(samson)),
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samson, side: LEARNER }],
      notThatOne: [
        'Not quite. Samson makes the rescue attempt, so put him into battle.',
        'Samson is in your territory. Take him from there and put him into battle.',
        'Try again. Move Samson from your territory into battle.',
      ],
    },
    {
      id: 'opp-blocks-2',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with Philistine Governors, from their territory.', undefined, governors),
      actions: [{ type: 'block', character: governors }],
    },
    {
      id: 'blocker-losing',
      kind: 'say',
      bubbles: [
        tim('happy', "The Governors are only 2 / 4, so Samson's strength 10 easily beats their toughness 4.", atTotals, governors),
        tim('happy', "Your opponent is losing, so it's their initiative. That means they can play an enhancement.", atBanner),
      ],
    },
    {
      id: 'opp-enhances-3',
      kind: 'opponent',
      bubble: tim('surprised', `They play Ishbibenob's Spear, an evil enhancement ${EVIL_ENH} that adds 5 / 0. The Governors are 7 / 4, and still losing.`, undefined, spear),
      actions: [{ type: 'playEnhancement', card: spear, on: governors }],
    },
    {
      id: 'opp-enhances-4',
      kind: 'opponent',
      bubble: tim('surprised', `Still losing, so they play again! No Blacksmiths in Israel ${EVIL_ENH} adds 4 / 2.`, undefined, noBlacksmiths),
      actions: [{ type: 'playEnhancement', card: noBlacksmiths, on: governors }],
    },
    {
      id: 'mutual',
      kind: 'say',
      bubbles: [
        tim('surprised', "The Governors are 11 / 6. Their strength 11 beats Samson's toughness 10, and his strength 10 still beats their toughness 6.", atTotals, governors),
        tim('happy', "Both sides would be defeated. That's called mutual destruction!", atTotals),
        tim('happy', "When that happens, the player who didn't play the last card gets initiative. They played it, so it's your initiative.", atBanner),
        tim('sad', "You don't have any gold enhancements left to save Samson, and your opponent doesn't have anything else to play.", atTotals, samson),
        tim('happy', 'In a mutual destruction every character in the battle is discarded, but the rescue still succeeds!', atTotals),
      ],
    },
    {
      id: 'discard-hero',
      kind: 'do',
      bubble: tim('question', 'Samson gave everything and sacrificed himself. How thematic! Put him in your discard pile.', atCard(samson)),
      allow: { moves: [{ card: samson, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: samson, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Take Samson out of the battle and put him in your discard pile.',
        'A defeated character goes to its owner\'s discard pile. Put Samson in yours.',
        'Try again. Move Samson from the battle to your discard pile.',
      ],
    },
    {
      id: 'win-3',
      kind: 'do',
      bubble: tim('question', 'The rescue succeeded even though Samson died, so you won the battle! Choose Win Battle.', atControl('win-battle'), samson),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Win Battle, next to the battle zone.', 'A mutual destruction still rescues a soul. Choose Win Battle.'],
    },
    {
      id: 'soul-3',
      kind: 'opponent',
      bubble: tim('happy', "Your opponent discards the Governors and gives up a Lost Soul. That's three!", undefined, governors),
      actions: [
        { type: 'discard', card: governors },
        { type: 'chooseSoul', soul: theirThirdSoul },
      ],
    },
    {
      id: 'why-dominant',
      kind: 'say',
      bubbles: [
        tim('happy', 'Three souls rescued, and one to go.', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'Now is the perfect time for Son of God! It rescues a Lost Soul without needing a battle at all.', atCard(sonOfGod)),
        // The site owner's note (2026-11-28).
        tim('happy', "It can't rescue a Lost Soul from your own Land of Bondage, only from your opponent's.", atZone('land-of-bondage', OPPONENT)),
        tim('happy', 'That would be your fourth Lost Soul, so playing it wins you the game!', atCard(sonOfGod)),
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
      id: 'take-soul',
      kind: 'do',
      bubble: tim('question', 'Son of God rescues a Lost Soul without a battle. Put their Lost Soul in your Land of Redemption.', atCard(theirFourthSoul)),
      allow: { moves: [{ card: theirFourthSoul, from: theirBondage, to: myRedemption }] },
      expect: [{ type: 'souls', seat: LEARNER, count: 4 }],
      notThatOne: [
        'Not quite. Take the Lost Soul from your opponent\'s Land of Bondage.',
        'The soul goes in your Land of Redemption, with the other three.',
        'Try again. Move their Lost Soul into your Land of Redemption.',
      ],
    },
    {
      id: 'discard-dominant',
      kind: 'do',
      bubble: tim('question', "Dominants are discarded immediately after they're played. Put Son of God in your discard pile.", atCard(sonOfGod)),
      allow: { moves: [{ card: sonOfGod, from: myTerritory, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: sonOfGod, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Son of God has been played, so put it in your discard pile.',
        'Take Son of God from your territory and put it in your discard pile.',
        'Try again. Move Son of God from your territory to your discard pile.',
      ],
    },
    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Four Lost Souls rescued. You won your first game of Redemption!'),
      learned: ['Rescuing and blocking', 'Strength and toughness', 'Enhancements and initiative', 'Special abilities', 'Dominants'],
      note: 'A full game goes to five Lost Souls, with decks of 50 cards or more.',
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
