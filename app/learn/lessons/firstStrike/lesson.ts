// The ninth lesson: first strike and paralyze. The first of the advanced
// drills: not a whole game but two short situations, on a board already under
// way (`start`), with two Lost Souls rescued each. Both decks in dealt order,
// the steps, and everything BaboonyTim says. Design, approved by the site
// owner: docs/superpowers/specs/2026-12-23-learn-lesson-9-design.md.
//
// His lines follow lesson 8's rules: a friend talking, one or two short
// sentences, the outcome and never the gesture, both numbers in every
// comparison, a card shown in the preview whenever a line names one.
//
// The drill, turn by turn (the learner's souls / the opponent's):
//   1  learner   Elhanan (10 / 10) attacks and paralyzes an Evil Character.
//                Goliath (12 / 12) is right: nobody left can beat Elhanan, so
//                nobody blocks. Pharaoh's Horsemen (7 / 6) are the trap:
//                Goliath blocks and wins, explained and taken back.      3 / 2
//   2  opponent  They draw Christian Martyr and discard Elhanan with it. They
//                have no Hero, so no attack. Goliath stays paralyzed.    3 / 2
//   3  learner   Gideon (6 / 6) attacks, Goliath cannot block, and the
//                Horsemen do: both sides would fall. Samson's Strength is
//                refused (9 / 7, still both); Shamgar's Oxgoad gives first
//                strike, and Gideon survives and wins.                   4 / 2
//
// The rules it rests on (pages are REG 11.1):
//   - Paralyze (p. 59): "While the paralyzed condition remains, the paralyzed
//     character cannot enter battle." It is permanent unless a duration is
//     given, and it does not end when the Hero who did it leaves play.
//   - First strike (p. 46): "A first strike effect allows a character to
//     survive if a battle ends in the mutual destruction state." The side's
//     strength has to reach the toughness of every opposing character, and an
//     enhancement's strength counts (the site owner, 2026-12-23). The battle is
//     then being won, so the other side is losing and has the initiative.
//   - Weapon (p. 128): a warrior keeps it after the battle.
//
// Abilities are not carried out by the table: BaboonyTim's lines carry them,
// and the learner or the script moves what a card moves. The numbers alone
// still say mutual destruction once the Oxgoad is played, so those steps give
// the battle banner a line of their own.

import { LINE_ICONS, type Bubble, type CardRef, type Lesson, type LessonCard, type LessonControl, type LessonTarget, type LessonZone, type Mood, type Seat, type TablePos } from '../types';
import {
  ALTAR_OF_DAGON,
  CALEB,
  CHRISTIAN_MARTYR,
  EGYPTIAN_ARCHER,
  EGYPTIAN_HARVESTERS,
  ELHANAN,
  GIDEON,
  GOLIATH,
  HANDS_HELD_UP,
  HANNAH,
  HONEY_FROM_A_LION,
  JACOBS_LADDER,
  LOST_SOUL_CAPTIVE,
  LOST_SOUL_LOST_BOY,
  LOST_SOUL_PRISONER,
  LOST_SOUL_SHEPHERDS,
  LOST_SOUL_SHUT_DOOR,
  LOST_SOUL_WIDOW,
  PHARAOHS_BUTLER,
  PHARAOHS_HORSEMEN,
  ROYAL_PARADE,
  SAMSONS_STRENGTH,
  SERVANTS_OF_ACHISH,
  SHAMGARS_OXGOAD,
  STRENGTH,
  TALL_EGYPTIAN,
  TOLA,
  WOOL_FLEECE,
} from '../cards';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;
const WEAPON = LINE_ICONS.weapon.char;
const WARRIOR = LINE_ICONS.warrior.char;
/** Where the opponent's Dominant goes down, clear of the characters. */
const THEIR_DOMINANT_SPOT: TablePos = { x: 0.45, y: 0.5 };

// ---------------------------------------------------------------------------
// The decks, top card first
// ---------------------------------------------------------------------------
// Dealt as in any lesson, and then `start` puts part of the deal on the table.
// What each hand holds is what makes BaboonyTim's lines true; the whole-script
// test checks it:
//   - The learner holds no Hero and no good enhancement before turn 3: Elhanan
//     is the one attacker, and nothing makes him bigger.
//   - Turn 3's draw is exactly Gideon and the two enhancements to choose from.
//   - The opponent never holds an Evil Character, a Hero or an evil
//     enhancement: every blocker is on the table, and they've nothing to play.
//   - Pharaoh's Horsemen draw the two cards after turn 2's draw.

