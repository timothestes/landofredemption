// The fifth lesson: Lost Souls. A short game to four Lost Souls, as the first
// four are, the last taken by Son of God. Both decks in dealt order,
// eight-card opening hands, the steps, and everything BaboonyTim says.
// Design, signed off by the reviewer the site owner asked for:
// docs/superpowers/specs/2026-11-30-learn-lesson-5-design.md.
//
// His lines follow the earlier lessons' rules: one or two short sentences (a
// card's own words, read out, count as one), the outcome and never the
// gesture, both numbers in every comparison, the whole instruction again in
// every "not that one" line, and a card shown in the preview whenever a line
// names one. He reads a card's ability aloud before it is used.
//
// Revision 2 (Tim's review of 2026-11-30,
// docs/superpowers/specs/2026-11-30-learn-lessons-4-5-review.md): Samuel's
// search from his card menu, the chooser's souls ringed in the chooser, an
// optional Discard Phase step, the Son of God that negates, and White Exodus
// Heroes for the opponent.
//
// The game, turn by turn (the learner's souls / the opponent's):
//   1  learner   Their Land of Bondage is empty. Samuel attacks, and the
//                learner uses his ability from his card menu: their deck's
//                Lost Souls, and Lost Boy goes into their Land of Bondage.
//                Philistine Archer blocks for a stalemate; Honey from a Lion
//                breaks it.                                               1 / 0
//   2  opponent  Caleb (strength 8) gets through. Not by Might is
//                protected from Heroes with strength 7 or more, so the
//                learner gives up Prisoner.                               1 / 1
//   3  learner   Hungry is drawn, and draws one more. Their only soul is
//                Alone, protected from a lone Hero: Gideon's 300 band to
//                Gideon. Philistine Charioteers block with No Blacksmiths
//                in Israel. Strength wins, and the negate is saved: The
//                Sword of Gideon then answers Displeased Philistines.     2 / 1
//   4  opponent  Caleb attacks again. Butler blocks so that Sold into
//                Egypt can be played: the learner captures Gideon's 300 and
//                every Lost Soul is protected; Caleb rescues nobody.    2 / 1
//   5  learner   Their only soul is Hardened, which no Dominant can take.
//                Harvest Time makes three tokens in each Land of Bondage.
//                Pharaoh, Hard Hearted, protected from lone Heroes, blocks
//                Gideon, and Jawbone of a Donkey negates him. Gideon
//                rescues a token, Son of God another.                    4 / 1
//
// The rules, checked against the official rules (REG 11.1, page numbers as
// printed on the pages):
//   - A battle with no soul to rescue is a battle challenge, and becomes a
//     rescue attempt once a Hero has access to a Lost Soul (Battle Challenge,
//     p. 93; Rescue Attempt, p. 119).
//   - A character's ability happens when it is played in battle, every time
//     (Ability Activation Order, p. 16; Activate, p. 91; Play, p. 116).
//   - Taking a card from a deck is a search, and a searched deck is shuffled
//     (Search, p. 76). The script does not shuffle: the draws are written.
//   - A Lost Soul drawn goes to its owner's Land of Bondage and is replaced;
//     the abilities of souls drawn come after the three cards (Draw, p. 42;
//     Draw Phase, p. 103).
//   - A soul protected from cards cannot be rescued by them, in battle or
//     by an ability (Immune and Protect, p. 52-53). The defender chooses the
//     soul it gives up (Battle Resolution, p. 95). Alone: no other character
//     on the same side (p. 92).
//   - Capture moves a character to the capturer's Land of Bondage, where a
//     captured human is a Lost Soul (Capture, p. 32; Captured Character,
//     p. 98). An enhancement needs a character in battle that can use it
//     (Enhancement, p. 105).
//   - Create a Token (p. 38). Dominants (p. 103).
//
// Abilities are not carried out by the table. The learner or the script acts
// each one out with ordinary moves: Samuel's search is his card menu's own
// (search_opponent_deck), Hungry is the learner's draw, Sold into Egypt the
// learner's capture, and the
// script makes Harvest Time's tokens through the table's own "spawn a Lost
// Soul" (soulTokens). Tokens share one name; steps tell them apart by number
// (runner/repeatedNames.ts).

