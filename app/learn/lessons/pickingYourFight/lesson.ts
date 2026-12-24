// The eighth lesson: picking your fight. The third intermediate lesson, on
// lesson 7's table: the learner runs their own phases and makes the calls. A
// whole game to five Lost Souls about who fights whom: three battles, then
// Son of God and New Jerusalem. Both decks in dealt order, the steps, and
// everything BaboonyTim says. Design, approved by the site owner:
// docs/superpowers/specs/2026-12-23-learn-lesson-8-design.md.
//
// His lines follow lesson 7's rules, and the way the site owner reworded that
// lesson on /admin/lessons: a friend talking, one or two short sentences, the
// outcome and never the gesture, both numbers in every comparison, a card
// shown in the preview whenever a line names one. No line says immune or
// ignore.
//
// The game, turn by turn (the learner's souls / the opponent's):
//   1  learner   Boaz (gold and purple) attacks. Philistine Charioteers block.
//                Strength (gold) and Royal Parade (purple), in either order,
//                beat them through No Blacksmiths in Israel.              1 / 0
//   2  opponent  Four characters go down, and Caleb (8 / 8) attacks. Pharaoh's
//                Butler (1 / 2) blocks and Egyptian Spears withdraws Caleb,
//                or he gets through. He ends in their territory both ways. 1 / 0-1
//   3  learner   Ehud chooses his blocker. Philistine Governors lose to him;
//                Egyptian Guards are the trap (they withdraw gold Heroes),
//                explained and taken back; Goliath is refused.            2 / 0-1
//   4  opponent  Moses (10 / 10) attacks. The Butler blocks and No Straw!
//                topdecks him, or he gets through and stays in their
//                territory.                                               2 / 0-2
//   5  learner   Barak bands to one of THEIR Heroes. With Caleb he is 13 / 12
//                against Goliath, both would fall, and the learner plays the
//                white Hands Held Up on Caleb. With Moses, there only if he
//                got through on turn 4, he is 15 / 14 and wins outright. Son
//                of God and New Jerusalem take the last two.              5 / 0-2
//
// The rules it rests on (pages are REG 11.1 unless another source is named):
//   - Choose Opponent (p. 34): the character chosen must be in the opponent's
//     territory. So Ehud waits for turn 3, when they have some there.
//   - Band (p. 27): the target may be in "a territory", either player's. The
//     player who controls that side of the battle controls the character.
//   - Play an Enhancement (p. 61): on a character in battle that player
//     controls. The site owner confirmed the white enhancement on Caleb.
//   - Two brigades: an enhancement needs to match one of them (5th Edition
//     Rulebook, p. 10).
//   - Withdraw: out of the battle, to its territory. Topdeck: on top of its
//     owner's deck (5th Edition Rulebook, pp. 18 and 17).
//   - Special Initiative (p. 122): when an ability is taking a player's last
//     character out of battle, they may first play an enhancement that
//     interrupts or negates. Neither side ever holds one here.
//
// Abilities are not carried out by the table: BaboonyTim's lines carry them,
// and the learner or the script moves what a card moves.

import type { Bubble, CardRef, Lesson, LessonCard, LessonControl, LessonTarget, LessonZone, Mood, Seat, Step } from '../types';
import {
  AARON,
  AHOLIAB,
  BARAK,
  BEZALEL,
  BOAZ,
  CALEB,
  EGYPTIAN_GUARDS,
  EGYPTIAN_SPEARS,
  EHUD,
  GIDEON,
  GOLIATH,
  HANDS_HELD_UP,
  HANNAH,
  JEPHTHAH,
  JETHRO,
  JOCHEBED,
  JOSHUA,
  LOST_SOUL_CAPTIVE,
  LOST_SOUL_LOST_BOY,
  LOST_SOUL_PRISONER,
  LOST_SOUL_SHEPHERDS,
  LOST_SOUL_SHUT_DOOR,
  LOST_SOUL_WIDOW,
  MIRIAM,
  MOSES,
  NEW_JERUSALEM,
  NO_BLACKSMITHS,
  NO_STRAW,
  PHARAOHS_BUTLER,
  PHILISTINE_CHARIOTEERS,
  PHILISTINE_GOVERNORS,
  ROYAL_PARADE,
  SAMSON,
  SERVANTS_OF_ACHISH,
  SEVENTY_ELDERS,
  SON_OF_GOD_NEGATE,
  STRENGTH,
  TOLA,
  ZIPPORAH,
} from '../cards';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;

// ---------------------------------------------------------------------------
// The decks, top card first
// ---------------------------------------------------------------------------
// The deal is not shuffled. Lost Souls drawn on the way to a hand go to the
// Land of Bondage and are replaced. There is no draw on the first turn.
//
// What each hand holds is what makes BaboonyTim's lines true; the whole-script
// test checks it on every route:
//   - After turn 1 the learner holds no good enhancement but Hands Held Up,
//     which is white, and their own Heroes are not. So nothing makes Ehud or
//     Barak bigger before Caleb is there.
//   - The learner's only Evil Character is Pharaoh's Butler, and neither hand
//     ever holds a card that interrupts, negates or prevents, but Son of God.
//   - The opponent holds one enhancement, played on turn 1.
//   - Goliath and Egyptian Guards are drawn on turn 2: neither could have
//     blocked on turn 1.
//   - Their territory's Heroes on turn 5 are Caleb and Aaron, and Moses if he
//     got through on turn 4.
//   - The opponent is dealt two souls, draws one on turn 2 and two on turn 4:
//     exactly three are left for turn 5. The learner draws no soul.
//   - Egyptian Spears discards the top card of their deck on turn 2, if it is
//     played: a Hero, with turn 4's souls and Moses near enough the top to be
//     drawn either way.
//   - Hands are eight or fewer at the end of every turn, both seats.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand.
  LOST_SOUL_PRISONER, LOST_SOUL_CAPTIVE,
  BOAZ, JEPHTHAH, STRENGTH, ROYAL_PARADE, EGYPTIAN_SPEARS, PHARAOHS_BUTLER, HANDS_HELD_UP, SON_OF_GOD_NEGATE,
  // Turn 3.
  EHUD, NO_STRAW, GIDEON,
  // Turn 5.
  BARAK, NEW_JERUSALEM, HANNAH,
  // Never drawn. They keep the deck from running out.
  TOLA, SAMSON,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal: two souls, turn 1's blocker and enhancement, and what goes down on turn 2.
  LOST_SOUL_LOST_BOY, LOST_SOUL_SHEPHERDS,
  PHILISTINE_CHARIOTEERS, NO_BLACKSMITHS, CALEB, AARON, PHILISTINE_GOVERNORS, MIRIAM, JOCHEBED, ZIPPORAH,
  // Turn 2.
  LOST_SOUL_WIDOW, GOLIATH, EGYPTIAN_GUARDS, JETHRO,
  // The card Egyptian Spears discards on turn 2, or else the first of turn 4's draw.
  BEZALEL,
  // Turn 4: two souls and Moses, with or without Bezalel ahead of them.
  LOST_SOUL_SHUT_DOOR, MOSES, LOST_SOUL_PRISONER, AHOLIAB, SEVENTY_ELDERS,
  // Never drawn.
  JOSHUA, SERVANTS_OF_ACHISH,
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
const atBattle = atZone('battle', LEARNER);