const LEARNER_DECK: LessonCard[] = [
  // The deal. The opponent has rescued the first two souls, and Elhanan is in the territory.
  LOST_SOUL_PRISONER, LOST_SOUL_CAPTIVE, LOST_SOUL_WIDOW,
  ELHANAN, TALL_EGYPTIAN, EGYPTIAN_ARCHER, PHARAOHS_BUTLER, EGYPTIAN_HARVESTERS,
  // Turn 3.
  GIDEON, SHAMGARS_OXGOAD, SAMSONS_STRENGTH,
  // Never drawn. They keep the deck from running out.
  TOLA, HANNAH,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal. The learner has rescued the first two souls, and both Evil Characters are in the territory.
  LOST_SOUL_LOST_BOY, LOST_SOUL_SHEPHERDS, LOST_SOUL_SHUT_DOOR, LOST_SOUL_WIDOW,
  GOLIATH, PHARAOHS_HORSEMEN, ALTAR_OF_DAGON, HANDS_HELD_UP, JACOBS_LADDER,
  // Turn 2.
  CHRISTIAN_MARTYR, HONEY_FROM_A_LION, WOOL_FLEECE,
  // What Pharaoh's Horsemen draw on turn 3.
  STRENGTH, ROYAL_PARADE,
  // Never drawn.
  CALEB, SERVANTS_OF_ACHISH,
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

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myRedemption = { zone: 'land-of-redemption', seat: LEARNER } as const;
const theirTerritory = { zone: 'territory', seat: OPPONENT } as const;
const theirRedemption = { zone: 'land-of-redemption', seat: OPPONENT } as const;

const elhanan = mine(ELHANAN);
const gideon = mine(GIDEON);
const oxgoad = mine(SHAMGARS_OXGOAD);
const samsonsStrength = mine(SAMSONS_STRENGTH);
const myEvil = [TALL_EGYPTIAN, EGYPTIAN_ARCHER, PHARAOHS_BUTLER, EGYPTIAN_HARVESTERS].map(mine);

const goliath = theirs(GOLIATH);
const horsemen = theirs(PHARAOHS_HORSEMEN);
const martyr = theirs(CHRISTIAN_MARTYR);
const shutDoor = theirs(LOST_SOUL_SHUT_DOOR);
const widow = theirs(LOST_SOUL_WIDOW);

/** The note the card menu's "Paralyzed" writes, drawn as a padlock on the card. */
const PARALYZED = 'Paralyzed';

const inBattle = (card: CardRef) => ({ type: 'cardInBattle', card, side: LEARNER }) as const;
const intoBattle = (card: CardRef) => [
  { card, from: myHand, to: myBattleSide },
  { card, from: myTerritory, to: myBattleSide },
];
const down = (...characters: CardRef[]) => characters.map((card) => ({ card, from: myHand, to: myTerritory }));
const each = (line: string, ...cards: CardRef[]) => cards.map((card) => ({ card, line }));

// The table's own wording for a side the numbers have losing.
const THEY_ARE_LOSING = 'Initiative: Opponent (losing)';

const HEROES_ATTACK = 'Heroes attack. Evil Characters block.';
const EVIL_ATTACKING = each(HEROES_ATTACK, ...myEvil);
const NOT_YET = 'Attacks happen in the Battle Phase, so go on to Battle first.';
const TO_BATTLE_NOT = ['Go on to Battle.', "When you're ready, move the phase bar on to Battle."];
const WIN_NOT = ['Not that one. Choose Win Battle, next to the battle zone.', 'You won the battle! Choose Win Battle.'];
const END_TURN_NOT = ["That's everything for this turn. Choose End Turn.", "End Turn starts your opponent's turn. Choose it now."];

const trap = { branch: 't1-target', id: 'horsemen' };

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const firstStrikeLesson: Lesson = {
  id: 'first-strike-and-paralyze',
  learnerSeat: LEARNER,
  firstSeat: LEARNER,
  seats: [
    { displayName: 'You', deck: LEARNER_DECK, handSize: 5 },
    { displayName: 'Opponent', deck: OPPONENT_DECK, handSize: 5 },
  ],
  start: {
    cards: [
      { card: elhanan, to: myTerritory },
      { card: goliath, to: theirTerritory },
      { card: horsemen, to: theirTerritory },
      { card: theirs(LOST_SOUL_LOST_BOY), to: myRedemption },
      { card: theirs(LOST_SOUL_SHEPHERDS), to: myRedemption },
      { card: mine(LOST_SOUL_PRISONER), to: theirRedemption },
      { card: mine(LOST_SOUL_CAPTIVE), to: theirRedemption },
    ],
    phase: 'preparation',
  },
  learnerRunsPhases: true,
  dim: false,
  phaseRefusals: {
    back: 'A turn only moves forward.',
    skip: 'Battle comes before Discard. Go on to Battle.',
    notNow: 'Finish the battle first.',
  },

  stopped: tim('sad', "Something went wrong. Restart the lesson and we'll try again."),

  steps: [
    // --- Start --------------------------------------------------------------
    {
      id: 'welcome',
      kind: 'say',
      bubbles: [
        tim('happy', "Welcome back! It's me, BaboonyTim. This one's a quick drill, not a whole game."),
        tim('happy', "We're jumping into the middle of a game. You've each rescued two Lost Souls already.", atZone('land-of-redemption', LEARNER)),
        tim('happy', "Today's two tricks are paralyze and first strike. Let's go!"),
      ],
    },

    // --- Turn 1, learner: paralyze --------------------------------------------
    {
      id: 't1-start',
      kind: 'say',
      bubbles: [
        tim('sad', "It's your turn, and Goliath's waiting. He's 12 / 12, and Elhanan's only 10 / 10.", atCard(goliath)),
        tim('happy', `But read what Elhanan says: ${ELHANAN.ability}`, atCard(elhanan)),
        tim('happy', "A paralyzed character can't enter battle. So whoever you paralyze can't block!", atCards(goliath, horsemen), elhanan),
      ],
    },
    {
      id: 't1-to-battle',
      kind: 'do',
      bubble: tim('question', 'Go on to Battle.', atControl('phase-bar')),
      allow: { moves: down(...myEvil) },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: TO_BATTLE_NOT,
      notThisCard: each(NOT_YET, elhanan),
    },
    {
      id: 't1-attack',
      kind: 'do',
      bubble: tim('question', "There's a soul to rescue. Attack with Elhanan!", atCard(elhanan)),
      allow: { moves: intoBattle(elhanan) },
      expect: [inBattle(elhanan)],
      notThatOne: ['Attack with Elhanan.', 'Put Elhanan into battle.'],
      notThisCard: EVIL_ATTACKING,
    },
    {
      // The choice, and where the trap's rewind comes back to.
      id: 't1-paralyze',
      kind: 'do',
      bubble: {
        ...tim('question', "Which one don't you want to fight? Open the menu on Goliath or Pharaoh's Horsemen, and choose Paralyzed.", atCards(goliath, horsemen), elhanan),
        hint: 'card-menu',
      },
      allow: { menu: [goliath, horsemen].map((card) => ({ card, from: theirTerritory, item: 'paralyzed' as const })) },
      expect: [{ type: 'anyOf', of: [goliath, horsemen].map((card) => ({ type: 'note', card, text: PARALYZED }) as const) }],
      notThatOne: [
        "Elhanan paralyzes an Evil Character. Open the menu on one of theirs, and choose Paralyzed.",
        "Pick one of the two in your opponent's territory, and choose Paralyzed from the menu.",
      ],
      notThisCard: [
        { card: elhanan, line: "Elhanan's already in battle. Now paralyze one of their Evil Characters." },
        ...each("That's your own Evil Character. Paralyze one of theirs.", ...myEvil),
      ],
    },
    {
      id: 't1-target',
      kind: 'branch',
      routes: [{ id: 'horsemen', when: { type: 'note', card: horsemen, text: PARALYZED } }],
    },
    // The trap. The battle stays open, and the rewind sends Goliath home. A
    // rewind puts back cards and not notes, so the padlock is cleared first.
    {
      id: 't1-trap-block',
      kind: 'opponent',
      route: trap,
      bubble: tim('surprised', "Pharaoh's Horsemen can't block now. But Goliath still can, and here he comes!", undefined, goliath),
      actions: [{ type: 'block', character: goliath }],
    },
    {
      id: 't1-trap-why',
      kind: 'say',
      route: trap,
      bubbles: [
        tim('sad', "His strength 12 beats Elhanan's toughness 10, and your strength 10 can't beat his toughness 12. You'd lose.", atTotals, goliath),
        tim('happy', "Pharaoh's Horsemen are only 7 / 6, so Elhanan could've beaten them. Paralyze the one who can beat you!", atCard(horsemen)),
      ],
    },
    {
      id: 't1-trap-undo',
      kind: 'opponent',
      route: trap,
      bubble: tim('happy', "Let's take that back. Goliath goes home, and you choose again.", undefined, goliath),
      actions: [{ type: 'setNote', card: horsemen, text: '' }],
      waitForNext: 'before',
    },
    { id: 't1-trap-back', kind: 'rewind', route: trap, to: 't1-paralyze' },
    {
      id: 't1-nobody',
      kind: 'say',
      bubbles: [
        tim('happy', "See the padlock? Goliath's paralyzed, so he can't enter battle.", atCard(goliath)),
        tim('happy', "Pharaoh's Horsemen could block, but at 7 / 6 they'd lose to Elhanan's 10 / 10. So nobody blocks!", atCard(horsemen)),
        tim('happy', 'Careful, though: in a real game, a blocker could still come from their hand.', atZone('hand', OPPONENT)),
      ],
    },
    {
      id: 't1-win',
      kind: 'do',
      bubble: tim('question', 'Nobody stands in your way. Choose Win Battle!', atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
    },
    {
      id: 't1-soul',
      kind: 'opponent',
      bubble: tim('happy', "They give up a Lost Soul. That's three rescued, and Goliath never got to fight!", atZone('land-of-redemption', LEARNER)),
      actions: [{ type: 'chooseSoul', soul: shutDoor }],
    },
    {
      id: 't1-end-turn',
      kind: 'do',
      bubble: tim('question', "There's nothing else to do this turn. Choose End Turn.", atControl('end-turn')),
      allow: { moves: down(...myEvil), controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 2, opponent: the padlock outlives Elhanan -------------------------
    {
      id: 't2-martyr',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('surprised', `They drew Christian Martyr, and they play it right away! It says: ${CHRISTIAN_MARTYR.ability}`, undefined, martyr),
      actions: [{ type: 'playToTerritory', card: martyr, at: THEIR_DOMINANT_SPOT }],
      waitForNext: 'after',
    },
    {
      id: 't2-discard',
      kind: 'opponent',
      bubble: tim('sad', 'They choose Elhanan, so he goes to your discard pile.', undefined, elhanan),
      actions: [
        { type: 'discard', card: elhanan },
        { type: 'discard', card: martyr },
      ],
    },
    {
      id: 't2-still',
      kind: 'say',
      bubbles: [
        tim('happy', "But look at Goliath. He's still paralyzed, even with Elhanan gone!", atCard(goliath)),
        tim('happy', "Unless a card gives a time limit, a character stays paralyzed. So the padlock stays on.", atCard(goliath), elhanan),
      ],
    },
    {
      id: 't2-end',
      kind: 'opponent',
      bubble: tim('happy', "They don't have a Hero to attack with, so they end their turn."),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 3, learner: first strike ------------------------------------------
    {
      id: 't3-start',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(gideon, oxgoad, samsonsStrength)), dim: false },
        tim('happy', 'Gideon can attack this turn, and you have two enhancements he can use.', atCard(gideon)),
      ],
    },
    {
      id: 't3-upkeep',
      kind: 'do',
      bubble: tim('question', 'Go on to Upkeep.', atControl('phase-bar')),
      allow: {},
      expect: [{ type: 'phase', phase: 'upkeep' }],
      notThatOne: ['Move the phase bar on to Upkeep.', 'Upkeep comes after Draw. Go on to Upkeep.'],
    },
    {
      id: 't3-preparation',
      kind: 'do',
      bubble: tim('question', 'No Upkeep triggers to check, so go on to Preparation.', atControl('phase-bar')),
      allow: {},
      expect: [{ type: 'phase', phase: 'preparation' }],
      notThatOne: ['Move the phase bar on to Preparation.', 'Preparation comes after Upkeep. Go on to it now.'],
    },
    {
      id: 't3-to-battle',
      kind: 'do',
      bubble: tim('question', 'Put Gideon in your territory, or keep him in your hand. Then go on to Battle.', undefined, gideon),
      allow: { moves: down(gideon, ...myEvil) },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: TO_BATTLE_NOT,
      notThisCard: [
        ...each(NOT_YET, gideon),
        ...each("You can't play that right now. Enhancements are usually only played in battle.", oxgoad, samsonsStrength),
      ],
    },
    {
      id: 't3-attack',
      kind: 'do',
      bubble: tim('question', 'Attack with Gideon!', atCard(gideon)),
      allow: { moves: intoBattle(gideon) },
      expect: [inBattle(gideon)],
      notThatOne: ['Attack with Gideon.', 'Put Gideon into battle.'],
      notThisCard: [
        ...each('Attack with Gideon first, then play an enhancement on him.', oxgoad, samsonsStrength),
        ...EVIL_ATTACKING,
      ],
    },
    {
      id: 't3-block',
      kind: 'opponent',
      bubble: tim('surprised', "Goliath can't, so Pharaoh's Horsemen block. They're 7 / 6.", undefined, horsemen),
      actions: [{ type: 'block', character: horsemen }],
    },
    {
      id: 't3-horsemen-draw',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', `They say: ${PHARAOHS_HORSEMEN.ability} So your opponent draws two.`, undefined, horsemen),
      actions: [{ type: 'fromDeck', cards: [theirs(STRENGTH), theirs(ROYAL_PARADE)], to: 'hand' }],
    },
    {
      id: 't3-numbers',
      kind: 'say',
      bubbles: [
        tim('sad', "Gideon's strength 6 beats their toughness 6, but their strength 7 beats his toughness 6 too. Both would fall!", atTotals, gideon),
        tim('happy', "It's your initiative because they played the last card. Let's pick an enhancement!", atBanner),
      ],
    },
    {
      // Samson's Strength is a fair try, and gets the numbers.
      id: 't3-enhance',
      kind: 'do',
      bubble: tim('question', "Read them both. Which one lets Gideon win AND survive? Play it on him.", atCards(oxgoad, samsonsStrength), oxgoad),
      allow: { moves: [{ card: oxgoad, from: myHand, to: myBattleSide }] },
      expect: [inBattle(oxgoad)],
      notThatOne: [
        'Look for the enhancement that says first strike, and play it on Gideon.',
        "Play Shamgar's Oxgoad on Gideon: put it into battle with him.",
      ],
      refusalPreview: oxgoad,
      notThisCard: [
        {
          card: samsonsStrength,
          line: "That'd make Gideon 9 / 7, but their strength 7 still beats his toughness 7. Both would still fall.",
          preview: samsonsStrength,
        },
        ...EVIL_ATTACKING,
      ],
    },
    {
      // Attached now, while both are in the battle, so it goes home with him.
      id: 't3-wield',
      kind: 'opponent',
      abilityEffect: true,
      banner: THEY_ARE_LOSING,
      bubble: tim('happy', `Shamgar's Oxgoad says: ${SHAMGARS_OXGOAD.ability} So Gideon hits first!`, undefined, oxgoad),
      actions: [{ type: 'equip', weapon: oxgoad, on: gideon }],
      waitForNext: 'after',
    },
    {
      id: 't3-first-strike',
      kind: 'say',
      banner: THEY_ARE_LOSING,
      bubbles: [
        tim('happy', "By the numbers, 12 / 6 against 7 / 6, both would still fall.", atTotals, gideon),
        tim('happy', "But when both would fall, the one with first strike survives. So you're winning, and they're losing!", atBanner, oxgoad),
      ],
    },
    {
      id: 't3-win',
      kind: 'do',
      banner: THEY_ARE_LOSING,
      bubble: tim('question', "It's their initiative, but they don't have anything to play. Choose Win Battle!", atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
      notThisCard: [{ card: samsonsStrength, line: "You're winning, so it isn't your initiative. Choose Win Battle." }],
    },
    {
      id: 't3-soul',
      kind: 'opponent',
      bubble: tim('happy', "Pharaoh's Horsemen are defeated, and Gideon's still standing. Four rescued!", atZone('land-of-redemption', LEARNER), horsemen),
      actions: [
        { type: 'discard', card: horsemen },
        { type: 'chooseSoul', soul: widow },
      ],
    },
    {
      id: 't3-keep',
      kind: 'say',
      bubbles: [
        tim('happy', `Gideon is a warrior ${WARRIOR}, so he keeps Shamgar's Oxgoad, a weapon ${WEAPON}.`, atCards(gideon, oxgoad), oxgoad),
        tim('happy', "First strike only helps when both sides would fall. If your strength can't beat their toughness, you still lose.", undefined, oxgoad),
        tim('happy', "And paralyze is best on the blocker you can't beat. Great work today!", atCard(goliath)),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', "That's the drill! You kept Goliath out of it, and Gideon won a fight that should've cost him."),
      learned: ['Paralyze', 'First strike', 'When both sides would fall'],
      note: 'In a real game, your opponent may block from their hand, and both sides may have first strike.',
    },
  ],
};