import {
  LINE_ICONS,
  type AllowedMenuItem,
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
import { SOUL_TOKEN_NAME } from '../../runner/repeatedNames';
import {
  AARON,
  AHOLIAB,
  BEZALEL,
  CALEB,
  DISPLEASED_PHILISTINES,
  EGYPTIAN_HARVESTERS,
  EGYPTIAN_SOOTHSAYERS,
  ELI,
  GIDEON,
  GIDEONS_300,
  GOLIATH,
  HANNAH,
  HARVEST_TIME,
  HONEY_FROM_A_LION,
  ISHBIBENOB,
  JAWBONE_OF_A_DONKEY,
  JEPHTHAH,
  JOSHUA,
  LAHMI,
  LOST_SOUL_ALONE,
  LOST_SOUL_HARDENED,
  LOST_SOUL_HUNGRY,
  LOST_SOUL_LOST_BOY,
  LOST_SOUL_NOT_BY_MIGHT,
  LOST_SOUL_PRISONER,
  MIRIAM,
  MOSES,
  NO_BLACKSMITHS,
  PHARAOH,
  PHARAOHS_BUTLER,
  PHILISTINE_ARCHER,
  PHILISTINE_CHARIOTEERS,
  PHILISTINE_GOVERNORS,
  SAMSON,
  SAMSONS_STRENGTH,
  SAMUEL,
  SERVANTS_OF_ACHISH,
  SOLD_INTO_EGYPT,
  SON_OF_GOD_NEGATE,
  STRENGTH,
  THE_SWORD_OF_GIDEON,
} from '../cards';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;

// ---------------------------------------------------------------------------
// The decks, top card first
// ---------------------------------------------------------------------------
// The deal is not shuffled. Lost Souls drawn on the way to a hand go to the
// Land of Bondage and are replaced. After the deal every line is one turn's
// draw of three cards (a soul among them is extra). There is no draw on the
// first turn.
//
// What each hand holds is what makes BaboonyTim's lines true, and the
// whole-script test checks each of these:
//   - Every turn: the opponent holds no Dominant; the learner holds none but
//     Son of God until turn 5, when it draws Harvest Time.
//   - Turn 1: Honey from a Lion is the learner's only good enhancement.
//     Philistine Archer is the opponent's only Evil Character, and it holds
//     no evil enhancement.
//   - Turn 2: Pharaoh's Butler is the learner's only Evil Character, and it
//     holds no evil enhancement (Sold into Egypt comes on turn 3).
//   - Turn 3: Philistine Charioteers are the opponent's only Evil Character,
//     and No Blacksmiths in Israel and Displeased Philistines its only
//     enhancements. Strength and The Sword of Gideon are the learner's, and
//     either wins at 10 / 10. Its Land of Bondage holds exactly Alone.
//   - Turn 4: Butler is the learner's only Evil Character and Sold into Egypt
//     its only evil enhancement. The opponent holds no enhancement. The
//     learner's Land of Bondage holds exactly Not by Might and Hungry.
//   - Turn 5: Pharaoh is the only evil card of the opponent's with an ability,
//     and it holds no enhancement. The learner's good enhancements are
//     Jawbone of a Donkey and Samson's Strength. Its Land of Bondage holds
//     exactly Hardened before Harvest Time.
//   - Hands are eight or fewer at the end of each turn, both seats.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand.
  LOST_SOUL_NOT_BY_MIGHT, LOST_SOUL_PRISONER,
  SAMUEL, HONEY_FROM_A_LION, GIDEON, GIDEONS_300, SON_OF_GOD_NEGATE, PHARAOHS_BUTLER, HANNAH, ELI,
  // Turn 3: Hungry comes up among the three and is replaced; The Sword of
  // Gideon is the card its ability draws.
  JEPHTHAH, SOLD_INTO_EGYPT, LOST_SOUL_HUNGRY, STRENGTH,
  THE_SWORD_OF_GIDEON,
  // Turn 5: Harvest Time, and the two enhancements to choose from.
  HARVEST_TIME, JAWBONE_OF_A_DONKEY, SAMSONS_STRENGTH,
  // Never drawn. They keep the deck from running out.
  SAMSON, EGYPTIAN_SOOTHSAYERS, EGYPTIAN_HARVESTERS,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal: no Lost Soul, so their Land of Bondage starts empty.
  CALEB, PHILISTINE_ARCHER, JOSHUA, AARON, MIRIAM, BEZALEL, MOSES, AHOLIAB,
  // Turn 2: Alone, and the three cards they fight for it with on turn 3.
  LOST_SOUL_ALONE, PHILISTINE_CHARIOTEERS, NO_BLACKSMITHS, DISPLEASED_PHILISTINES,
  // Turn 4: Hardened, and Pharaoh, who blocks on turn 5.
  LOST_SOUL_HARDENED, SERVANTS_OF_ACHISH, PHILISTINE_GOVERNORS, PHARAOH,
  // Never drawn. Lost Boy lies among them until Samuel's search takes it.
  LAHMI, LOST_SOUL_LOST_BOY, GOLIATH, ISHBIBENOB,
];

// ---------------------------------------------------------------------------
// Shorthand for the steps
// ---------------------------------------------------------------------------

const mine = (c: LessonCard): CardRef => ({ seat: LEARNER, name: c.name });
const theirs = (c: LessonCard): CardRef => ({ seat: OPPONENT, name: c.name });
/** The nth Lost Soul token made in a seat's Land of Bondage, counting from 1. */
const token = (seat: Seat, n: number): CardRef => ({ seat, name: n === 1 ? SOUL_TOKEN_NAME : `${SOUL_TOKEN_NAME} #${n}` });

const atCard = (card: CardRef): LessonTarget => ({ kind: 'card', card });
const atCards = (...cards: CardRef[]): LessonTarget => ({ kind: 'cards', cards });
const atZone = (zone: LessonZone, seat: Seat): LessonTarget => ({ kind: 'zone', zone, seat });
const atControl = (control: LessonControl): LessonTarget => ({ kind: 'control', control });
const atTotals: LessonTarget = { kind: 'battleTotals' };
const atBanner: LessonTarget = { kind: 'battleBanner' };
/** A card where a window over the table shows it: the soul chooser, a search of a deck. */
const atWindow = (card: CardRef): LessonTarget => ({ kind: 'windowCard', card });

const tim = (mood: Mood, text: string, pointAt?: LessonTarget, preview?: CardRef): Bubble => ({ text, mood, pointAt, preview });

// The icons printed on the cards, drawn in the line where each is named.
const GOOD_ENH = LINE_ICONS.goodEnhancement.char;
const EVIL_ENH = LINE_ICONS.evilEnhancement.char;
const LAMB = LINE_ICONS.goodDominant.char;

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myDiscard = { zone: 'discard', seat: LEARNER } as const;
const myRedemption = { zone: 'land-of-redemption', seat: LEARNER } as const;
const myBondage = { zone: 'land-of-bondage', seat: LEARNER } as const;
const theirBondage = { zone: 'land-of-bondage', seat: OPPONENT } as const;
const theirBattleSide = { zone: 'battle', seat: OPPONENT } as const;

const samuel = mine(SAMUEL);
const honey = mine(HONEY_FROM_A_LION);
const gideon = mine(GIDEON);
const gideons300 = mine(GIDEONS_300);
const sonOfGod = mine(SON_OF_GOD_NEGATE);
const butler = mine(PHARAOHS_BUTLER);
const soldIntoEgypt = mine(SOLD_INTO_EGYPT);
const harvestTime = mine(HARVEST_TIME);
const notByMight = mine(LOST_SOUL_NOT_BY_MIGHT);
const prisoner = mine(LOST_SOUL_PRISONER);
const hungry = mine(LOST_SOUL_HUNGRY);
// What the learner draws: three cards each turn, and the one Hungry draws.
const turn3Draw = [mine(JEPHTHAH), soldIntoEgypt, mine(STRENGTH)];
const hungryDraw = mine(THE_SWORD_OF_GIDEON);
const turn5Draw = [harvestTime, mine(JAWBONE_OF_A_DONKEY), mine(SAMSONS_STRENGTH)];
const strength = mine(STRENGTH);
const swordOfGideon = mine(THE_SWORD_OF_GIDEON);
const jawbone = mine(JAWBONE_OF_A_DONKEY);
const samsonsStrength = mine(SAMSONS_STRENGTH);
const hannah = mine(HANNAH);