const tim = (mood: Mood, text: string, pointAt?: LessonTarget, preview?: CardRef): Bubble => ({ text, mood, pointAt, preview });

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myDiscard = { zone: 'discard', seat: LEARNER } as const;
const myRedemption = { zone: 'land-of-redemption', seat: LEARNER } as const;
const theirTerritory = { zone: 'territory', seat: OPPONENT } as const;
const theirBattleSide = { zone: 'battle', seat: OPPONENT } as const;
const theirBondage = { zone: 'land-of-bondage', seat: OPPONENT } as const;

const boaz = mine(BOAZ);
const jephthah = mine(JEPHTHAH);
const ehud = mine(EHUD);
const gideon = mine(GIDEON);
const barak = mine(BARAK);
const hannah = mine(HANNAH);
const strength = mine(STRENGTH);
const parade = mine(ROYAL_PARADE);
const handsUp = mine(HANDS_HELD_UP);
const butler = mine(PHARAOHS_BUTLER);
const spears = mine(EGYPTIAN_SPEARS);
const noStraw = mine(NO_STRAW);
const sonOfGod = mine(SON_OF_GOD_NEGATE);
const newJerusalem = mine(NEW_JERUSALEM);

const charioteers = theirs(PHILISTINE_CHARIOTEERS);
const noBlacksmiths = theirs(NO_BLACKSMITHS);
const goliath = theirs(GOLIATH);
const governors = theirs(PHILISTINE_GOVERNORS);
const guards = theirs(EGYPTIAN_GUARDS);
const caleb = theirs(CALEB);
const aaron = theirs(AARON);
const moses = theirs(MOSES);
/** The top card of their deck on turn 2, which Egyptian Spears discards. */
const topCard = theirs(BEZALEL);
const lostBoy = theirs(LOST_SOUL_LOST_BOY);
const shepherds = theirs(LOST_SOUL_SHEPHERDS);
const widow = theirs(LOST_SOUL_WIDOW);
const shutDoor = theirs(LOST_SOUL_SHUT_DOOR);
const prisoner = theirs(LOST_SOUL_PRISONER);

const inBattle = (card: CardRef, side: Seat = LEARNER) => ({ type: 'cardInBattle', card, side }) as const;
/** Each character, from the hand or the territory, into battle. */
const intoBattle = (...characters: CardRef[]) => characters.flatMap((card) => [
  { card, from: myHand, to: myBattleSide },
  { card, from: myTerritory, to: myBattleSide },
]);
/** Each character still in the hand, into the territory. */
const down = (...characters: CardRef[]) => characters.map((card) => ({ card, from: myHand, to: myTerritory }));
/** An enhancement from the hand, into battle. */
const played = (card: CardRef) => ({ card, from: myHand, to: myBattleSide });

// The table works the banner over a battle out from the numbers alone, and
// knows nothing of Special Initiative.
const ONE_CHANCE = 'Special Initiative: You';
const THEIR_ONE_CHANCE = 'Special Initiative: Opponent';

// The refusals, each said where it can come up.
const KEEP_SON = { card: sonOfGod, line: "Keep Son of God in your hand for now. It's best saved for the end of the game.", preview: sonOfGod };
const KEEP_NEW_JERUSALEM = { card: newJerusalem, line: 'Keep New Jerusalem for the end, right behind Son of God.', preview: newJerusalem };
const FINISH_FIRST = 'Finish the battle first. New Jerusalem only copies a Dominant played in the same phase.';
const FINISH_SON = { card: sonOfGod, line: FINISH_FIRST, preview: newJerusalem };
const FINISH_NEW_JERUSALEM = { card: newJerusalem, line: FINISH_FIRST, preview: newJerusalem };
const HEROES_ATTACK = 'Heroes attack. Evil Characters block.';
const BUTLER_ATTACKING = { card: butler, line: HEROES_ATTACK };
const KEEP_BUTLER = { card: butler, line: "Keep him in your hand, where they can't see him coming." };
const IN_BATTLE = "You can't play that right now. Enhancements are usually only played in battle.";
const NOT_YET = 'Attacks happen in the Battle Phase, so go on to Battle first.';
const ATTACK_FIRST = 'Attack with a Hero first, then play enhancements on him.';
const SECOND_HERO = 'A second Hero needs a band ability to join the battle.';
const WHITE_ON_BOAZ = { card: handsUp, line: "Hands Held Up is white, and Boaz is gold and purple. You'd need a white Hero for it.", preview: handsUp };
const evilCard = (card: CardRef) => ({ card, line: "That's an evil enhancement, and Heroes can't use those. Save it for a block." });
const goodCard = (card: CardRef) => ({ card, line: "That's a good enhancement, and Evil Characters can't use those." });
const each = (line: string, ...cards: CardRef[]) => cards.map((card) => ({ card, line }));

