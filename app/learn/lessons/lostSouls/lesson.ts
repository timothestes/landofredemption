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
//                Gideon and rescue it.                                    2 / 1
//   4  opponent  Caleb attacks again. Butler blocks so that Sold into
//                Egypt can be played: the learner captures Gideon's 300 and
//                every Lost Soul is protected; Caleb rescues nobody.    2 / 1
//   5  learner   Their only soul is Hardened, which no Dominant can take.
//                Harvest Time makes three tokens in each Land of Bondage.
//                Gideon rescues a token in battle, Son of God another.   4 / 1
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
  JOSHUA,
  MIRIAM,
  CALEB,
  MOSES,
  EGYPTIAN_HARVESTERS,
  EGYPTIAN_SOOTHSAYERS,
  BEZALEL,
  JETHRO,
  ELI,
  GIDEON,
  GIDEONS_300,
  GOLIATH,
  HANNAH,
  HARVEST_TIME,
  HONEY_FROM_A_LION,
  SEVENTY_ELDERS,
  ISHBIBENOB,
  JEPHTHAH,
  AARON,
  JOCHEBED,
  LAHMI,
  LOST_SOUL_ALONE,
  LOST_SOUL_HARDENED,
  LOST_SOUL_HUNGRY,
  LOST_SOUL_LOST_BOY,
  LOST_SOUL_NOT_BY_MIGHT,
  LOST_SOUL_PRISONER,
  PALE_GREEN_ENHANCEMENT,
  PHARAOHS_BUTLER,
  PHILISTINE_ARCHER,
  PHILISTINE_GOVERNORS,
  SAMSON,
  SAMSONS_STRENGTH,
  SAMUEL,
  SERVANTS_OF_ACHISH,
  ZIPPORAH,
  AHOLIAB,
  SOLD_INTO_EGYPT,
  SON_OF_GOD_NEGATE,
  STRENGTH,
  TALL_EGYPTIAN,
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
//   - Turn 3: no Evil Character in the opponent's hand or territory has
//     strength 9 or more or toughness 10 or more, and none can band. Its
//     Land of Bondage holds exactly Alone.
//   - Turn 4: Butler is the learner's only Evil Character and Sold into Egypt
//     its only evil enhancement. The opponent holds no enhancement. The
//     learner's Land of Bondage holds exactly Not by Might and Hungry.
//   - Turn 5: no Evil Character in the opponent's hand or territory has
//     strength 6 or more or toughness 7 or more, and none can band. Its Land
//     of Bondage holds exactly Hardened before Harvest Time.
//   - Hands are eight or fewer at the end of each turn, both seats.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand.
  LOST_SOUL_NOT_BY_MIGHT, LOST_SOUL_PRISONER,
  SAMUEL, HONEY_FROM_A_LION, GIDEON, GIDEONS_300, SON_OF_GOD_NEGATE, PHARAOHS_BUTLER, HANNAH, ELI,
  // Turn 3: Hungry comes up among the three and is replaced; Samson's
  // Strength is the card its ability draws.
  JEPHTHAH, SOLD_INTO_EGYPT, LOST_SOUL_HUNGRY, STRENGTH,
  SAMSONS_STRENGTH,
  // Turn 5: Harvest Time.
  HARVEST_TIME, TALL_EGYPTIAN, PALE_GREEN_ENHANCEMENT,
  // Never drawn. They keep the deck from running out.
  SAMSON, EGYPTIAN_SOOTHSAYERS, EGYPTIAN_HARVESTERS,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal: no Lost Soul, so their Land of Bondage starts empty.
  CALEB, PHILISTINE_ARCHER, JOSHUA, AARON, MIRIAM, BEZALEL, MOSES, AHOLIAB,
  // Turn 2: Alone, and the cards to replace it.
  LOST_SOUL_ALONE, SERVANTS_OF_ACHISH, PHILISTINE_GOVERNORS, JOCHEBED,
  // Turn 4: Hardened.
  LOST_SOUL_HARDENED, SEVENTY_ELDERS, JETHRO, ZIPPORAH,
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
const hungryDraw = mine(SAMSONS_STRENGTH);
const turn5Draw = [harvestTime, mine(TALL_EGYPTIAN), mine(PALE_GREEN_ENHANCEMENT)];