const caleb = theirs(CALEB);
const archer = theirs(PHILISTINE_ARCHER);
const joshua = theirs(JOSHUA);
const charioteers = theirs(PHILISTINE_CHARIOTEERS);
const noBlacksmiths = theirs(NO_BLACKSMITHS);
const displeased = theirs(DISPLEASED_PHILISTINES);
const pharaoh = theirs(PHARAOH);
const servants = theirs(SERVANTS_OF_ACHISH);
const governors = theirs(PHILISTINE_GOVERNORS);
const lostBoy = theirs(LOST_SOUL_LOST_BOY);
const alone = theirs(LOST_SOUL_ALONE);
const hardened = theirs(LOST_SOUL_HARDENED);
const jephthah = mine(JEPHTHAH);
const eli = mine(ELI);
// Samuel's ability from his card menu: it takes Lost Boy from their deck to
// their Land of Bondage (lib/cards/cardAbilities.ts: search_opponent_deck).
const samuelsSearch: AllowedMenuItem = { card: samuel, from: myBattleSide, item: 'ability', search: { card: lostBoy, to: theirBondage } };

const END_TURN_NOT = ["There's nothing else to do this turn. Choose End Turn.", "End Turn starts your opponent's turn. Choose it now."];
const winNot = (why: string) => ['Not that one. Choose Win Battle, next to the battle zone.', `${why}, so you won the battle! Choose Win Battle.`];
const THEY_END_TURN = "They don't have anything else to do, so they end their turn.";

// The banner over the battle where the table's own would be wrong: it knows
// nothing of Special Initiative, of a protection, or of an ability being
// carried out.
const ONE_CHANCE = 'Special Initiative: You';
const PROTECTED_BANNER = 'Protected from lone heroes';
const JAWBONE_CHOOSES = 'Jawbone: you choose';

