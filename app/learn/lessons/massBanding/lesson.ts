// The tenth lesson: mass banding. An advanced drill like the ninth: two
// battles on a board already under way (`start`), with two Lost Souls rescued
// each. The learner builds a big band, then breaks one up. Both decks in dealt
// order, the steps, and everything BaboonyTim says. Design:
// docs/superpowers/specs/2026-12-28-learn-lesson-10-design.md.
//
// His lines follow lesson 9's rules: a friend talking, one or two short
// sentences, the outcome and never the gesture, both numbers in every
// comparison, a card shown in the preview whenever a line names one.
//
// The drill, turn by turn (the learner's souls / the opponent's):
//   1  learner   Hannah (2 / 2) attacks, and Goliath (12 / 12) blocks. As One
//                Man (2 / 2) brings in up to three Judges: Jephthah (7 / 4),
//                Gideon (6 / 6) and Eli (8 / 8). No one of them is enough, any
//                two are, and the third may come too.                    3 / 2
//   2  opponent  Deborah (4 / 4) attacks, bands to Jair (5 / 4), and he bands
//                to Samson (10 / 10): 19 / 18. The learner blocks with either
//                answer. The Twelve-Fingered Giant (6 / 12) negates both
//                bands, and Deborah is left. King Achish (8 / 7) withdraws all
//                but one, the learner's choice: Deborah or Jair loses to him,
//                and leaving Samson is the trap, explained and taken back. 3 / 2
//
// The rules it rests on (pages are REG 11.1):
//   - Band (p. 27): the friends come from a territory or the hand. Characters
//     one ability brings in enter as one group, so the learner may bring them
//     in any order.
//   - A negated band (p. 27): the characters it brought in go to their owner's
//     territory, wherever they came from. So Samson does, out of a hand.
//   - Who chooses: the player whose card it is. With King Achish that is the
//     player who blocked (the site owner, 2026-12-28).
//
// Not said, as the rules read for this lesson do not settle it: what the Giant
// does to a band played after he has blocked. No such band is played here.
//
// Abilities are not carried out by the table: BaboonyTim's lines carry them,
// and the learner or the script moves what a card moves.

import type { Bubble, CardRef, Lesson, LessonCard, LessonControl, LessonTarget, LessonZone, Mood, Seat } from '../types';
import {
  ALTAR_OF_DAGON,
  AS_ONE_MAN,
  CALEB,
  DEBORAH,
  ELI,
  GIDEON,
  GOLIATH,
  HANDS_HELD_UP,
  HANNAH,
  JACOBS_LADDER,
  JAIR,
  JEPHTHAH,
  KING_ACHISH,
  LOST_SOUL_CAPTIVE,
  LOST_SOUL_LOST_BOY,
  LOST_SOUL_PRISONER,
  LOST_SOUL_SHEPHERDS,
  LOST_SOUL_SHUT_DOOR,
  LOST_SOUL_WIDOW,
  SAMSON,
  STRENGTH,
  TOLA,
  TWELVE_FINGERED_GIANT,
  WOOL_FLEECE,
} from '../cards';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;

// ---------------------------------------------------------------------------
// The decks, top card first
// ---------------------------------------------------------------------------
// Dealt as in any lesson, and then `start` puts part of the deal on the table.
// What each hand holds is what makes BaboonyTim's lines true; the whole-script
// test checks it:
//   - As One Man is the learner's one enhancement, so nothing else makes
//     Hannah's band or a blocker bigger.
//   - The opponent holds no evil enhancement for Goliath, and no gold one for
//     a Judge: they've nothing to play in either battle.
//   - Samson is drawn on turn 2, so the band's third Hero is a surprise.
//   - Jair is dealt and never drawn on a turn: his STAR line is lesson 11's.