const THEY_END_TURN = "They don't have anything else to do, so they end their turn.";
const END_TURN_NOT = ["That's everything for this turn. Choose End Turn.", "End Turn starts your opponent's turn. Choose it now."];
const SOUL_NOT = ['Pick one of your Lost Souls to give up.', "Any of your Lost Souls will do. They're all worth the same."];
const WIN_NOT = ['Not that one. Choose Win Battle, next to the battle zone.', 'You won the battle! Choose Win Battle.'];
const TO_BATTLE_NOT = ['Put characters in your territory if you like, then go on to Battle.', "When you're ready, move the phase bar on to Battle."];
const BLOCK_NOT = [
  "Block with Pharaoh's Butler, or choose Battle Lost.",
  "Put Pharaoh's Butler into battle to block, or choose Battle Lost to let their Hero through.",
];

/** Upkeep and Preparation, on the way to Battle. The learner may jump ahead: a phase jumped over is met. */
function toPreparation(turn: 't1' | 't3' | 't5', first: string): Step[] {
  return [
    {
      id: `${turn}-upkeep`,
      kind: 'do',
      bubble: tim('question', first, atControl('phase-bar')),
      allow: {},
      expect: [{ type: 'phase', phase: 'upkeep' }],
      notThatOne: ['Move the phase bar on to Upkeep.', 'Upkeep comes after Draw. Go on to Upkeep.'],
    },
    {
      id: `${turn}-preparation`,
      kind: 'do',
      bubble: tim('question', 'No Upkeep triggers to check, so go on to Preparation.', atControl('phase-bar')),
      allow: {},
      expect: [{ type: 'phase', phase: 'preparation' }],
      notThatOne: ['Move the phase bar on to Preparation.', 'Preparation comes after Upkeep. Go on to it now.'],
    },
  ];
}

/**
 * Turn 1's two enhancements, in the order the learner played them. Either one
 * first has Boaz winning, their No Blacksmiths in Israel answers it, and the
 * other one wins the battle at 13 / 13 against 10 / 10.
 */
function secondBrigade(first: 'gold' | 'purple'): Step[] {
  const route = { branch: 't1-first', id: first };
  const gold = first === 'gold';
  const left = gold ? parade : strength;
  return [
    {
      id: `t1-${first}-numbers`,
      kind: 'say',
      route,
      bubbles: [
        gold
          ? tim('happy', "That's his gold brigade at work. Boaz is 10 / 10 now, and he's winning.", atTotals, boaz)
          : tim('happy', "That's his purple brigade at work. Boaz is 9 / 9 now, and he's winning.", atTotals, boaz),
      ],
    },
    {
      id: `t1-${first}-answer`,
      kind: 'opponent',
      route,
      bubble: gold
        ? tim('surprised', "They play No Blacksmiths in Israel. That's 10 / 10 against 10 / 10, so both would fall!", undefined, noBlacksmiths)
        : tim('surprised', "They play No Blacksmiths in Israel. That's 10 / 10 against your 9 / 9, so now you're losing!", undefined, noBlacksmiths),
      actions: [{ type: 'playEnhancement', card: noBlacksmiths, on: charioteers }],
    },
    {
      id: `t1-${first}-second`,
      kind: 'do',
      route,
      bubble: gold
        ? tim('question', "It's your initiative, and Boaz still has his purple brigade. Let's play Royal Parade on him too!", atCard(parade))
        : tim('question', "It's your initiative, and Boaz still has his gold brigade. Let's play Strength on him too!", atCard(strength)),
      allow: { moves: [played(left)] },
      expect: [inBattle(left)],
      notThatOne: gold
        ? ['Play Royal Parade on Boaz: put it into battle with him.', 'Royal Parade is in your hand. Put it into battle with Boaz.']
        : ['Play Strength on Boaz: put it into battle with him.', 'Strength is in your hand. Put it into battle with Boaz.'],
      notThisCard: [WHITE_ON_BOAZ, evilCard(spears), { card: jephthah, line: SECOND_HERO }, BUTLER_ATTACKING, KEEP_SON],
    },
  ];
}

/** The block on their turn: Pharaoh's Butler, or nobody. The two routes' own steps follow it. */
function block(turn: 't2' | 't4', line: Bubble): Step[] {
  return [
    {
      id: `${turn}-blocker`,
      kind: 'do',
      bubble: line,
      allow: { moves: intoBattle(butler), controls: ['battle-lost'] },
      expect: [{ type: 'anyOf', of: [inBattle(butler), { type: 'battle', state: 'awaiting-soul' }] }],
      notThatOne: BLOCK_NOT,
      refusalPreview: butler,
      notThisCard: [
        ...each(HEROES_ATTACK, boaz, jephthah, ehud, gideon),
        ...each("An enhancement needs a character in battle to play it. Block first.", spears, noStraw),
        goodCard(handsUp),
        KEEP_SON,
      ],
    },
    {
      id: `${turn}-block`,
      kind: 'branch',
      routes: [
        { id: 'butler', when: inBattle(butler) },
        { id: 'none', when: { type: 'battle', state: 'awaiting-soul' } },
      ],
    },
  ];
}

/** Nobody blocked: a soul given up, and what would have stopped them. */
function letThrough(turn: 't2' | 't4', hero: CardRef, after: Bubble): Step[] {
  const route = { branch: `${turn}-block`, id: 'none' };
  return [
    {
      id: `${turn}-none-soul`,
      kind: 'do',
      route,
      bubble: tim('sad', `You let ${hero.name} through, so now you give up a Lost Soul.`, atControl('soul-chooser'), hero),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: SOUL_NOT,
    },
    { id: `${turn}-none-after`, kind: 'say', route, bubbles: [after] },
  ];
}

/**
 * Turn 5, with the Hero the learner borrowed. Barak and Caleb are 13 / 12:
 * Goliath and they would both fall, so Hands Held Up goes on Caleb. Barak and
 * Moses are 15 / 14, and win as they stand.
 */