const caleb = theirs(CALEB);
const archer = theirs(PHILISTINE_ARCHER);
const joshua = theirs(JOSHUA);
const seventyElders = theirs(SEVENTY_ELDERS);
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

// Where each side keeps its characters, as in the earlier lessons: Heroes in
// a row along the top of a territory, Evil Characters in a row below and to
// the side (a phone's territory is one card tall, so there the rows are one
// line).
const HERO_ROW = [
  { x: 0.03, y: 0.05 },
  { x: 0.12, y: 0.05 },
  { x: 0.21, y: 0.05 },
];
const THEIR_HERO_ROW = [
  { x: 0.42, y: 0.3 },
  { x: 0.51, y: 0.3 },
  { x: 0.6, y: 0.3 },
];
const THEIR_EVIL_ROW = [
  { x: 0.33, y: 0.63 },
  { x: 0.24, y: 0.63 },
];

const END_TURN_NOT = ['Nothing else to do this turn. Choose End Turn.', 'End Turn hands the game over to your opponent. Choose it now.'];
const winNot = (why: string) => ['Not that. Choose Win Battle, beside the battle zone.', `${why}, so the battle is yours. Choose Win Battle.`];
const THEY_END_TURN = 'Your opponent has nothing more to do, so they end their turn.';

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

  stopped: tim('sad', 'Something went wrong. Restart the lesson and we will try again.'),

  steps: [
    // --- Start --------------------------------------------------------------
    {
      id: 'welcome',
      kind: 'say',
      bubbles: [
        tim('happy', "Welcome back! It's me, BaboonyTim."),
        tim('happy', 'Last time, Dominants. Today: Lost Souls, the ones you rescue and the ones you guard.'),
        tim('happy', 'As before, the first to rescue four Lost Souls wins.'),
      ],
    },

    // --- Turn 1, learner: nothing to rescue, so bring a soul out -------------
    {
      id: 'empty',
      kind: 'say',
      bubbles: [
        tim('sad', 'Their Land of Bondage is empty. A battle now would rescue nobody.', atZone('land-of-bondage', OPPONENT)),
        tim('happy', 'Samuel can fix that. Under his picture it says: Play a lost soul from opponent’s deck.', atCard(samuel)),
      ],
    },
    {
      id: 'attack-1',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', 'Samuel attacks. Put him into battle, straight from your hand.', atCard(samuel)),
      allow: { moves: [{ card: samuel, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: samuel, side: LEARNER }],
      notThatOne: [
        'Not quite. Samuel attacks, so put him into battle.',
        'Take Samuel from your hand and put him in the battle zone.',
        'Try again. Samuel, from your hand into battle.',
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
        'Try again. Lost Boy, from their deck to their Land of Bondage.',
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
        tim('happy', 'Looking through a deck is a search, so their deck was shuffled when the window closed.', atZone('deck', OPPONENT)),
        tim('happy', 'Now there is a soul, so Samuel can rescue it.', atCard(lostBoy), samuel),
      ],
    },
    {
      id: 'opp-blocks-1',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with Philistine Archer, from their hand. He is 3 / 5.', undefined, archer),
      actions: [{ type: 'block', character: archer }],
    },
    {
      id: 'numbers-1',
      kind: 'say',
      bubbles: [
        tim('sad', "Samuel's strength 4 cannot beat the Archer's toughness 5, and its strength 3 cannot beat his toughness 4.", atTotals, archer),
        // Tim, 2026-11-30.
        tim('happy', 'In a stalemate, no soul is rescued. They played last, so the initiative is yours.', atBanner),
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
        'Try again. Honey from a Lion, from your hand into battle.',
      ],
    },
    {
      id: 'numbers-honey',
      kind: 'say',
      bubbles: [
        tim('happy', "Samuel and Honey from a Lion add up to 6 / 6. That beats the Archer's toughness 5, and its strength 3 cannot beat 6.", atTotals, samuel),
      ],
    },
    {
      id: 'win-1',
      kind: 'do',
      bubble: tim('question', 'The Archer is losing, and they have nothing to play. Choose Win Battle.', atControl('win-battle'), archer),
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
        { type: 'arrange', card: samuel, at: HERO_ROW[0] },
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

    // --- Turn 2, opponent: a protected soul cannot be given up ---------------
    {
      id: 'opp-prepares-2',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'Your opponent draws three cards, and a Lost Soul goes to their Land of Bondage. Joshua goes in their territory.', atZone('land-of-bondage', OPPONENT), joshua),
      actions: [{ type: 'playToTerritory', card: joshua, at: THEIR_HERO_ROW[0] }],
      waitForNext: 'after',
    },
    {
      id: 'opp-attacks-2',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', 'Caleb attacks from their hand. He is 8 / 8.', undefined, caleb),
      actions: [{ type: 'attack', hero: caleb }],
    },
    {
      id: 'no-block-2',
      kind: 'say',
      bubbles: [
        tim('sad', "Your only Evil Character in hand is Pharaoh's Butler. His toughness 2 cannot hold Caleb's strength 8.", atCard(butler)),
        tim('happy', 'So do not block. Let Caleb through.', undefined, caleb),
      ],
    },
    {
      id: 'concede-2',
      kind: 'do',
      bubble: tim('question', 'Caleb wins. Choose Battle Lost.', atControl('battle-lost'), caleb),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that. Choose Battle Lost, beside the battle zone.', 'Caleb won this battle. Choose Battle Lost.'],
    },
    {
      id: 'read-not-by-might',
      kind: 'say',
      bubbles: [
        // Pointed at in the chooser, which stands over the table here.
        tim('happy', 'You lost, so you choose which Lost Soul to give up. One of yours has an ability.', atControl('soul-chooser')),
        tim('happy', "Under Not by Might's picture it says: Protect this Lost Soul from rescue by Heroes with strength 7 or more.", atWindow(notByMight)),
        tim('happy', "Caleb's strength is 8, so he cannot take Not by Might. He can take Prisoner.", atWindow(prisoner), notByMight),
      ],
    },
    {
      // Tim, 2026-11-30: "we need to highlight prisoner".
      id: 'give-soul',
      kind: 'do',
      bubble: tim('question', 'Pick Prisoner to give up.', atWindow(prisoner)),
      allow: { controls: ['soul-chooser'], souls: [prisoner] },
      expect: [{ type: 'cardInZone', card: prisoner, zone: 'land-of-redemption', seat: OPPONENT }],
      notThatOne: ['Pick Prisoner, the Lost Soul Caleb can take.', 'Not by Might stays with you. Pick Prisoner.'],
      notThisCard: [{ card: notByMight, line: "Caleb's strength 8 is 7 or more, so he cannot take Not by Might. Give up Prisoner." }],
    },
    {
      // Caleb came from their hand, so he goes to his place in their Heroes' row.
      id: 'opp-has-soul',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('sad', 'Your opponent has a soul now, and Caleb goes home.', atZone('land-of-redemption', OPPONENT), caleb),
      actions: [{ type: 'arrange', card: caleb, at: THEIR_HERO_ROW[1] }],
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
        tim('happy', 'A Lost Soul came up in your draw too. It went to your Land of Bondage and was replaced.', atCard(hungry)),
        tim('happy', 'Its ability happens now, after the draw. Under its picture it says: If put in play, you may draw 1.', atCard(hungry)),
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
        'Not that. Choose Draw to draw a card: the ring shows you where.',
        'Hungry says you may draw 1. Choose Draw.',
      ],
    },
    {
      id: 'read-alone',
      kind: 'say',
      bubbles: [
        tim('happy', 'Their only Lost Soul is Alone. Under its picture it says: Protect this Lost Soul from rescue by a lone Hero.', atCard(alone)),
        tim('happy', 'A lone Hero is one by himself in battle. Two Heroes together can rescue it.', atCard(alone)),
        // This lesson's Son of God is the printing that negates: its words are
        // read here, where it is first named (Tim, 2026-11-30).
        tim('happy', 'Your Son of God says: Negate and rescue a Lost Soul. It could take Alone too, but I\'d keep it for your winning soul or a more strategic time.', undefined, sonOfGod),
      ],
    },
    {
      id: 'read-band',
      kind: 'say',
      bubbles: [
        tim('happy', "Gideon's 300 says: May band to Gideon. Once they are in battle, Gideon can join them from your hand.", atCard(gideons300)),
      ],
    },
    {
      id: 'attack-3',
      kind: 'do',
      phase: 'battle',
      bubble: tim('question', "Gideon's 300 attack. Put them into battle, straight from your hand.", atCard(gideons300)),
      allow: { moves: [{ card: gideons300, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: gideons300, side: LEARNER }],
      notThatOne: [
        "Not quite. Gideon's 300 attack first, so put them into battle.",
        "Take Gideon's 300 from your hand and put them in the battle zone.",
        "Try again. Gideon's 300, from your hand into battle.",
      ],
    },
    {
      id: 'band-3',
      kind: 'do',
      bubble: tim('question', 'Their ability happens now. Bring Gideon in from your hand to join them.', atCard(gideon)),
      allow: { moves: [{ card: gideon, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: gideon, side: LEARNER }],
      notThatOne: [
        "Not quite. Gideon's 300 band to Gideon, so put Gideon into battle beside them.",
        'Take Gideon from your hand and put him in the battle zone.',
        'Try again. Gideon, from your hand into battle.',
      ],
    },
    {
      id: 'band-total-3',
      kind: 'say',
      bubbles: [
        tim('happy', "Gideon's 6 / 6 and the 300's 3 / 3 add up to 9 / 9. Neither Hero is alone.", atTotals, gideon),
      ],
    },
    {
      id: 'opp-no-block-3',
      kind: 'opponent',
      bubble: tim('happy', 'Nothing they have can stop a band with strength 9 and toughness 9, so they do not block.', undefined, gideon),
      actions: [],
    },
    {
      id: 'win-3',
      kind: 'do',
      bubble: tim('question', 'Nobody blocks the band. Choose Win Battle.', atControl('win-battle'), gideon),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Nobody blocks the band'),
    },
    {
      id: 'soul-3',
      kind: 'opponent',
      bubble: tim('happy', 'Two Heroes together, so Alone can be rescued. Two rescued, two to go!', atZone('land-of-redemption', LEARNER), alone),
      actions: [
        { type: 'chooseSoul', soul: alone },
        { type: 'arrange', card: gideons300, at: HERO_ROW[1] },
        { type: 'arrange', card: gideon, at: HERO_ROW[2] },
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
        tim('happy', 'This is your Discard Phase. You may put Heroes and Evil Characters from your hand into your territory.', atZone('territory', LEARNER)),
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
      bubble: tim('question', "You have eight cards, so you don't have to. Put Jephthah or Eli in your territory, or choose Next to keep them.", atCards(jephthah, eli), eli),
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
        'Try again. Jephthah or Eli, from your hand into your territory, or choose Next.',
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
      bubble: tim('question', 'Choose End Turn.', atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 4, opponent: capture, to save your souls -----------------------
    {
      // Three cards into their territory keep their hand at eight.
      id: 'opp-prepares-4',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'Your opponent draws, and another Lost Soul goes to their Land of Bondage. They put three cards in their territory.', atZone('land-of-bondage', OPPONENT), seventyElders),
      actions: [
        { type: 'playToTerritory', card: seventyElders, at: THEIR_HERO_ROW[2] },
        { type: 'playToTerritory', card: servants, at: THEIR_EVIL_ROW[0] },
        { type: 'playToTerritory', card: governors, at: THEIR_EVIL_ROW[1] },
      ],
      waitForNext: 'after',
    },
    {
      id: 'opp-attacks-4',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', 'Caleb attacks again, from their territory. He is 8 / 8.', undefined, caleb),
      actions: [{ type: 'attack', hero: caleb }],
    },
    {
      id: 'your-souls-4',
      kind: 'say',
      bubbles: [
        tim('sad', 'He cannot take Not by Might. But he can take Hungry, your other Lost Soul.', atCard(hungry), notByMight),
      ],
    },
    {
      id: 'read-sold',
      kind: 'say',
      bubbles: [
        tim('happy', `Sold into Egypt is an evil enhancement ${EVIL_ENH}. To play it you need a pale green character in battle.`, undefined, soldIntoEgypt),
        tim('happy', 'Under its picture it says: Capture your hero to protect Lost Souls from rescue until end of turn.', undefined, soldIntoEgypt),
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
      bubble: tim('question', "Block with Pharaoh's Butler, from your hand. He cannot win, but he lets you play Sold into Egypt.", atCard(butler)),
      allow: { moves: [{ card: butler, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: butler, side: LEARNER }],
      notThatOne: [
        "Not quite. The blocker is Pharaoh's Butler, so put that card into battle.",
        "Take Pharaoh's Butler from your hand and put him in the battle zone.",
        "Try again. Pharaoh's Butler, from your hand into battle.",
      ],
    },
    {
      id: 'play-sold',
      kind: 'do',
      bubble: tim('question', 'Now play Sold into Egypt: put it into battle with Butler.', atCard(soldIntoEgypt)),
      allow: { moves: [{ card: soldIntoEgypt, from: myHand, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: soldIntoEgypt, side: LEARNER }],
      notThatOne: [
        'Not quite. Play Sold into Egypt, into battle with Butler.',
        'Take Sold into Egypt from your hand and put it into battle, next to Butler.',
        'Try again. Sold into Egypt, from your hand into battle.',
      ],
    },
    {
      id: 'read-capture',
      kind: 'say',
      bubbles: [
        tim('happy', "Capture is usually done to you, by an opponent's card. Here you capture your own Hero to save your souls.", undefined, soldIntoEgypt),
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
        "Try again. Gideon's 300, from your territory to your Land of Bondage.",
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
        'Try again. Butler, from the battle to your discard pile.',
      ],
    },
    {
      // The attacker wins, but no soul can be rescued: the script closes the
      // battle with no soul (end_battle), and Caleb goes back to his spot.
      id: 'no-rescue-4',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Caleb wins, but your souls are protected until end of turn. He rescues nobody.', atZone('land-of-bondage', LEARNER), caleb),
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
        tim('happy', 'You need two more souls. Their only Lost Soul is Hardened.', atCard(hardened)),
        tim('sad', 'Under its picture it says: Protect this Lost Soul from rescue by Dominants. Cannot be negated.', atCard(hardened)),
      ],
    },
    {
      id: 'plan-5',
      kind: 'say',
      bubbles: [
        // A multi-effect ability goes in order (REG 11.1 p. 12): the negate
        // would come first, but "Cannot be negated" stops it.
        tim('sad', "Son of God would negate Hardened's protection first, but Hardened cannot be negated.", atCard(hardened), sonOfGod),
        tim('happy', 'A battle could rescue it, but then Son of God would have nothing left to take.', undefined, sonOfGod),
      ],
    },
    {
      id: 'read-harvest',
      kind: 'say',
      bubbles: [
        tim('happy', `Harvest Time is a good Dominant ${LAMB}. It says: Create three Lost Soul tokens in each player’s Land of Bondage.`, undefined, harvestTime),
        tim('happy', 'Harvest Time gives them three souls too. But you can win this turn.', atCard(harvestTime)),
      ],
    },
    {
      id: 'play-harvest',
      kind: 'do',
      phase: 'preparation',
      bubble: tim('question', 'Play Harvest Time: put it in your territory.', atCard(harvestTime)),
      allow: { moves: [{ card: harvestTime, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: harvestTime, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Not quite. Play Harvest Time by putting it in your territory.',
        'Take Harvest Time from your hand and put it in your territory.',
        'Try again. Harvest Time, from your hand into your territory.',
      ],
    },
    {
      id: 'harvest-tokens',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Three tokens in each Land of Bondage. A token is a Lost Soul like any other.', atZone('land-of-bondage', OPPONENT), token(OPPONENT, 1)),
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
      bubble: tim('question', 'Now a battle. Gideon makes the rescue attempt: put him into battle from your territory.', atCard(gideon)),
      allow: { moves: [{ card: gideon, from: myTerritory, to: myBattleSide }] },
      expect: [{ type: 'cardInBattle', card: gideon, side: LEARNER }],
      notThatOne: [
        'Not quite. Gideon makes the rescue attempt, so put him into battle.',
        'Gideon is in your territory. Take him from there and put him into battle.',
        'Try again. Gideon, from your territory into battle.',
      ],
    },
    {
      id: 'opp-no-block-5',
      kind: 'opponent',
      bubble: tim('happy', "Nothing they have can beat Gideon's toughness 6 or hold his strength 6, so they do not block.", undefined, gideon),
      actions: [],
    },
    {
      id: 'win-5',
      kind: 'do',
      bubble: tim('question', 'Nobody blocks Gideon. Choose Win Battle.', atControl('win-battle'), gideon),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: winNot('Nobody blocks Gideon'),
    },
    {
      id: 'soul-5',
      kind: 'opponent',
      bubble: tim('happy', 'They give up a token and keep Hardened, because no Dominant can take it. Three rescued, one to go!', atZone('land-of-redemption', LEARNER), hardened),
      actions: [
        { type: 'chooseSoul', soul: token(OPPONENT, 1) },
        { type: 'arrange', card: gideon, at: HERO_ROW[2] },
      ],
    },
    {
      id: 'any-phase',
      kind: 'say',
      phase: 'discard',
      bubbles: [
        tim('happy', 'This is your Discard Phase, and you still hold Son of God. Now is the time.', atCard(sonOfGod)),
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
      // Either of the two tokens left will do: they are the same card.
      id: 'take-soul-4',
      kind: 'do',
      bubble: tim('question', 'Son of God rescues a Lost Soul with no battle. Put one of their tokens in your Land of Redemption.', atCard(token(OPPONENT, 2))),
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
        'Try again. One of their tokens, into your Land of Redemption.',
      ],
      notThisCard: [{ card: hardened, line: 'Hardened cannot be negated, so Son of God cannot take it. Take one of their tokens.' }],
    },
    {
      id: 'son-of-god-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Son of God has done its work, so it goes to your discard pile.', undefined, sonOfGod),
      actions: [{ type: 'moveCard', card: sonOfGod, to: myDiscard }],
    },
    {
      id: 'outro',
      kind: 'say',
      bubbles: [
        tim('happy', 'That is the game! You brought souls out, kept yours safe, and found a way to rescue four of theirs.', atZone('land-of-redemption', LEARNER)),
        tim('happy', 'Next lesson: Protect, and the characters that cannot be touched. Good game!'),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Four Lost Souls rescued. You won again!'),
      learned: ['Bringing souls out', 'Protected souls', 'Capture', 'Harvest Time'],
    },
  ],
};