const LEARNER_DECK: LessonCard[] = [
  // The deal. The opponent has rescued the first two souls, and three Heroes are in the territory.
  LOST_SOUL_PRISONER, LOST_SOUL_CAPTIVE, LOST_SOUL_WIDOW,
  HANNAH, JEPHTHAH, GIDEON, ELI, AS_ONE_MAN, KING_ACHISH, TWELVE_FINGERED_GIANT,
  // Never drawn. They keep the deck from running out.
  TOLA, STRENGTH,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal. The learner has rescued the first two souls, and the characters are in the territory.
  LOST_SOUL_LOST_BOY, LOST_SOUL_SHEPHERDS, LOST_SOUL_SHUT_DOOR, LOST_SOUL_WIDOW,
  GOLIATH, DEBORAH, JAIR, ALTAR_OF_DAGON, HANDS_HELD_UP,
  // Turn 2.
  SAMSON, JACOBS_LADDER, WOOL_FLEECE,
  // Never drawn.
  CALEB,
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

const tim = (mood: Mood, text: string, pointAt?: LessonTarget, preview?: CardRef): Bubble => ({ text, mood, pointAt, preview });

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myRedemption = { zone: 'land-of-redemption', seat: LEARNER } as const;
const theirTerritory = { zone: 'territory', seat: OPPONENT } as const;
const theirBattleSide = { zone: 'battle', seat: OPPONENT } as const;
const theirRedemption = { zone: 'land-of-redemption', seat: OPPONENT } as const;

const hannah = mine(HANNAH);
const jephthah = mine(JEPHTHAH);
const gideon = mine(GIDEON);
const eli = mine(ELI);
const asOneMan = mine(AS_ONE_MAN);
const achish = mine(KING_ACHISH);
const giant = mine(TWELVE_FINGERED_GIANT);
const myJudges = [jephthah, gideon, eli];

const goliath = theirs(GOLIATH);
const deborah = theirs(DEBORAH);
const jair = theirs(JAIR);
const samson = theirs(SAMSON);
const theirBand = [deborah, jair, samson];
const shutDoor = theirs(LOST_SOUL_SHUT_DOOR);

const inBattle = (card: CardRef, side: Seat = LEARNER) => ({ type: 'cardInBattle', card, side }) as const;
const intoBattle = (...cards: CardRef[]) => cards.flatMap((card) => [
  { card, from: myHand, to: myBattleSide },
  { card, from: myTerritory, to: myBattleSide },
]);
const down = (...characters: CardRef[]) => characters.map((card) => ({ card, from: myHand, to: myTerritory }));
const each = (line: string, ...cards: CardRef[]) => cards.map((card) => ({ card, line }));
const goneHome = (card: CardRef) => ({ type: 'cardInZone', card, zone: 'territory', seat: OPPONENT }) as const;

const EVIL_ATTACKING = each('Heroes attack. Evil Characters block.', achish, giant);
const HEROES_BLOCKING = each('Heroes attack. Evil Characters block.', hannah, ...myJudges);
const TO_BATTLE_NOT = ['Go on to Battle.', "When you're ready, move the phase bar on to Battle."];
const WIN_NOT = ['Not that one. Choose Win Battle, next to the battle zone.', 'You won the battle! Choose Win Battle.'];

const byGiant = { branch: 't2-blocker', id: 'giant' };
const byAchish = { branch: 't2-blocker', id: 'achish' };
const trap = { branch: 't2-left', id: 'samson' };

/** King Achish against the one Hero the learner left him: Deborah or Jair. */
const achishWins = (id: string, hero: CardRef, name: string, numbers: string) => ({
  id: `t2-achish-${id}`,
  kind: 'opponent' as const,
  route: { branch: 't2-left', id },
  bubble: tim('happy', `King Achish is 8 / 7, and ${name}'s only ${numbers}. They don't have anything to play, so ${name}'s defeated!`, atTotals, hero),
  actions: [
    { type: 'discard' as const, card: hero },
    { type: 'concedeBattle' as const, as: 'attacker' as const },
  ],
  waitForNext: 'before' as const,
});

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const massBandingLesson: Lesson = {
  id: 'mass-banding',
  learnerSeat: LEARNER,
  firstSeat: LEARNER,
  seats: [
    { displayName: 'You', deck: LEARNER_DECK, handSize: 7 },
    { displayName: 'Opponent', deck: OPPONENT_DECK, handSize: 5 },
  ],
  start: {
    cards: [
      { card: hannah, to: myTerritory },
      { card: jephthah, to: myTerritory },
      { card: gideon, to: myTerritory },
      { card: goliath, to: theirTerritory },
      { card: deborah, to: theirTerritory },
      { card: jair, to: theirTerritory },
      { card: theirs(LOST_SOUL_LOST_BOY), to: myRedemption },
      { card: theirs(LOST_SOUL_SHEPHERDS), to: myRedemption },
      { card: mine(LOST_SOUL_PRISONER), to: theirRedemption },
      { card: mine(LOST_SOUL_CAPTIVE), to: theirRedemption },
    ],
    phase: 'preparation',
  },
  learnerRunsPhases: true,
  dim: false,
  battleButtonsWhenAsked: true,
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
        tim('happy', "Welcome back! It's me, BaboonyTim. Here's another quick drill, and you've each rescued two Lost Souls already.", atZone('land-of-redemption', LEARNER)),
        tim('happy', "You know how to band to one friend. Today we're bringing a whole crowd, and then we'll learn how to break one up!"),
      ],
    },

    // --- Turn 1, learner: build a big band ------------------------------------
    {
      id: 't1-start',
      kind: 'say',
      bubbles: [
        tim('sad', "It's your turn, and Goliath's waiting at 12 / 12. None of your Heroes can beat him alone.", atCard(goliath)),
        tim('happy', `But look at As One Man in your hand. It says: ${AS_ONE_MAN.ability}`, atCard(asOneMan)),
        tim('happy', 'You have three Judges: Jephthah, Gideon and Eli.', atCards(...myJudges)),
        tim('happy', "Hannah isn't a Judge. So if she attacks, all three Judges are free to join her!", atCard(hannah)),
      ],
    },
    {
      id: 't1-to-battle',
      kind: 'do',
      bubble: tim('question', "Eli can stay in your hand, because a band can reach him there. Let's go on to Battle.", atControl('phase-bar'), eli),
      allow: { moves: down(achish, giant) },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: TO_BATTLE_NOT,
      notThisCard: [
        { card: eli, line: 'Keep Eli in your hand this time. You can band to a Hero in your hand or in your territory.' },
        ...each('Attacks happen in the Battle Phase, so go on to Battle first.', hannah, jephthah, gideon),
        { card: asOneMan, line: "You can't play that right now. As One Man needs a Hero in battle." },
      ],
    },
    {
      id: 't1-attack',
      kind: 'do',
      bubble: tim('question', "Hannah's only 2 / 2, but she won't be alone for long. Let's attack with her!", atCard(hannah)),
      allow: { moves: intoBattle(hannah) },
      expect: [inBattle(hannah)],
      notThatOne: ['Attack with Hannah, Mother of Samuel.', 'Put Hannah, Mother of Samuel into battle.'],
      refusalPreview: hannah,
      notThisCard: [
        ...myJudges.map((card) => ({ card, line: "He's a Judge, so As One Man can bring him in later. Attack with Hannah first." })),
        { card: asOneMan, line: 'Attack with Hannah first, then play As One Man on her.' },
        ...EVIL_ATTACKING,
      ],
    },
    {
      id: 't1-block',
      kind: 'opponent',
      bubble: tim('surprised', "Goliath blocks! He's 12 / 12 against Hannah's 2 / 2.", undefined, goliath),
      actions: [{ type: 'block', character: goliath }],
    },
    {
      id: 't1-play',
      kind: 'do',
      bubble: tim('question', "You're losing, so it's your initiative. Let's play As One Man on Hannah!", atCard(asOneMan)),
      allow: { moves: [{ card: asOneMan, from: myHand, to: myBattleSide }] },
      expect: [inBattle(asOneMan)],
      notThatOne: ['Play As One Man on Hannah: put it into battle with her.', 'As One Man is in your hand. Put it into battle with Hannah.'],
      notThisCard: [
        ...each('He needs a card that says band to join in. Play As One Man first.', ...myJudges),
        ...EVIL_ATTACKING,
      ],
    },
    {
      // One Judge at a time, so each takes his place in the row before the
      // next, and so the numbers get a look after the first.
      id: 't1-band',
      kind: 'do',
      bubble: tim('question', "Hannah's 4 / 4 now. Bring in the first Judge, any one you like!", atCards(...myJudges), asOneMan),
      allow: { moves: intoBattle(...myJudges) },
      expect: [{ type: 'anyOf', of: myJudges.map((card) => inBattle(card)) }],
      notThatOne: [
        'As One Man lets up to three Judges join Hannah. Put one into battle.',
        'Bring in Jephthah, Gideon or Eli to join Hannah.',
      ],
      notThisCard: EVIL_ATTACKING,
    },
    {
      // True whoever came first: Jephthah 11 / 8, Gideon 10 / 10, and Eli
      // 12 / 12, where both sides would fall. Any two of them win.
      id: 't1-second',
      kind: 'do',
      bubble: tim('question', "Your numbers went up, but you're not beating 12 / 12 yet. Bring in another Judge!", atTotals, goliath),
      allow: { moves: intoBattle(...myJudges) },
      expect: [{
        type: 'anyOf',
        of: [[jephthah, gideon], [jephthah, eli], [gideon, eli]].map((pair) => ({ type: 'allOf' as const, of: pair.map((card) => inBattle(card)) })),
      }],
      notThatOne: [
        'You need strength 12 or more, and toughness over 12. Bring in another Judge.',
        'As One Man lets up to three Judges join Hannah. Put another one into battle.',
      ],
      notThisCard: EVIL_ATTACKING,
    },
    {
      // Optional: they are winning with two.
      id: 't1-third',
      kind: 'do',
      optional: true,
      bubble: tim('happy', "Now you're winning! \"Up to 3\" means you choose how many. Bring in the last Judge too if you like, or choose Next.", atTotals, asOneMan),
      allow: { moves: intoBattle(...myJudges) },
      expect: [{ type: 'allOf', of: myJudges.map((card) => inBattle(card)) }],
      notThatOne: ['Bring in the last Judge if you like, or choose Next.', "You're already winning. Bring in one more Judge, or choose Next."],
      notThisCard: EVIL_ATTACKING,
    },
    {
      id: 't1-win',
      kind: 'do',
      bubble: tim('question', "Your band beats Goliath's 12 / 12. It's their initiative, but they don't have anything to play. Choose Win Battle!", atControl('win-battle'), goliath),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
    },
    {
      id: 't1-soul',
      kind: 'opponent',
      bubble: tim('happy', "Goliath's defeated, and that's three rescued! A band rescues one Lost Soul, however many Heroes are in it.", atZone('land-of-redemption', LEARNER), goliath),
      actions: [
        { type: 'discard', card: goliath },
        { type: 'chooseSoul', soul: shutDoor },
      ],
    },
    {
      id: 't1-end-turn',
      kind: 'do',
      bubble: tim('question', "There's nothing else to do this turn. Choose End Turn.", atControl('end-turn')),
      allow: { moves: down(eli, achish, giant), controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: ["That's everything for this turn. Choose End Turn.", "End Turn starts your opponent's turn. Choose it now."],
    },

    // --- Turn 2, opponent: break one up -----------------------------------------
    {
      id: 't2-attack',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', `They draw three cards and attack with Deborah the Judge. She says: ${DEBORAH.ability}`, undefined, deborah),
      actions: [{ type: 'attack', hero: deborah }],
    },
    {
      id: 't2-jair',
      kind: 'opponent',
      bubble: tim('surprised', "She bands to Jair, and he may band to a Judge too! We'll learn about his STAR line another day.", undefined, jair),
      actions: [{ type: 'moveCard', card: jair, to: theirBattleSide }],
      waitForNext: 'after',
    },
    {
      id: 't2-samson',
      kind: 'opponent',
      bubble: tim('surprised', "Jair bands to Samson, straight from their hand. That's three Heroes!", undefined, samson),
      actions: [{ type: 'moveCard', card: samson, to: theirBattleSide }],
      waitForNext: 'after',
    },
    {
      id: 't2-numbers',
      kind: 'say',
      bubbles: [
        tim('sad', "Together they're 19 / 18, and neither of your blockers can beat that. You can't win this one with numbers.", atTotals),
        tim('happy', `But read your two blockers. The Twelve-Fingered Giant says: ${TWELVE_FINGERED_GIANT.ability}`, atCard(giant)),
        tim('happy', `And King Achish says: ${KING_ACHISH.ability}`, atCard(achish)),
      ],
    },
    {
      // Either is right. No route lets the band through: the answers are the lesson.
      id: 't2-block',
      kind: 'do',
      bubble: tim('question', 'Either one can break up this band. Pick your blocker!', atCards(giant, achish), achish),
      allow: { moves: intoBattle(giant, achish) },
      expect: [{ type: 'anyOf', of: [inBattle(giant), inBattle(achish)] }],
      notThatOne: [
        'Block with The Twelve-Fingered Giant or King Achish.',
        'Put one of your two Evil Characters into battle.',
      ],
      notThisCard: HEROES_BLOCKING,
    },
    {
      id: 't2-blocker',
      kind: 'branch',
      routes: [
        { id: 'giant', when: inBattle(giant) },
        { id: 'achish', when: inBattle(achish) },
      ],
    },

    // The Giant: both bands never happened.
    {
      id: 't2-giant-home',
      kind: 'opponent',
      route: byGiant,
      abilityEffect: true,
      leavesBattleByAbility: [jair, samson],
      bubble: tim('happy', 'The Giant negates both bands, so Jair and Samson go to their territory!', undefined, giant),
      actions: [
        { type: 'moveCard', card: samson, to: theirTerritory },
        { type: 'moveCard', card: jair, to: theirTerritory },
      ],
      waitForNext: 'after',
    },
    {
      id: 't2-giant-wins',
      kind: 'opponent',
      route: byGiant,
      bubble: tim('happy', "Deborah started the attack, so she's still here. But she's only 4 / 4 against 6 / 12, so she's defeated!", atTotals, deborah),
      actions: [
        { type: 'discard', card: deborah },
        { type: 'concedeBattle', as: 'attacker' },
      ],
      waitForNext: 'before',
    },
    {
      id: 't2-giant-other',
      kind: 'say',
      route: byGiant,
      bubbles: [
        tim('happy', 'King Achish would have worked too. He sends all but one Hero home, and you choose who stays.', undefined, achish),
      ],
    },

    // King Achish: the learner chooses who stays.
    {
      // The choice, and where the trap's rewind comes back to.
      id: 't2-choose',
      kind: 'do',
      route: byAchish,
      leavesBattleByAbility: theirBand,
      bubble: tim('question', "He's your card, so you choose the one Hero who stays. Put the others back in their territory.", atCards(...theirBand), achish),
      allow: { moves: theirBand.map((card) => ({ card, from: theirBattleSide, to: theirTerritory })) },
      expect: [{
        type: 'anyOf',
        of: [
          { type: 'allOf', of: [goneHome(jair), goneHome(samson)] },
          { type: 'allOf', of: [goneHome(deborah), goneHome(samson)] },
          { type: 'allOf', of: [goneHome(deborah), goneHome(jair)] },
        ],
      }],
      notThatOne: [
        "Leave just one Hero in battle. Put the others in your opponent's territory.",
        "Withdrawn Heroes go home, to your opponent's territory. Only one stays in battle.",
      ],
      notThisCard: [
        { card: achish, line: 'King Achish stays to fight. Send their Heroes home until one is left.' },
        { card: giant, line: "You already have a blocker. Send their Heroes home until one is left." },
        ...HEROES_BLOCKING,
      ],
    },
    {
      id: 't2-left',
      kind: 'branch',
      route: byAchish,
      routes: [
        { id: 'samson', when: inBattle(samson, OPPONENT) },
        { id: 'jair', when: inBattle(jair, OPPONENT) },
        { id: 'deborah', when: inBattle(deborah, OPPONENT) },
      ],
    },
    {
      id: 't2-trap-why',
      kind: 'say',
      route: trap,
      bubbles: [
        tim('sad', "Uh oh, you left Samson. His strength 10 beats your toughness 7, and your strength 8 can't beat his toughness 10.", atTotals, samson),
        tim('happy', "Leave the Hero you can beat, and send the strong ones home. Let's take that back, and you choose again."),
      ],
    },
    { id: 't2-trap-back', kind: 'rewind', route: trap, to: 't2-choose' },
    achishWins('jair', jair, 'Jair', '5 / 4'),
    achishWins('deborah', deborah, 'Deborah', '4 / 4'),
    {
      id: 't2-achish-other',
      kind: 'say',
      route: byAchish,
      bubbles: [
        tim('happy', 'The Twelve-Fingered Giant would have worked too. He negates the bands, so only Deborah would be left.', undefined, giant),
      ],
    },

    {
      id: 't2-lesson',
      kind: 'say',
      bubbles: [
        tim('happy', 'Three Heroes attacked, one blocker stopped them, and your Lost Soul is safe!', atZone('land-of-bondage', LEARNER)),
        tim('happy', "So before you bring a crowd, remember your opponent might have an answer like yours, in their territory or in their hand!"),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', "That's the drill! Hannah took down Goliath with a little help, and you broke up a band of three."),
      learned: ['Banding to several Heroes', 'Negating a band', 'Withdrawing all but one'],
      note: 'In a real game, some cards band to any number of characters, and your opponent may block from their hand.',
    },
  ],
};