const SECOND_HERO = 'Another Hero needs a band ability to join. Pick one of your two good enhancements.';
const KEEP_SON = { card: sonOfGod, line: 'Save Son of God for your winning soul. Pick one of your two good enhancements.' };
const each = (line: string, ...cards: CardRef[]) => cards.map((card) => ({ card, line }));

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const lostSoulsLesson: Lesson = {
  id: 'lost-souls',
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
        tim('happy', "Welcome back! It's me, BaboonyTim."),
        tim('happy', "Last lesson taught about Dominants. Today we'll learn about Lost Souls, both the ones you rescue and the ones you defend!"),
        tim('happy', 'Just like before, the first person to rescue 4 Lost Souls wins.'),
      ],
    },

    // --- Turn 1, learner: nothing to rescue, so bring a soul out -------------
    {
      id: 'empty',
      kind: 'say',
      bubbles: [
        tim('sad', 'Their Land of Bondage is empty. If you attacked now, there would be nobody to rescue.', atZone('land-of-bondage', OPPONENT)),
        tim('happy', 'But Samuel can fix that! His special ability says: Play a lost soul from opponent’s deck.', atCard(samuel)),
      ],
    },
    {
      id: 'attack-1',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', "Let's attack! Put Samuel into battle, straight from your hand.", atCard(samuel)),
      allow: { moves: [{ card: samuel, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samuel, side: LEARNER }],
      notThatOne: [
        'Not quite. Samuel attacks, so put him into battle.',
        'Take Samuel from your hand and put him in the battle zone.',
        'Try again. Move Samuel from your hand into battle.',
      ],
    },
    {
      // Samuel's ability from his card menu (Tim, 2026-11-30: "introduce
      // searching decks with right click abilities to get a lost soul out").
      // It opens their deck, narrowed to its Lost Souls. With the dev
      // fast-forward the soul is simply placed, which passes this step too.
      id: 'samuel-ability',
      kind: 'do',
      bubble: {
        ...tim('question', "His ability happens as he enters battle. Open his card menu and choose Play a Lost Soul from opponent's deck.", atCard(samuel)),
        hint: 'card-menu',
      },
      allow: { menu: [samuelsSearch] },
      expect: [{
        type: 'anyOf',
        of: [
          { type: 'request', zone: 'deck', from: LEARNER, state: 'approved' },
          { type: 'cardInZone', card: lostBoy, zone: 'land-of-bondage', seat: OPPONENT },
        ],
      }],
      notThatOne: [
        "Not quite. Open Samuel's card menu and choose Play a Lost Soul from opponent's deck.",
        "His ability is in his card menu. Choose Play a Lost Soul from opponent's deck.",
        "Try again. Samuel's card menu, then Play a Lost Soul from opponent's deck.",
      ],
    },
    {
      // The window shows three souls: Lost Boy, Alone and Hardened. Each other
      // one has its true answer. The window stays open until Lost Boy is
      // placed; then the table closes it, shuffling their deck.
      id: 'find-soul',
      kind: 'do',
      bubble: tim('question', 'Alone is protected from a lone Hero, and Samuel is alone. Pick Lost Boy, then choose Play to their Land of Bondage.', atWindow(lostBoy)),
      allow: { menu: [samuelsSearch] },
      expect: [
        { type: 'cardInZone', card: lostBoy, zone: 'land-of-bondage', seat: OPPONENT },
        { type: 'request', zone: 'deck', from: LEARNER, state: 'none' },
      ],
      notThatOne: [
        'Not quite. Pick Lost Boy in their deck, then choose Play to their Land of Bondage.',
        'Lost Boy goes in their Land of Bondage. Pick him, then choose Play to their Land of Bondage.',
        'Try again. Move Lost Boy from their deck to their Land of Bondage.',
      ],
      notThisCard: [
        { card: alone, line: 'Alone is protected from a lone Hero, and Samuel attacks alone. Pick Lost Boy, then choose Play to their Land of Bondage.' },
        // As a pick now it is as good as Lost Boy; the script needs it for turn 5.
        { card: hardened, line: 'Hardened would do too, but this lesson saves it for later. Pick Lost Boy, then choose Play to their Land of Bondage.' },
      ],
    },
    {
      // A say step: here the runner puts their shuffled deck back in written
      // order, without a word (on a do step a repair would count as a miss).
      id: 'search-rule',
      kind: 'say',
      bubbles: [
        tim('happy', "Looking through a deck is called searching, and a deck is shuffled after it's searched. So their deck was just shuffled.", atZone('deck', OPPONENT)),
        tim('happy', "Now there's a Lost Soul for Samuel to rescue!", atCard(lostBoy), samuel),
      ],
    },
    {
      id: 'opp-blocks-1',
      kind: 'opponent',
      bubble: tim('surprised', "They block with Philistine Archer, from their hand. He's 3 / 5.", undefined, archer),
      actions: [{ type: 'block', character: archer }],
    },
    {
      id: 'numbers-1',
      kind: 'say',
      bubbles: [
        tim('sad', "Samuel's strength 4 can't beat the Archer's toughness 5, and its strength 3 can't beat his toughness 4.", atTotals, archer),
        // Tim, 2026-11-30.
        tim('happy', "In a stalemate, nobody is rescued. It's your initiative because they played the last card.", atBanner),
        // Lesson 1 says a brigade is the colour of the top-left box (#773):
        // said once more here, at this lesson's first brigade match.
        tim('happy', "Look at the box in each card's top-left corner. Honey from a Lion and Samuel are both gold.", atCard(samuel), honey),
      ],
    },
    {
      id: 'play-honey',
      kind: 'do',
      bubble: tim('question', `Honey from a Lion is a good enhancement ${GOOD_ENH} that matches the brigade of Samuel. Put it into battle with him.`, atCard(honey)),
      allow: { moves: [{ card: honey, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: honey, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Honey from a Lion, into battle with Samuel.',
        'Take Honey from a Lion from your hand and put it into battle, next to Samuel.',
        'Try again. Move Honey from a Lion from your hand into battle.',
      ],
    },
    {
      id: 'numbers-honey',
      kind: 'say',
      bubbles: [
        tim('happy', "Samuel and Honey from a Lion add up to 6 / 6. That beats the Archer's toughness 5, and its strength 3 can't beat 6.", atTotals, samuel),
      ],
    },
    {
      id: 'win-1',
      kind: 'do',
      bubble: tim('question', "The Archer is losing, and they don't have anything to play. They lose the battle, so choose Win Battle!", atControl('win-battle'), archer),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Samuel beats the Archer'),
    },
    {
      id: 'soul-1',
      kind: 'opponent',
      bubble: tim('happy', 'The Archer is defeated, and they give up the Lost Soul. One rescued, three to go!', atZone('land-of-redemption', LEARNER), archer),
      actions: [
        { type: 'discard', card: archer },
        { type: 'chooseSoul', soul: lostBoy },
      ],
    },
    {
      id: 'end-turn-1',
      kind: 'do',
      bubble: tim('question', "That's everything for this turn. Choose End Turn.", atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 2, opponent: a protected soul cannot be given up ---------------
    {
      id: 'opp-prepares-2',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'Your opponent draws three cards, and a Lost Soul goes to their Land of Bondage. Joshua goes in their territory.', atZone('land-of-bondage', OPPONENT), joshua),
      actions: [{ type: 'playToTerritory', card: joshua }],
      waitForNext: 'after',
    },
    {
      id: 'opp-attacks-2',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', "Caleb attacks from their hand. He's 8 / 8.", undefined, caleb),
      actions: [{ type: 'attack', hero: caleb }],
    },
    {
      id: 'no-block-2',
      kind: 'say',
      bubbles: [
        tim('sad', "The only Evil Character in your hand is Pharaoh's Butler. His toughness 2 can't hold up against Caleb's strength 8.", atCard(butler)),
        tim('happy', "Blocking wouldn't help, so let's let Caleb through this time.", undefined, caleb),
      ],
    },
    {
      id: 'concede-2',
      kind: 'do',
      bubble: tim('question', 'Caleb won this one. Choose Battle Lost.', atControl('battle-lost'), caleb),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Caleb won this battle. Choose Battle Lost.'],
    },
    {
      id: 'read-not-by-might',
      kind: 'say',
      bubbles: [
        // Pointed at in the chooser, which stands over the table here.
        tim('happy', 'You lost, so you choose which Lost Soul to give up. But notice how one of yours has a special ability!', atControl('soul-chooser')),
        tim('happy', "Not by Might's special ability says: Protect this Lost Soul from rescue by Heroes with strength 7 or more.", atWindow(notByMight)),
        tim('happy', "Caleb's strength is 8, so he can't take Not by Might. But he can take Prisoner.", atWindow(prisoner), notByMight),
      ],
    },
    {
      // Tim, 2026-11-30: "we need to highlight prisoner".
      id: 'give-soul',
      kind: 'do',
      bubble: tim('question', "Let's give up Prisoner. Pick that one!", atWindow(prisoner)),
      allow: { controls: ['soul-chooser'], souls: [prisoner] },
      expect: [{ type: 'cardInZone', card: prisoner, zone: 'land-of-redemption', seat: OPPONENT }],
      notThatOne: ['Pick Prisoner, the Lost Soul Caleb can take.', 'Not by Might stays with you. Pick Prisoner.'],
      notThisCard: [{ card: notByMight, line: "Caleb's strength 8 is 7 or more, so he can't take Not by Might. Give up Prisoner." }],
    },
    {
      id: 'opp-has-soul',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('sad', 'Your opponent has rescued one Lost Soul now, and Caleb goes back to their territory.', atZone('land-of-redemption', OPPONENT), caleb),
      actions: [],
    },
    {
      id: 'opp-ends-2',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 3, learner: Hungry, and a band for Alone -----------------------
    {
      id: 'turn-3',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(...turn3Draw)), dim: false },
        tim('happy', 'You drew a Lost Soul too. It went to your Land of Bondage and was replaced with another card.', atCard(hungry)),
        tim('happy', 'Its special ability happens now, after the draw. It says: If put in play, you may draw 1.', atCard(hungry)),
      ],
    },
    {
      // The ring is on the Draw button. On a phone that button is folded away,
      // so the ring falls back to the deck (see LessonLayer); both draw a card.
      id: 'hungry-draw',
      kind: 'do',
      bubble: tim('question', 'Hungry lets you draw one more card. Choose Draw.', atControl('draw'), hungry),
      allow: { controls: ['draw'] },
      draws: 1,
      expect: [{ type: 'cardInZone', card: hungryDraw, zone: 'hand', seat: LEARNER }],
      notThatOne: [
        'Not that one. Choose Draw to draw a card: the ring shows you where.',
        'Hungry says you may draw 1. Choose Draw.',
      ],
    },
    {
      id: 'read-alone',
      kind: 'say',
      bubbles: [
        tim('happy', 'Their only Lost Soul is Alone. Its special ability says: Protect this Lost Soul from rescue by a lone Hero.', atCard(alone)),
        tim('happy', "A lone Hero is a Hero who's in battle by himself. Two Heroes together can rescue it!", atCard(alone)),
        // This lesson's Son of God is the printing that negates: its words are
        // read here, where it is first named (Tim, 2026-11-30).
        tim('happy', 'Your Son of God says: Negate and rescue a Lost Soul. It could take Alone too, but I\'d keep it for your winning soul or a more strategic time.', undefined, sonOfGod),
      ],
    },
    {
      id: 'read-band',
      kind: 'say',
      bubbles: [
        tim('happy', "Gideon's 300 says: May band to Gideon. Once they're in battle, Gideon can join them from your hand.", atCard(gideons300)),
      ],
    },
    {
      id: 'attack-3',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', "Let's attack with Gideon's 300! Put them into battle, straight from your hand.", atCard(gideons300)),
      allow: { moves: [{ card: gideons300, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: gideons300, side: LEARNER }],
      notThatOne: [
        "Not quite. Gideon's 300 attack first, so put them into battle.",
        "Take Gideon's 300 from your hand and put them in the battle zone.",
        "Try again. Move Gideon's 300 from your hand into battle.",
      ],
    },
    {
      id: 'band-3',
      kind: 'do',
      bubble: tim('question', 'Now their special ability happens. Bring Gideon in from your hand to join them!', atCard(gideon)),
      allow: { moves: [{ card: gideon, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: gideon, side: LEARNER }],
      notThatOne: [
        "Not quite. Gideon's 300 band to Gideon, so put Gideon into battle beside them.",
        'Take Gideon from your hand and put him in the battle zone.',
        'Try again. Move Gideon from your hand into battle.',
      ],
    },
    {
      id: 'band-total-3',
      kind: 'say',
      bubbles: [
        tim('happy', "Gideon's 6 / 6 and the 300's 3 / 3 add up to 9 / 9. Neither Hero is alone.", atTotals, gideon),
      ],
    },
    // The opponent fights for this one (Tim, 2026-12-28: "have people more
    // comfortable with negates and using more negates overall"). Strength or
    // The Sword of Gideon would each win here, 13 / 13 or 11 / 11 against
    // 10 / 10. Saved, the Sword answers Displeased Philistines.
    {
      id: 'opp-blocks-3',
      kind: 'opponent',
      bubble: tim('surprised', "They block with Philistine Charioteers, from their hand. They're 6 / 8.", undefined, charioteers),
      actions: [{ type: 'block', character: charioteers }],
    },
    {
      id: 'numbers-3',
      kind: 'say',
      bubbles: [
        tim('happy', "Your strength 9 beats their toughness 8, and their strength 6 can't beat your toughness 9.", atTotals),
        tim('happy', "They're losing, so it's their initiative.", atBanner),
      ],
    },
    {
      id: 'opp-boosts-3',
      kind: 'opponent',
      bubble: tim('surprised', `They play No Blacksmiths in Israel, an evil enhancement ${EVIL_ENH}. It adds 4 / 2.`, undefined, noBlacksmiths),
      actions: [{ type: 'playEnhancement', card: noBlacksmiths, on: charioteers }],
    },
    {
      id: 'numbers-boost-3',
      kind: 'say',
      bubbles: [
        tim('sad', "Now their strength 10 beats your toughness 9, and your strength 9 can't beat their toughness 10.", atTotals),
        tim('happy', "You're losing, so it's your initiative.", atBanner),
        tim('happy', 'The Sword of Gideon adds 2 / 2, and it says: Negate an Evil Enhancement.', undefined, swordOfGideon),
        tim('happy', 'Strength adds 4 / 4. Either one would win this battle right now!', undefined, strength),
      ],
    },
    {
      id: 'play-strength-3',
      kind: 'do',
      bubble: tim('question', 'But they still have cards in their hand. Which one will you play now, and which one will you save?', atCards(strength, swordOfGideon), swordOfGideon),
      allow: { moves: [{ card: strength, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: strength, side: LEARNER }],
      notThatOne: [
        'Not quite. Pick one of your two good enhancements, and put it into battle.',
        'One of them can stop an evil enhancement later. Save that one, and play the other.',
        'Try again. Move Strength from your hand into battle.',
      ],
      notThisCard: [
        { card: swordOfGideon, line: 'No Blacksmiths in Israel has no ability to negate. Save your negate for a card that does, and play the other one.', preview: noBlacksmiths },
        ...each(SECOND_HERO, jephthah, eli, hannah),
        KEEP_SON,
      ],
    },
    {
      id: 'numbers-strength-3',
      kind: 'say',
      bubbles: [
        tim('happy', "Your strength 13 beats their toughness 10, and their strength 10 can't beat your toughness 13.", atTotals),
        tim('happy', "They're losing again, so it's their initiative.", atBanner),
      ],
    },
    {
      // Its own banner: by the numbers the opponent is still losing, and by
      // the rules the learner has one chance to answer (Special Initiative,
      // REG 11.1 p. 122), as on lesson 3's turn 5.
      id: 'opp-bounces-3',
      kind: 'opponent',
      banner: ONE_CHANCE,
      bubble: tim('surprised', 'They play Displeased Philistines, which says: Interrupt the battle. Bounce 2 heroes.', undefined, displeased),
      actions: [{ type: 'playEnhancement', card: displeased, on: charioteers }],
    },
    {
      id: 'one-chance-3',
      kind: 'say',
      banner: ONE_CHANCE,
      bubbles: [
        tim('sad', "That would send both your Heroes back to your hand. You'd have nobody in battle, so you get Special Initiative.", atBanner),
        tim('happy', "In lesson 3, you didn't have an answer to this card. This time, you saved one!", atCard(displeased)),
      ],
    },
    {
      id: 'play-sword-3',
      kind: 'do',
      banner: ONE_CHANCE,
      bubble: tim('question', 'Negate Displeased Philistines! Put The Sword of Gideon into battle with your Heroes.', atCard(swordOfGideon)),
      allow: { moves: [{ card: swordOfGideon, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: swordOfGideon, side: LEARNER }],
      notThatOne: [
        'Not quite. Play The Sword of Gideon, into battle with your Heroes.',
        'Take The Sword of Gideon from your hand and put it into battle.',
        'Try again. Move The Sword of Gideon from your hand into battle.',
      ],
    },
    {
      // A weapon, on Gideon, who is a warrior: attached now, it goes home with
      // him when the battle ends (REG 11.1 p. 95), as the Dagger does in lesson 2.
      id: 'bounce-negated-3',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Displeased Philistines is negated, so nobody is bounced. Both your Heroes stay in battle!', atCard(displeased)),
      actions: [
        { type: 'setNote', card: displeased, text: 'Negated' },
        { type: 'equip', weapon: swordOfGideon, on: gideon },
      ],
    },
    {
      id: 'why-save-3',
      kind: 'say',
      bubbles: [
        tim('happy', "Your strength 15 beats their toughness 15, and their strength 11 can't beat your toughness 15.", atTotals),
        tim('happy', "If you'd played The Sword of Gideon first, you couldn't have stopped that. When you can win without a negate, save it!", atCard(swordOfGideon)),
      ],
    },
    {
      id: 'win-3',
      kind: 'do',
      bubble: tim('question', "It's their initiative, but they don't have anything else to play. They lose the battle, so choose Win Battle!", atControl('win-battle'), gideon),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Your band beats the Charioteers'),
    },
    {
      id: 'soul-3',
      kind: 'opponent',
      bubble: tim('happy', 'You had two Heroes in battle, so Alone could be rescued. Two rescued, two to go!', atZone('land-of-redemption', LEARNER), alone),
      actions: [
        { type: 'discard', card: charioteers },
        { type: 'chooseSoul', soul: alone },
      ],
    },
    {
      id: 'keep-sword-3',
      kind: 'say',
      bubbles: [
        tim('happy', "Gideon is a warrior, so he keeps The Sword of Gideon. It goes with him when he next enters battle.", atCards(gideon, swordOfGideon), swordOfGideon),
      ],
    },
    {
      // Tim, 2026-11-30: "remind them that we can play heroes and evil
      // characters in discard? Let this step be optional and tell them why
      // they might want to do it" (Hand, REG 11.1 p. 108; Discard Phase, p. 102).
      id: 'discard-phase-3',
      kind: 'say',
      phase: 'discard',
      bubbles: [
        tim('happy', 'This is your Discard Phase. You can put Heroes and Evil Characters from your hand into your territory.', atZone('territory', LEARNER)),
        tim('happy', 'You can end your turn with at most eight cards in hand. Putting characters in your territory brings that number down.', atZone('hand', LEARNER)),
      ],
    },
    {
      // Only Jephthah (7 / 4) and Eli (8 / 8): turn 4 says "Block with
      // Pharaoh's Butler, from your hand" and "your smallest Hero in play:
      // Gideon's 300, 3 / 3" (Hannah is 2 / 2). A Hero put down stays where
      // the learner leaves it, as in every lesson.
      id: 'characters-down-3',
      kind: 'do',
      optional: true,
      bubble: tim('question', "You have six cards, so you don't have to. Put Jephthah or Eli in your territory, or choose Next to keep them.", atCards(jephthah, eli), eli),
      allow: {
        moves: [
          { card: jephthah, from: myHand, to: myTerritory },
          { card: eli, from: myHand, to: myTerritory },
        ],
      },
      expect: [{
        type: 'anyOf',
        of: [
          { type: 'cardInZone', card: jephthah, zone: 'territory', seat: LEARNER },
          { type: 'cardInZone', card: eli, zone: 'territory', seat: LEARNER },
        ],
      }],
      notThatOne: [
        'Not quite. Put Jephthah or Eli in your territory, or choose Next to keep them in your hand.',
        'Try again. Move Jephthah or Eli from your hand into your territory, or choose Next.',
      ],
      notThisCard: [
        { card: butler, line: "Keep Pharaoh's Butler in your hand, where they can't see him coming. Choose Jephthah or Eli, or Next." },
        // No reason in the game: the script's guardrail, and the line says only "this time".
        { card: mine(HANNAH), line: 'Keep Hannah in your hand this time. Choose Jephthah or Eli, or Next.' },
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

    // --- Turn 4, opponent: capture, to save your souls -----------------------
    {
      id: 'opp-prepares-4',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'Your opponent draws, and another Lost Soul goes to their Land of Bondage. They put two cards in their territory.', atZone('land-of-bondage', OPPONENT), servants),
      actions: [
        { type: 'playToTerritory', card: servants },
        { type: 'playToTerritory', card: governors },
      ],
      waitForNext: 'after',
    },
    {
      id: 'opp-attacks-4',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', "Caleb attacks again, from their territory. He's 8 / 8.", undefined, caleb),
      actions: [{ type: 'attack', hero: caleb }],
    },
    {
      id: 'your-souls-4',
      kind: 'say',
      bubbles: [
        tim('sad', "He can't take Not by Might. But he can take Hungry, your other Lost Soul.", atCard(hungry), notByMight),
      ],
    },
    {
      id: 'read-sold',
      kind: 'say',
      bubbles: [
        tim('happy', `Sold into Egypt is an evil enhancement ${EVIL_ENH}. To play it you need a pale green character in battle.`, undefined, soldIntoEgypt),
        tim('happy', 'Its special ability says: Capture your hero to protect Lost Souls from rescue until end of turn.', undefined, soldIntoEgypt),
        // The top-left box, as said on turn 1.
        tim('happy', "Pharaoh's Butler's box is pale green too.", atCard(butler)),
      ],
    },
    {
      // Tim's words, 2026-11-30, for the turn the Butler blocks.
      id: 'not-beat-4',
      kind: 'say',
      bubbles: [
        tim('happy', "Sometimes, we don't have to beat the opposing Heroes in battle when we can protect Lost Souls from rescue.", atZone('land-of-bondage', LEARNER)),
      ],
    },
    {
      id: 'block-4',
      kind: 'do',
      bubble: tim('question', "Let's block with Pharaoh's Butler, from your hand. He can't win, but he lets you play Sold into Egypt!", atCard(butler)),
      allow: { moves: [{ card: butler, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: butler, side: LEARNER }],
      notThatOne: [
        "Not quite. The blocker is Pharaoh's Butler, so put that card into battle.",
        "Take Pharaoh's Butler from your hand and put him in the battle zone.",
        "Try again. Move Pharaoh's Butler from your hand into battle.",
      ],
    },
    {
      id: 'play-sold',
      kind: 'do',
      bubble: tim('question', "Now let's play Sold into Egypt! Put it into battle with Butler.", atCard(soldIntoEgypt)),
      allow: { moves: [{ card: soldIntoEgypt, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: soldIntoEgypt, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Sold into Egypt, into battle with Butler.',
        'Take Sold into Egypt from your hand and put it into battle, next to Butler.',
        'Try again. Move Sold into Egypt from your hand into battle.',
      ],
    },
    {
      id: 'read-capture',
      kind: 'say',
      bubbles: [
        tim('happy', "Capture is usually done to you by an opponent's card. This time, you're capturing your own Hero to protect your Lost Souls.", undefined, soldIntoEgypt),
        tim('happy', "Choose your smallest Hero in play: Gideon's 300, 3 / 3.", atCard(gideons300)),
      ],
    },
    {
      id: 'capture',
      kind: 'do',
      bubble: tim('question', "Capture Gideon's 300: put them in your Land of Bondage.", atCard(gideons300)),
      allow: { moves: [{ card: gideons300, from: myTerritory, to: myBondage }] },
      expect: [{ type: 'cardInZone', card: gideons300, zone: 'land-of-bondage', seat: LEARNER }],
      notThatOne: [
        "Not quite. Take Gideon's 300 from your territory and put them in your Land of Bondage.",
        "A captured Hero goes to the Land of Bondage. Put Gideon's 300 in yours.",
        "Try again. Move Gideon's 300 from your territory to your Land of Bondage.",
      ],
    },
    {
      id: 'captured',
      kind: 'say',
      bubbles: [
        tim('happy', "A captured person in your Land of Bondage counts as a Lost Soul. They could rescue Gideon's 300 on a later turn.", atCard(gideons300)),
        tim('happy', 'But until the end of this turn, all your Lost Souls are protected from rescue.', atZone('land-of-bondage', LEARNER), soldIntoEgypt),
      ],
    },
    {
      id: 'discard-butler',
      kind: 'do',
      bubble: tim('question', "Caleb's strength 8 beats Butler's toughness 2. Put Butler in your discard pile.", atCard(butler)),
      allow: { moves: [{ card: butler, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: butler, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Not quite. Take Butler out of the battle and put him in your discard pile.',
        "A defeated character goes to its owner's discard pile. Put Butler in yours.",
        'Try again. Move Butler from the battle to your discard pile.',
      ],
    },
    {
      // The attacker wins, but no soul can be rescued: the script closes the
      // battle with no soul (end_battle), and Caleb goes back to his spot.
      id: 'no-rescue-4',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', "Caleb wins the battle, but your Lost Souls are protected until the end of the turn. He can't rescue anybody!", atZone('land-of-bondage', LEARNER), caleb),
      actions: [{ type: 'concedeBattle', as: 'attacker' }],
    },
    {
      id: 'opp-ends-4',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 5, learner: Harvest Time, and Son of God past Hardened ----------
    {
      id: 'turn-5',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(...turn5Draw)), dim: false },
        tim('happy', 'You need two more Lost Souls to win. The only one they have is Hardened.', atCard(hardened)),
        tim('sad', 'Its special ability says: Protect this Lost Soul from rescue by Dominants. Cannot be negated.', atCard(hardened)),
      ],
    },
    {
      id: 'plan-5',
      kind: 'say',
      bubbles: [
        // A multi-effect ability goes in order (REG 11.1 p. 12): the negate
        // would come first, but "Cannot be negated" stops it.
        tim('sad', "Son of God would normally negate Hardened's protection first, but Hardened can't be negated.", atCard(hardened), sonOfGod),
        tim('happy', "You could rescue it in a battle, but then Son of God wouldn't have any Lost Souls left to rescue.", undefined, sonOfGod),
      ],
    },
    {
      id: 'read-harvest',
      kind: 'say',
      bubbles: [
        tim('happy', `Harvest Time is a good Dominant ${LAMB}. It says: Create three Lost Soul tokens in each player’s Land of Bondage.`, undefined, harvestTime),
        tim('happy', 'That gives your opponent three more Lost Souls to rescue too. But you can win this turn!', atCard(harvestTime)),
      ],
    },
    {
      id: 'play-harvest',
      kind: 'do',
      phase: 'preparation',
      bubble: tim('question', "Let's play Harvest Time! Put it in your territory.", atCard(harvestTime)),
      allow: { moves: [{ card: harvestTime, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: harvestTime, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Harvest Time by putting it in your territory.',
        'Take Harvest Time from your hand and put it in your territory.',
        'Try again. Move Harvest Time from your hand into your territory.',
      ],
    },
    {
      id: 'harvest-tokens',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Now each player has three tokens in their Land of Bondage. A token counts as a Lost Soul, just like any other.', atZone('land-of-bondage', OPPONENT), token(OPPONENT, 1)),
      actions: [
        // Theirs first: the line, which shows one of them, comes up as the first action lands.
        { type: 'soulTokens', seat: OPPONENT, count: 3 },
        { type: 'soulTokens', seat: LEARNER, count: 3 },
        { type: 'moveCard', card: harvestTime, to: myDiscard },
      ],
    },
    {
      id: 'attack-5',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', "Now let's attack! Put Gideon into battle from your territory, and The Sword of Gideon goes with him.", atCard(gideon)),
      allow: { moves: [{ card: gideon, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: gideon, side: LEARNER }],
      notThatOne: [
        'Not quite. Gideon makes the rescue attempt, so put him into battle.',
        'Gideon is in your territory. Take him from there and put him into battle.',
        'Try again. Move Gideon from your territory into battle.',
      ],
    },
    // A protected character, negated (Tim, 2026-12-28). Gideon carries The
    // Sword of Gideon, 8 / 8, but his strength and his enhancements' count as
    // zero against a card protected from him (Immune and Protect, REG 11.1
    // p. 52): a stalemate, and the block was the last card played. A protected
    // card's ability can be negated (p. 52).
    {
      id: 'opp-blocks-5',
      kind: 'opponent',
      banner: PROTECTED_BANNER,
      bubble: tim('surprised', "They block with Pharaoh, Hard Hearted, from their hand. He's 6 / 6.", undefined, pharaoh),
      actions: [{ type: 'block', character: pharaoh }],
    },
    {
      id: 'read-pharaoh',
      kind: 'say',
      banner: PROTECTED_BANNER,
      bubbles: [
        tim('sad', "His special ability says: Protected from lone heroes. Gideon's alone, so all his strength counts as zero against Pharaoh.", atCard(pharaoh)),
        tim('happy', "Pharaoh's strength 6 can't beat your toughness 8 either. It's a stalemate, and they played last, so it's your initiative.", atBanner),
      ],
    },
    {
      id: 'play-jawbone',
      kind: 'do',
      banner: PROTECTED_BANNER,
      bubble: tim('question', "You have Samson's Strength and Jawbone of a Donkey. Which one can get Gideon past that protection?", atCards(samsonsStrength, jawbone), jawbone),
      allow: { moves: [{ card: jawbone, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: jawbone, side: LEARNER }],
      notThatOne: [
        'Not quite. Pick one of your two good enhancements, and put it into battle with Gideon.',
        'His protection is an ability, and an ability can be negated. Play the card that negates.',
        'Try again. Move Jawbone of a Donkey from your hand into battle.',
      ],
      notThisCard: [
        { card: samsonsStrength, line: "Samson's Strength adds 3, but that counts as zero too while Pharaoh is protected. Try your other card.", preview: samsonsStrength },
        ...each(SECOND_HERO, samuel, jephthah, eli, hannah),
        KEEP_SON,
      ],
    },
    {
      id: 'negate-pharaoh',
      kind: 'do',
      banner: JAWBONE_CHOOSES,
      bubble: {
        ...tim('question', 'Jawbone of a Donkey says: Negate an evil card. Open the card menu of the one you want to negate, and choose Negated.', atZone('territory', OPPONENT), jawbone),
        hint: 'card-menu',
      },
      allow: { menu: [{ card: pharaoh, from: theirBattleSide, item: 'negated' }] },
      expect: [{ type: 'note', card: pharaoh, text: 'Negated' }],
      notThatOne: [
        "Not quite. Pick the evil card that's stopping Gideon, open its card menu and choose Negated.",
        "Pharaoh's protection is stopping Gideon. Open his card menu and choose Negated.",
      ],
      notThisCard: [
        { card: servants, line: 'Servants of Achish have no ability to negate. Which card is stopping Gideon?', preview: servants },
        { card: governors, line: 'Philistine Governors have no ability to negate. Which card is stopping Gideon?', preview: governors },
      ],
    },
    {
      id: 'protection-gone',
      kind: 'say',
      bubbles: [
        tim('happy', "Pharaoh is negated, so he isn't protected anymore. Now all your strength counts!", atCard(pharaoh)),
        tim('happy', "Your strength 11 beats his toughness 6, and his strength 6 can't beat your toughness 10.", atTotals),
      ],
    },
    {
      id: 'win-5',
      kind: 'do',
      bubble: tim('question', "It's their initiative, but they don't have anything to play. They lose the battle, so choose Win Battle!", atControl('win-battle'), gideon),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Gideon beats Pharaoh'),
    },
    {
      id: 'soul-5',
      kind: 'opponent',
      bubble: tim('happy', 'They give up a token and keep Hardened, because no Dominant can take it. Three rescued, one to go!', atZone('land-of-redemption', LEARNER), hardened),
      actions: [
        { type: 'discard', card: pharaoh },
        { type: 'chooseSoul', soul: token(OPPONENT, 1) },
      ],
    },
    {
      id: 'any-phase',
      kind: 'say',
      phase: 'discard',
      bubbles: [
        tim('happy', 'This is your Discard Phase, and you still have Son of God. Now is the perfect time to play it!', atCard(sonOfGod)),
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
      // Either of the two tokens left will do: they are the same card.
      id: 'take-soul-4',
      kind: 'do',
      bubble: tim('question', 'Son of God rescues a Lost Soul without a battle. Put one of their tokens in your Land of Redemption.', atCard(token(OPPONENT, 2))),
      allow: {
        moves: [
          { card: token(OPPONENT, 2), from: theirBondage, to: myRedemption },
          { card: token(OPPONENT, 3), from: theirBondage, to: myRedemption },
        ],
      },
      expect: [{ type: 'souls', seat: LEARNER, count: 4 }],
      notThatOne: [
        "Not quite. Take a token from your opponent's Land of Bondage.",
        'The token goes in your Land of Redemption, with your other three souls.',
        'Try again. Move one of their tokens into your Land of Redemption.',
      ],
      notThisCard: [{ card: hardened, line: "Hardened can't be negated, so Son of God can't take it. Take one of their tokens." }],
    },
    {
      id: 'son-of-god-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Son of God has been played, so it goes to your discard pile.', undefined, sonOfGod),
      actions: [{ type: 'moveCard', card: sonOfGod, to: myDiscard }],
    },
    {
      id: 'outro',
      kind: 'say',
      bubbles: [
        tim('happy', 'That is the game! You brought souls out, kept yours safe, and found a way to rescue four of theirs.', atZone('land-of-redemption', LEARNER)),
        tim('happy', "Next lesson, we'll learn about Protect, and the characters that can't be touched. Good game!"),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Four Lost Souls rescued. You won again!'),
      learned: ['Bringing souls out', 'Protected souls', 'Capture', 'Tokens', 'Negates'],
    },
  ],
};