function borrowed(friend: 'caleb' | 'moses'): Step[] {
  const route = { branch: 't5-friend', id: friend };
  const isCaleb = friend === 'caleb';
  const hero = isCaleb ? caleb : moses;
  return [
    {
      id: `t5-${friend}-together`,
      kind: 'say',
      route,
      bubbles: [
        isCaleb
          ? tim('happy', 'Barak and Caleb add up to 13 / 12 together!', atTotals, caleb)
          : tim('happy', 'Moses just beat you, and now he fights for you! Together with Barak he makes 15 / 14.', atTotals, moses),
        tim('happy', `${hero.name} still belongs to your opponent, but you control him until this battle ends.`, atCard(hero)),
      ],
    },
    {
      id: `t5-${friend}-goliath`,
      kind: 'opponent',
      route,
      bubble: tim('surprised', "They block with Goliath, from their territory. He's 12 / 12.", undefined, goliath),
      actions: [{ type: 'block', character: goliath }],
    },
    {
      id: `t5-${friend}-guards`,
      kind: 'say',
      route,
      bubbles: [
        tim('happy', 'Why not Egyptian Guards? They only withdraw gold Heroes, so Barak would go home.', undefined, guards),
        tim('happy', `But ${hero.name} is white. He'd stay in the battle and beat them by himself.`, undefined, hero),
      ],
    },
    ...(isCaleb ? helpCaleb(route) : []),
    {
      id: `t5-${friend}-win`,
      kind: 'do',
      route,
      bubble: isCaleb
        ? tim('question', "You're 16 / 15 against Goliath's 12 / 12, and they don't have anything to play. Choose Win Battle.", atControl('win-battle'), goliath)
        : tim('question', "You're 15 / 14 against Goliath's 12 / 12, and they don't have anything to play. Choose Win Battle.", atControl('win-battle'), goliath),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
      notThisCard: [
        ...(isCaleb ? [] : [{ card: handsUp, line: "You're winning already, so it isn't your initiative. Choose Win Battle." }]),
        FINISH_SON,
        FINISH_NEW_JERUSALEM,
      ],
    },
    {
      id: `t5-${friend}-soul`,
      kind: 'opponent',
      route,
      bubble: tim('happy', 'Goliath is defeated, and they give up a Lost Soul. Three rescued, two to go!', atZone('land-of-redemption', LEARNER), goliath),
      actions: [
        { type: 'discard', card: goliath },
        { type: 'chooseSoul', soul: widow },
      ],
    },
    {
      id: `t5-${friend}-home`,
      kind: 'say',
      route,
      bubbles: [tim('happy', `The battle's over, so ${hero.name} went back to their territory. You only borrow a Hero for one battle.`, atCard(hero))],
    },
  ];
}

function helpCaleb(route: NonNullable<Step['route']>): Step[] {
  return [
    {
      id: 't5-caleb-tie',
      kind: 'say',
      route,
      bubbles: [
        tim('sad', "Your strength 13 beats Goliath's toughness 12, but his strength 12 beats your toughness 12 too. Everyone would fall.", atTotals, goliath),
        tim('happy', "They played the last card, so it's your initiative. Remember that white enhancement?", atBanner, handsUp),
      ],
    },
    {
      id: 't5-caleb-hands',
      kind: 'do',
      route,
      bubble: tim('question', "Caleb's white and you control him, so he can use it. Play Hands Held Up on Caleb.", atCard(handsUp)),
      allow: { moves: [played(handsUp)] },
      expect: [{ type: 'cardInBattle', card: handsUp, side: LEARNER, on: caleb }],
      notThatOne: [
        'Play Hands Held Up on Caleb: put it into battle with him.',
        'Hands Held Up is in your hand. Put it into battle with Caleb.',
      ],
      notThisCard: [
        ...each("Barak's band only reaches an opponent's Hero, and he's already used it.", boaz, jephthah, ehud, gideon, hannah),
        evilCard(spears),
        evilCard(noStraw),
        BUTLER_ATTACKING,
        FINISH_SON,
        FINISH_NEW_JERUSALEM,
      ],
    },
  ];
}

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const pickingYourFightLesson: Lesson = {
  id: 'picking-your-fight',
  learnerSeat: LEARNER,
  firstSeat: LEARNER,
  seats: [
    { displayName: 'You', deck: LEARNER_DECK, handSize: 8 },
    { displayName: 'Opponent', deck: OPPONENT_DECK, handSize: 8 },
  ],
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
        tim('happy', "Welcome back! It's me, BaboonyTim."),
        tim('happy', "Today is all about picking your fight: who attacks, who blocks, and who shouldn't be in the battle at all."),
        tim('happy', 'The first person to rescue 5 Lost Souls wins. Good luck!'),
      ],
    },

    // --- Turn 1, learner: two brigades, one Hero ------------------------------
    ...toPreparation('t1', "It's your turn first. Go on to Upkeep."),
    {
      id: 't1-boaz',
      kind: 'say',
      bubbles: [
        tim('happy', "Meet Boaz! See the two colors in his corner box? He's gold and purple.", { kind: 'cardPart', card: boaz, part: 'brigade' }),
        tim('happy', 'An enhancement only has to match one of his brigades. So he can use gold ones and purple ones!', { kind: 'cardPart', card: boaz, part: 'brigade' }),
      ],
    },
    {
      id: 't1-to-battle',
      kind: 'do',
      bubble: tim('question', "You can put Characters in your territory, or keep them in your hand. When you're ready, go on to Battle."),
      allow: { moves: down(boaz, jephthah) },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: TO_BATTLE_NOT,
      notThisCard: [
        ...each(NOT_YET, boaz, jephthah),
        ...each(IN_BATTLE, strength, parade, handsUp, spears),
        KEEP_BUTLER,
        KEEP_SON,
      ],
    },
    {
      // Jephthah is a fair try (7 / 4), and gets the reason.
      id: 't1-attack',
      kind: 'do',
      bubble: tim('question', "Let's attack! You hold a gold enhancement and a purple one. Which Hero can use them both?", atBattle, lostBoy),
      allow: { moves: intoBattle(boaz) },
      expect: [inBattle(boaz)],
      notThatOne: ['Attack with the Hero who can use both of your enhancements.', "There's a soul to rescue first. Put Boaz into battle."],
      refusalPreview: boaz,
      notThisCard: [
        { card: jephthah, line: "Jephthah, the Rash is only gold, so he can't use Royal Parade. Pick the Hero with both colors.", preview: jephthah },
        ...each(ATTACK_FIRST, strength, parade, handsUp),
        evilCard(spears),
        BUTLER_ATTACKING,
        KEEP_SON,
      ],
    },
    {
      id: 't1-block',
      kind: 'opponent',
      bubble: tim('surprised', "They block with Philistine Charioteers, from their hand. They're 6 / 8.", undefined, charioteers),
      actions: [{ type: 'block', character: charioteers }],
    },
    {
      id: 't1-numbers',
      kind: 'say',
      bubbles: [tim('sad', "Their strength 6 beats Boaz's toughness 6, and his strength 6 can't beat their toughness 8. You're losing.", atTotals, boaz)],
    },
    {
      // Either enhancement first: both have Boaz winning.
      id: 't1-enhance',
      kind: 'do',
      bubble: tim('question', "That makes it your initiative. Play Strength or Royal Parade on Boaz: he can use either one.", atCards(strength, parade), strength),
      allow: { moves: [played(strength), played(parade)] },
      expect: [{ type: 'anyOf', of: [inBattle(strength), inBattle(parade)] }],
      notThatOne: [
        'Play Strength or Royal Parade on Boaz: put one into battle with him.',
        'Boaz can use gold or purple. Put Strength or Royal Parade into battle with him.',
      ],
      notThisCard: [WHITE_ON_BOAZ, evilCard(spears), { card: jephthah, line: SECOND_HERO }, BUTLER_ATTACKING, KEEP_SON],
    },
    {
      id: 't1-first',
      kind: 'branch',
      routes: [
        { id: 'gold', when: inBattle(strength) },
        { id: 'purple', when: inBattle(parade) },
      ],
    },
    ...secondBrigade('gold'),
    ...secondBrigade('purple'),
    {
      id: 't1-win',
      kind: 'do',
      bubble: tim('question', "Boaz is 13 / 13 against 10 / 10, and they don't have anything left to play. Choose Win Battle!", atControl('win-battle'), boaz),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
      notThisCard: [{ card: handsUp, line: "You're winning, so it isn't your initiative. Choose Win Battle." }, KEEP_SON],
    },
    {
      id: 't1-soul',
      kind: 'opponent',
      bubble: tim('happy', 'Philistine Charioteers are defeated, and they give up a Lost Soul. One rescued, four to go!', atZone('land-of-redemption', LEARNER), charioteers),
      actions: [
        { type: 'discard', card: charioteers },
        { type: 'chooseSoul', soul: lostBoy },
      ],
    },
    {
      id: 't1-end-turn',
      kind: 'do',
      bubble: tim('question', 'A Hero with two brigades gives you more cards to play. Choose End Turn.', atControl('end-turn')),
      allow: { moves: down(jephthah), controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
      notThisCard: [KEEP_BUTLER],
    },

    // --- Turn 2, opponent: withdraw ------------------------------------------
    {
      id: 't2-prepares',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('surprised', "They put three Evil Characters and a Hero in their territory. Goliath's one of them!", atZone('territory', OPPONENT), goliath),
      actions: [
        { type: 'playToTerritory', card: goliath },
        { type: 'playToTerritory', card: governors },
        { type: 'playToTerritory', card: guards },
        { type: 'playToTerritory', card: aaron },
      ],
      waitForNext: 'after',
    },
    {
      id: 't2-attack',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', "Caleb attacks from their hand, and he's 8 / 8. Watch out!", undefined, caleb),
      actions: [{ type: 'attack', hero: caleb }],
    },
    {
      id: 't2-small',
      kind: 'say',
      bubbles: [tim('happy', "Your only blocker is Pharaoh's Butler, a tiny 1 / 2. But a blocker doesn't have to be big if he brings the right card.", undefined, butler)],
    },
    ...block('t2', tim('question', 'Caleb is after one of your Lost Souls. Look at your hand: block him, or choose Battle Lost to let him through.', undefined, caleb)),
    {
      id: 't2-spears',
      kind: 'do',
      route: { branch: 't2-block', id: 'butler' },
      bubble: tim('question', "You're losing, so it's your initiative. Play Egyptian Spears on Pharaoh's Butler.", atCard(spears)),
      allow: { moves: [played(spears)] },
      expect: [inBattle(spears)],
      notThatOne: [
        "Play Egyptian Spears on Pharaoh's Butler: put it into battle with him.",
        "Egyptian Spears is in your hand. Put it into battle with Pharaoh's Butler.",
      ],
      notThisCard: [...each(HEROES_ATTACK, boaz, jephthah), goodCard(handsUp), KEEP_SON],
    },
    {
      // The cost, carried out by the script: their deck, not the learner's.
      id: 't2-spears-cost',
      kind: 'opponent',
      route: { branch: 't2-block', id: 'butler' },
      abilityEffect: true,
      bubble: tim('happy', 'It says: Discard the top card of a deck to withdraw a hero in battle. So we discard from THEIR deck!', atZone('discard', OPPONENT), spears),
      actions: [{ type: 'fromDeck', cards: [topCard], to: 'discard' }],
    },
    {
      id: 't2-special',
      kind: 'say',
      route: { branch: 't2-block', id: 'butler' },
      banner: THEIR_ONE_CHANCE,
      bubbles: [tim('happy', "Caleb's their only Hero in battle, so they get Special Initiative first. They don't have anything to play.", atBanner, caleb)],
    },
    {
      id: 't2-withdraw',
      kind: 'do',
      route: { branch: 't2-block', id: 'butler' },
      banner: THEIR_ONE_CHANCE,
      leavesBattleByAbility: [caleb],
      bubble: tim('question', 'Withdrawing means leaving the battle and going home. Put Caleb back in their territory.', atCard(caleb)),
      allow: { moves: [{ card: caleb, from: theirBattleSide, to: theirTerritory }] },
      expect: [{ type: 'cardInZone', card: caleb, zone: 'territory', seat: OPPONENT }],
      notThatOne: [
        "A withdrawn Hero goes to his own side. Put Caleb in your opponent's territory.",
        "Take Caleb out of the battle and put him in your opponent's territory.",
      ],
      notThisCard: [{ card: butler, line: 'Egyptian Spears withdraws a Hero. Put Caleb back in their territory.', preview: caleb }, KEEP_SON],
    },
    {
      id: 't2-over',
      kind: 'opponent',
      route: { branch: 't2-block', id: 'butler' },
      bubble: tim('happy', "No Hero left in battle, so nobody's rescued. A tiny 1 / 2 just stopped an 8 / 8!", undefined, butler),
      actions: [{ type: 'concedeBattle', as: 'attacker' }],
    },
    {
      id: 't2-withdrawn',
      kind: 'say',
      route: { branch: 't2-block', id: 'butler' },
      bubbles: [tim('happy', "Caleb isn't defeated, though. He's safe in their territory, and he can attack again.", atCard(caleb))],
    },
    ...letThrough('t2', caleb, tim('sad', "Pharaoh's Butler could've blocked, and Egyptian Spears could've sent Caleb home. Oh well, next time!", undefined, spears)),
    {
      id: 't2-end',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 3, learner: choose the blocker ----------------------------------
    {
      id: 't3-start',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(ehud, noStraw, gideon)), dim: false },
        { ...tim('sad', "They've got Goliath waiting in their territory now. Whoever attacks, he'll probably block.", atCard(goliath)), dim: false },
        { ...tim('happy', `Unless we choose! Ehud, the Benjamite says: ${EHUD.ability}`, atCard(ehud)), dim: false },
      ],
    },
    ...toPreparation('t3', 'Go on to Upkeep.'),
    {
      id: 't3-to-battle',
      kind: 'do',
      bubble: tim('question', 'Put characters in your territory if you like, then go on to Battle.'),
      allow: { moves: down(ehud, gideon, jephthah, butler) },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: TO_BATTLE_NOT,
      notThisCard: [
        ...each(NOT_YET, ehud, boaz, jephthah, gideon),
        ...each(IN_BATTLE, noStraw, spears, handsUp),
        KEEP_SON,
      ],
    },
    {
      id: 't3-attack',
      kind: 'do',
      bubble: tim('question', "Let's attack! Send in the Hero who chooses his own fight.", atBattle, shepherds),
      allow: { moves: intoBattle(ehud) },
      expect: [inBattle(ehud)],
      notThatOne: ['Attack with Ehud, the Benjamite.', 'Put Ehud, the Benjamite into battle: he chooses who blocks him.'],
      refusalPreview: ehud,
      notThisCard: [
        ...[boaz, jephthah, gideon].map((card) => ({
          card,
          line: "They'd choose who blocks him, and Goliath is waiting. Attack with the Hero who chooses.",
          preview: goliath,
        })),
        ...each(ATTACK_FIRST, handsUp),
        evilCard(noStraw),
        evilCard(spears),
        BUTLER_ATTACKING,
        KEEP_SON,
      ],
    },
    {
      // The choice, and where the trap's rewind comes back to. Governors are
      // right, Guards are the trap, Goliath is refused with the numbers.
      id: 't3-choose',
      kind: 'do',
      bubble: tim('question', "Ehud's 8 / 5. Read their three Evil Characters, then put the one you want to fight into battle.", atCards(goliath, governors, guards), ehud),
      allow: {
        moves: [governors, guards].map((card) => ({ card, from: theirTerritory, to: theirBattleSide })),
      },
      expect: [{ type: 'anyOf', of: [inBattle(governors, OPPONENT), inBattle(guards, OPPONENT)] }],
      notThatOne: [
        "Choose one of the Evil Characters in your opponent's territory, and put them into battle.",
        'Ehud chooses who blocks him. Pick an Evil Character from their territory.',
      ],
      notThisCard: [
        { card: goliath, line: "Not Goliath! Ehud's strength 8 can't beat his toughness 12.", preview: goliath },
        ...each("That's a Hero. Ehud chooses an Evil Character.", caleb, aaron),
        { card: butler, line: "That's your own Evil Character. Ehud chooses one of theirs." },
        ...each(SECOND_HERO, boaz, jephthah, gideon),
        evilCard(noStraw),
        evilCard(spears),
        { card: handsUp, line: 'Hands Held Up is white, and Ehud is gold.', preview: handsUp },
        KEEP_SON,
      ],
    },
    {
      id: 't3-blocker',
      kind: 'branch',
      routes: [
        { id: 'guards', when: inBattle(guards, OPPONENT) },
        { id: 'governors', when: inBattle(governors, OPPONENT) },
      ],
    },
    // The trap. The battle stays open: Ehud leaves it, and the rewind brings
    // him back and sends Egyptian Guards home.
    {
      id: 't3-guards-read',
      kind: 'say',
      route: { branch: 't3-blocker', id: 'guards' },
      bubbles: [tim('surprised', `Uh oh. Egyptian Guards say: ${EGYPTIAN_GUARDS.ability}`, atCard(guards))],
    },
    {
      id: 't3-guards-special',
      kind: 'say',
      route: { branch: 't3-blocker', id: 'guards' },
      banner: ONE_CHANCE,
      bubbles: [tim('sad', "Ehud's gold, and he's your only Hero in battle. You get Special Initiative, but you don't have a card to stop it.", atBanner, ehud)],
    },
    {
      id: 't3-guards-withdraw',
      kind: 'opponent',
      route: { branch: 't3-blocker', id: 'guards' },
      abilityEffect: true,
      leavesBattleByAbility: [ehud],
      bubble: tim('sad', 'So Ehud goes home without a fight, and nobody would be rescued.', atCard(ehud)),
      actions: [{ type: 'moveCard', card: ehud, to: myTerritory }],
    },
    {
      id: 't3-guards-why',
      kind: 'say',
      route: { branch: 't3-blocker', id: 'guards' },
      bubbles: [
        tim('happy', "Ehud's strength 8 would've beaten toughness 5 easily. But always read the ability before the numbers!", undefined, guards),
        tim('happy', "Let's take that back. Ehud returns to the battle, and you choose again."),
      ],
    },
    { id: 't3-guards-back', kind: 'rewind', route: { branch: 't3-blocker', id: 'guards' }, to: 't3-choose' },
    {
      id: 't3-win',
      kind: 'do',
      bubble: tim('question', "Great choice! Philistine Governors are only 2 / 4, and they don't have anything to play. Choose Win Battle.", atControl('win-battle'), governors),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
      notThisCard: [KEEP_SON],
    },
    {
      id: 't3-soul',
      kind: 'opponent',
      bubble: tim('happy', 'Philistine Governors are defeated, and Goliath never got to fight. Two rescued, three to go!', atZone('land-of-redemption', LEARNER), governors),
      actions: [
        { type: 'discard', card: governors },
        { type: 'chooseSoul', soul: shepherds },
      ],
    },
    {
      id: 't3-end-turn',
      kind: 'do',
      bubble: tim('question', "There's nothing else to do this turn. Choose End Turn.", atControl('end-turn')),
      allow: { moves: down(gideon, jephthah, butler), controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 4, opponent: topdeck ---------------------------------------------
    {
      id: 't4-souls',
      kind: 'say',
      bubbles: [tim('happy', 'Their turn. They drew two more Lost Souls, so now there are three for you to rescue.', atZone('land-of-bondage', OPPONENT))],
    },
    {
      id: 't4-attack',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', "Moses attacks from their hand, and he's 10 / 10. Watch out!", undefined, moses),
      actions: [{ type: 'attack', hero: moses }],
    },
    ...block('t4', tim('question', "Can Pharaoh's Butler stop this one too? Block Moses, or choose Battle Lost to let him through.", undefined, moses)),
    {
      id: 't4-no-straw',
      kind: 'do',
      route: { branch: 't4-block', id: 'butler' },
      bubble: tim('question', `No Straw! says: ${NO_STRAW.ability} Play it on Pharaoh's Butler.`, atCard(noStraw)),
      allow: { moves: [played(noStraw)] },
      expect: [inBattle(noStraw)],
      notThatOne: [
        "Play No Straw! on Pharaoh's Butler: put it into battle with him.",
        "No Straw! is in your hand. Put it into battle with Pharaoh's Butler.",
      ],
      notThisCard: [
        // Still in hand only if nobody blocked on turn 2.
        { card: spears, line: "Egyptian Spears would send Moses home, ready to attack again. No Straw! costs them more.", preview: spears },
        ...each(HEROES_ATTACK, boaz, jephthah, ehud, gideon),
        goodCard(handsUp),
        KEEP_SON,
      ],
    },
    {
      id: 't4-special',
      kind: 'say',
      route: { branch: 't4-block', id: 'butler' },
      banner: THEIR_ONE_CHANCE,
      bubbles: [tim('happy', "Moses is their only Hero in battle, so they get Special Initiative. They don't have anything to play.", atBanner, moses)],
    },
    {
      id: 't4-topdeck',
      kind: 'do',
      route: { branch: 't4-block', id: 'butler' },
      banner: THEIR_ONE_CHANCE,
      leavesBattleByAbility: [moses],
      bubble: { ...tim('question', 'Topdecking means putting a card on top of its deck. Open the menu on Moses and choose Top of Deck.', atCard(moses)), hint: 'card-menu' },
      allow: { menu: [{ card: moses, from: theirBattleSide, item: 'top-of-deck' }] },
      expect: [{ type: 'cardInZone', card: moses, zone: 'deck', seat: OPPONENT }],
      notThatOne: [
        'Put Moses on top of their deck, from his menu.',
        'Moses is still in battle. Open his menu and choose Top of Deck.',
      ],
      notThisCard: [{ card: butler, line: 'No Straw! topdecks Heroes. Put Moses on top of their deck, from his menu.', preview: moses }, KEEP_SON],
    },
    {
      id: 't4-over',
      kind: 'opponent',
      route: { branch: 't4-block', id: 'butler' },
      bubble: tim('happy', "No Hero left in battle, so nobody's rescued. Pharaoh's Butler stopped Moses!", undefined, butler),
      actions: [{ type: 'concedeBattle', as: 'attacker' }],
    },
    {
      id: 't4-compare',
      kind: 'say',
      route: { branch: 't4-block', id: 'butler' },
      bubbles: [
        tim('happy', 'A withdrawn Hero can attack again next turn. A topdecked Hero has to be drawn all over again.', atZone('deck', OPPONENT)),
        tim('happy', "So their next draw brings Moses back, instead of a new card. That's a real cost!", atZone('deck', OPPONENT), moses),
      ],
    },
    ...letThrough('t4', moses, tim('sad', "Pharaoh's Butler and No Straw! could've put Moses back on top of their deck. Keep it in mind for next time!", undefined, noStraw)),
    {
      id: 't4-end',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 5, learner: borrow their Hero, then two Dominants ---------------
    {
      id: 't5-start',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(barak, newJerusalem, hannah)), dim: false },
        { ...tim('happy', 'You can win this turn! One soul in battle, one with Son of God, and one with New Jerusalem.', atZone('land-of-bondage', OPPONENT), sonOfGod), dim: false },
        { ...tim('sad', "But Goliath can block now, and he's 12 / 12. None of your Heroes can beat him alone.", atCard(goliath)), dim: false },
        { ...tim('happy', `So let's get help. Barak says: ${BARAK.ability}`, atCard(barak)), dim: false },
      ],
    },
    ...toPreparation('t5', 'Go on to Upkeep.'),
    {
      id: 't5-to-battle',
      kind: 'do',
      bubble: tim('question', 'Put characters in your territory if you like, then go on to Battle.'),
      allow: { moves: down(barak, hannah, gideon, jephthah, butler) },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: TO_BATTLE_NOT,
      notThisCard: [
        ...each(NOT_YET, barak, boaz, jephthah, ehud, gideon, hannah),
        ...each(IN_BATTLE, handsUp, spears, noStraw),
        KEEP_SON,
        KEEP_NEW_JERUSALEM,
      ],
    },
    {
      id: 't5-attack',
      kind: 'do',
      bubble: tim('question', "Let's attack! Send in the Hero who can bring one of theirs along.", atBattle, widow),
      allow: { moves: intoBattle(barak) },
      expect: [inBattle(barak)],
      notThatOne: ['Attack with Barak.', 'Put Barak into battle: he can band to one of their Heroes.'],
      refusalPreview: barak,
      notThisCard: [
        { card: ehud, line: "Ehud could still pick Egyptian Guards or Goliath, but he'd lose to either. Attack with Barak.", preview: ehud },
        ...[boaz, jephthah, gideon, hannah].map((card) => ({
          card, line: "Goliath's 12 / 12, and nobody can help that Hero. Attack with the one who can band.", preview: goliath,
        })),
        ...each(ATTACK_FIRST, handsUp),
        evilCard(noStraw),
        evilCard(spears),
        BUTLER_ATTACKING,
        KEEP_SON,
        KEEP_NEW_JERUSALEM,
      ],
    },
    {
      // Caleb, or Moses if he got through on turn 4 and went home to their
      // territory. The gate offers only the ones who are there.
      id: 't5-band',
      kind: 'do',
      bubble: tim('question', "Now the fun part! Pick one of the Heroes in THEIR territory, and put him in battle on your side.", atZone('territory', OPPONENT), barak),
      allow: { moves: [caleb, moses].map((card) => ({ card, from: theirTerritory, to: myBattleSide })) },
      expect: [{ type: 'anyOf', of: [inBattle(caleb), inBattle(moses)] }],
      notThatOne: [
        "Barak bands to an opponent's Hero. Put one of theirs into battle, beside Barak.",
        'Look for a strong Hero in their territory, and put him on your side of the battle.',
      ],
      refusalPreview: barak,
      notThisCard: [
        { card: aaron, line: "Aaron only makes you 11 / 9, and Goliath's 12 / 12. Borrow someone bigger!", preview: aaron },
        ...each("That's an Evil Character. Barak bands to a Hero.", goliath, guards),
        ...each("That's your own Hero. Barak bands to an opponent's Hero, so look in their territory.", boaz, jephthah, ehud, gideon, hannah),
        { card: handsUp, line: 'Hands Held Up is white, and Barak is gold. Who do you know that is white?', preview: handsUp },
        evilCard(noStraw),
        evilCard(spears),
        BUTLER_ATTACKING,
        FINISH_SON,
        FINISH_NEW_JERUSALEM,
      ],
    },
    {
      id: 't5-friend',
      kind: 'branch',
      routes: [
        { id: 'caleb', when: inBattle(caleb) },
        { id: 'moses', when: inBattle(moses) },
      ],
    },
    ...borrowed('caleb'),
    ...borrowed('moses'),
    {
      // The soul given up moved the table on to Discard: both Dominants are played in that one phase.
      id: 't5-son-of-god',
      kind: 'do',
      bubble: tim('question', "Now let's play Son of God: Negate and rescue a Lost Soul. Put it in your territory.", atCard(sonOfGod)),
      allow: { moves: [{ card: sonOfGod, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: sonOfGod, zone: 'territory', seat: LEARNER }],
      notThatOne: ['Play Son of God by putting it in your territory.', 'Son of God is in your hand. Put it in your territory.'],
      notThisCard: [{ card: newJerusalem, line: "New Jerusalem copies a Dominant you've already played. Son of God goes first.", preview: newJerusalem }],
    },
    {
      // Either of the two left: New Jerusalem takes the other.
      id: 't5-rescue',
      kind: 'do',
      bubble: { ...tim('question', 'Rescue either of their Lost Souls, from its menu or by moving it.', atCards(shutDoor, prisoner)), hint: 'card-menu' },
      allow: {
        moves: [shutDoor, prisoner].map((card) => ({ card, from: theirBondage, to: myRedemption })),
        menu: [shutDoor, prisoner].map((card) => ({ card, from: theirBondage, item: 'rescue' as const })),
      },
      expect: [{ type: 'souls', seat: LEARNER, count: 4 }],
      notThatOne: [
        'Rescue one of their Lost Souls from its menu, or move it to your Land of Redemption.',
        'The soul goes in your Land of Redemption, with your other three. Use its menu or move it.',
      ],
    },
    {
      id: 't5-son-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Four rescued! Son of God goes to your discard pile.', undefined, sonOfGod),
      actions: [{ type: 'moveCard', card: sonOfGod, to: myDiscard }],
    },
    {
      id: 't5-new-jerusalem',
      kind: 'do',
      bubble: tim('question', 'New Jerusalem says: Copy the last good Dominant played during this phase. Play it: put it in your territory.', atCard(newJerusalem)),
      allow: { moves: [{ card: newJerusalem, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: newJerusalem, zone: 'territory', seat: LEARNER }],
      notThatOne: ['Play New Jerusalem by putting it in your territory.', 'New Jerusalem is in your hand. Put it in your territory.'],
    },
    {
      id: 't5-rescue-last',
      kind: 'do',
      bubble: {
        ...tim('question', 'New Jerusalem copies Son of God, so rescue their last Lost Soul. Use its menu, or move it.', atZone('land-of-bondage', OPPONENT), newJerusalem),
        hint: 'card-menu',
      },
      allow: {
        moves: [shutDoor, prisoner].map((card) => ({ card, from: theirBondage, to: myRedemption })),
        menu: [shutDoor, prisoner].map((card) => ({ card, from: theirBondage, item: 'rescue' as const })),
      },
      expect: [{ type: 'souls', seat: LEARNER, count: 5 }],
      notThatOne: [
        'Rescue their last Lost Soul from its menu, or move it to your Land of Redemption.',
        'The soul goes in your Land of Redemption, with your other four. Use its menu or move it.',
      ],
    },
    {
      id: 't5-new-jerusalem-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Five rescued! New Jerusalem goes to your discard pile too.', undefined, newJerusalem),
      actions: [{ type: 'moveCard', card: newJerusalem, to: myDiscard }],
    },
    {
      id: 'outro',
      kind: 'say',
      bubbles: [
        tim('happy', "That's the game! You picked your fights, and you even won one with their own Hero.", atZone('land-of-redemption', LEARNER)),
        tim('happy', "The biggest numbers don't always win. It's all about who's in the battle. Good game!"),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Five Lost Souls rescued. You won again!'),
      learned: ['Two brigades', 'Withdraw', 'Choosing the blocker', 'Topdeck', "Banding to an opponent's Hero"],
      note: 'In a real game, your opponent may hold cards that negate abilities like these.',
    },
  ],
};
