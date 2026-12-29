// The sixth lesson: Protect. The first intermediate lesson: the learner runs
// their own phases and makes more of the choices. A whole game to four Lost
// Souls, the last taken by Son of God. Both decks in dealt order, eight-card
// opening hands, the steps, and everything BaboonyTim says. Design, approved
// by the site owner and signed off by a rules reviewer and a common-sense
// reviewer: docs/superpowers/specs/2026-12-02-learn-lesson-6-design.md.
//
// His lines follow the earlier lessons' rules (one or two short sentences,
// the outcome and never the gesture, both numbers in every comparison, a card
// shown in the preview whenever a line names one), and the site owner's rule
// from his 2026-12-02 review of lessons 4 and 5: BaboonyTim talks the way you
// would to a friend across the table, and says nothing the learner can't use
// right then.
//
// How the learner's choices are handled (the spec, "How choices work"):
//   - Guided: one move, as in lessons 1 to 5 (the first phase moves, the band).
//   - Choice: several moves count, and the script goes the same way after any
//     of them (the attacker, from hand or territory).
//   - Route: a `branch` step picks a few steps by what is on the table, and the
//     script carries on after them (the blocks on turns 2 and 4, the ways
//     past protection on turn 5). Steps after a branch run on every route, so
//     every outcome with steps of its own is a route.
//   - Catch: a route that ends in a `rewind` to the choice. Turn 1's Royal
//     Parade lands, BaboonyTim says why it adds nothing against Pharaoh, and
//     only it goes back to the hand, with the battle still open.
//   - Trap: the same, where the bad move costs something. Turn 3's Royal
//     Parade first lets Make Bricks take the Hero; the table goes back.
//
// The game, turn by turn (the learner's souls / the opponent's):
//   1  learner   Joab or Sibbechai attacks; Pharaoh, Hard Hearted blocks. He
//                is protected from lone heroes, so Loyalty of Jonathan bands
//                the other in, and the two win.                          1 / 0
//   2  opponent  Caleb (8 / 8) attacks. Prison Keepers (6 / 12) holds him; the
//                Roman Spearman (5 / 5), or no block, costs a soul.      1 / 0-1
//   3  learner   The Egyptian Charioteers block. Bravery of David first
//                protects the Hero from harm, then Royal Parade wins. Royal
//                Parade first is the trap: Make Bricks underdecks him.   2 / 0-1
//   4  opponent  Moses attacks alone. Herod Archelaus, protected from lone
//                heroes, holds; Herod Agrippa, either blocker, or no block,
//                costs a soul.                                           2 / 0-2
//   5  learner   The Philistine Charioteers carry Ishbibenob's Sword, so in
//                battle they're protected from harm. Five Smooth Stones on
//                Joab or Sibbechai discards them regardless, or Gideon with
//                Strength, gold on gold, beats them by the numbers. Their
//                negate is negated by Sling. Son of God takes the fourth. 4 / 0-2
//
// The rules, checked against the official rules (REG 11.1, page numbers as
// printed on the pages):
//   - Against a card protected from it, a character's strength counts as
//     zero, and so does an enhancement it uses (Immune and Protect, p. 52).
//     Protection from harm stops abilities, not strength. The REG treats
//     immune as the same thing, but no Beginnings card or line says immune
//     or ignore: only protect and withdraw (Tim, 2026-12-02).
//   - Alone: no other character on the same side of the battle (p. 92). Once
//     a second Hero bands in, neither is alone. A band can bring a Hero in
//     from the hand or the territory (Band, p. 27).
//   - Harm: an ability on a card of the opposite alignment, or on a neutral
//     card an opponent controls, targeting a card (p. 109). No neutral card
//     does that here, so BaboonyTim only speaks of good and evil. Make
//     Bricks on a Hero, Five Smooth Stones on the Charioteers, and Christian
//     Martyr (an evil Dominant) are harm.
//   - "Cannot be prevented" is a modifier, not a protect (Immune and Protect,
//     Clarifications, p. 53): it gets past a prevent, not past protection.
//   - "Regardless of protect abilities" targets a protected card (p. 23).
//   - Special Initiative: when an ability is removing a player's last
//     character from battle, that player may play only an enhancement that
//     interrupts or negates, and no Dominant (p. 122).
//   - Initiative goes to the side that is losing; in a stalemate or a mutual
//     destruction, to the side that did not play last, who passes it back if
//     they play nothing (p. 111). So Royal Parade then the band would still
//     win, and the catch line doesn't deny it.
//   - A weapon may be given to a warrior in Preparation, and goes into battle
//     with him (Weapon, p. 128; Equip, p. 44; Used By, p. 127).
//   - A turn runs Draw, Upkeep, Preparation, Battle, Discard, and only goes
//     forward (Turn, p. 125). The table moves Battle to Discard by itself
//     once a battle ends.
//   - A tie defeats: strength equal to toughness is enough (p. 112).
//   - An enhancement goes only on a character of a matching brigade; Sling,
//     gold and purple, goes on either.
//
// Abilities are not carried out by the table, and it knows nothing of
// protection. BaboonyTim's lines carry them, and so does the banner over the
// battle wherever the table's own line, worked out from the numbers alone,
// would be wrong (Pharaoh and Herod Archelaus against a lone Hero, Special
// Initiative, a pass, Five Smooth Stones being carried out).

import {
  LINE_ICONS,
  type Bubble,
  type CardRef,
  type DoStep,
  type Lesson,
  type LessonCard,
  type LessonControl,
  type LessonTarget,
  type LessonZone,
  type Mood,
  type Seat,
  type Step,
} from '../types';
import {
  AARON,
  AHOLIAB,
  BENAIAH,
  BEZALEL,
  BRAVERY_OF_DAVID,
  CALEB,
  CHRISTIAN_MARTYR,
  EGYPTIAN_CHARIOTEERS,
  ELEAZAR,
  FIVE_SMOOTH_STONES,
  GIDEON,
  GRAY_BLOCKER_BIG,
  GRAY_BLOCKER_SMALL,
  HANDS_HELD_UP,
  HEROD_AGRIPPA,
  HEROD_ARCHELAUS,
  HUSHAI,
  ISHBIBENOBS_SWORD,
  JOAB,
  JOCHEBED,
  JOSHUA,
  LOST_SOUL_CAPTIVE,
  LOST_SOUL_LOST_BOY,
  LOST_SOUL_PRISONER,
  LOST_SOUL_SHEPHERDS,
  LOST_SOUL_SHUT_DOOR,
  LOST_SOUL_WIDOW,
  LOYALTY_OF_JONATHAN,
  MAKE_BRICKS,
  MIRIAM,
  MOSES,
  PHARAOH,
  PHILISTINE_CHARIOTEERS,
  ROYAL_PARADE,
  SIBBECHAI,
  SLING,
  SON_OF_GOD_NEGATE,
  STRENGTH,
  THE_ARK_IS_TAKEN,
  ZIPPORAH,
} from '../cards';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;

// ---------------------------------------------------------------------------
// The decks, top card first
// ---------------------------------------------------------------------------
// The deal is not shuffled. Lost Souls drawn on the way to a hand go to the
// Land of Bondage and are replaced. After the deal every line is one turn's
// draw of three cards (a soul among them is extra). There is no draw on the
// first turn. Both decks are laid out for the whole game, turns 3 to 5
// included.
//
// What each hand holds is what makes BaboonyTim's lines true, and the
// whole-script test checks each of these on every route:
//   - Every turn: neither seat holds a Dominant but the learner's Son of God.
//   - Turn 1: Pharaoh, Hard Hearted is the opponent's only Evil Character,
//     and it holds no evil enhancement. Its territory is empty.
//   - Turn 2: Caleb is the biggest Hero it has, in hand or territory, and
//     with Hands Held Up he is 11, short of Prison Keepers' toughness 12.
//     Moses (10, and 13 with Hands Held Up) comes in the turn 4 draw.
//   - Turn 3: the Egyptian Charioteers are its only Evil Character, and Make
//     Bricks its only evil enhancement that matches them; it held both since
//     turn 2. The Ark Is Taken came with them, held for turn 5: it is black,
//     so it can't go on the pale green Egyptian Charioteers.
//   - The learner never holds Sling before turn 5: on turn 3 it would answer
//     Make Bricks in Special Initiative and spoil the trap.
//   - Turn 4: the Philistine Charioteers and Ishbibenob's Sword come in its
//     draw, with Moses; none of its Heroes can band.
//   - Its Land of Bondage holds a soul at the start of turns 1 and 3, and two
//     at the start of turn 5. Christian Martyr is never drawn: turn 3 shows
//     it in the preview.
//   - The learner's Land of Bondage holds two souls, one for each of the
//     opponent's turns that may cost one.
//   - Hands are eight or fewer at the end of each turn, both seats.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand. Strength
  // is gold and waits in hand all game: no purple Hero can use it (Tim, 12/03),
  // until Gideon comes on turn 5.
  LOST_SOUL_PRISONER, LOST_SOUL_CAPTIVE,
  JOAB, SIBBECHAI, LOYALTY_OF_JONATHAN, ROYAL_PARADE, GRAY_BLOCKER_BIG, GRAY_BLOCKER_SMALL, SON_OF_GOD_NEGATE, STRENGTH,
  // Turn 3: protection from harm, and two Herods for turn 4's block.
  BRAVERY_OF_DAVID, HEROD_ARCHELAUS, HEROD_AGRIPPA,
  // Turn 5: Gideon for Strength and Five Smooth Stones for a purple Hero, the
  // two ways past the Charioteers' protection, and Sling for the negate war.
  GIDEON, FIVE_SMOOTH_STONES, SLING,
  // Never drawn. They keep the deck from running out.
  HUSHAI, ELEAZAR, BENAIAH,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal: their first soul, Pharaoh, Caleb and Hands Held Up, and White
  // Heroes to put in their territory.
  LOST_SOUL_LOST_BOY,
  PHARAOH, CALEB, HANDS_HELD_UP, AARON, BEZALEL, MIRIAM, AHOLIAB, JOCHEBED,
  // Turn 2: the Egyptian Charioteers and Make Bricks, held for turn 3, and
  // The Ark Is Taken, held for turn 5's negate war.
  EGYPTIAN_CHARIOTEERS, LOST_SOUL_SHEPHERDS, MAKE_BRICKS, THE_ARK_IS_TAKEN,
  // Turn 4: two souls for turn 5, Moses, and the black Charioteers with their Sword.
  LOST_SOUL_WIDOW, MOSES, LOST_SOUL_SHUT_DOOR, PHILISTINE_CHARIOTEERS, ISHBIBENOBS_SWORD,
  // Never drawn. Christian Martyr is shown in the preview on turn 3.
  CHRISTIAN_MARTYR, JOSHUA, ZIPPORAH,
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

// The icons printed on a good enhancement, an evil one and an evil Dominant,
// drawn in the line where each card is first named.
const GOOD_ENH = LINE_ICONS.goodEnhancement.char;
const EVIL_ENH = LINE_ICONS.evilEnhancement.char;
const EVIL_DOM = LINE_ICONS.evilDominant.char;

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myDiscard = { zone: 'discard', seat: LEARNER } as const;
const myRedemption = { zone: 'land-of-redemption', seat: LEARNER } as const;
const theirBattleSide = { zone: 'battle', seat: OPPONENT } as const;
const theirDiscard = { zone: 'discard', seat: OPPONENT } as const;
const theirBondage = { zone: 'land-of-bondage', seat: OPPONENT } as const;

const joab = mine(JOAB);
const sibbechai = mine(SIBBECHAI);
const gideon = mine(GIDEON);
const loyalty = mine(LOYALTY_OF_JONATHAN);
const royalParade = mine(ROYAL_PARADE);
const bravery = mine(BRAVERY_OF_DAVID);
const stones = mine(FIVE_SMOOTH_STONES);
const strength = mine(STRENGTH);
const bigBlocker = mine(GRAY_BLOCKER_BIG);
const smallBlocker = mine(GRAY_BLOCKER_SMALL);
const archelaus = mine(HEROD_ARCHELAUS);
const agrippa = mine(HEROD_AGRIPPA);
const sonOfGod = mine(SON_OF_GOD_NEGATE);
const sling = mine(SLING);

const pharaoh = theirs(PHARAOH);
const caleb = theirs(CALEB);
const moses = theirs(MOSES);
const handsHeldUp = theirs(HANDS_HELD_UP);
const egyptianCharioteers = theirs(EGYPTIAN_CHARIOTEERS);
const makeBricks = theirs(MAKE_BRICKS);
const philistineCharioteers = theirs(PHILISTINE_CHARIOTEERS);
const sword = theirs(ISHBIBENOBS_SWORD);
const ark = theirs(THE_ARK_IS_TAKEN);
const christianMartyr = theirs(CHRISTIAN_MARTYR);
const lostBoy = theirs(LOST_SOUL_LOST_BOY);
const shepherds = theirs(LOST_SOUL_SHEPHERDS);
const widow = theirs(LOST_SOUL_WIDOW);
const shutDoor = theirs(LOST_SOUL_SHUT_DOOR);
const aaron = theirs(AARON);
const bezalel = theirs(BEZALEL);

const inBattle = (card: CardRef) => ({ type: 'cardInBattle', card, side: LEARNER }) as const;
const not = <E>(of: E) => ({ type: 'not', of }) as const;
/** Each Hero, from the hand or the territory, into battle. */
const intoBattle = (...heroes: CardRef[]) => heroes.flatMap((card) => [
  { card, from: myHand, to: myBattleSide },
  { card, from: myTerritory, to: myBattleSide },
]);
/** Either 6 / 6. */
const heroesIntoBattle = intoBattle(joab, sibbechai);
/** An enhancement from the hand, played on the Hero in battle. */
const played = (card: CardRef) => ({ card, from: myHand, to: myBattleSide });

// The table works the banner over a battle out from the numbers alone. It
// knows nothing of protection (against Pharaoh, or Herod Archelaus, a lone
// Hero's strength counts as zero), of Special Initiative, of a pass, or of an
// ability being carried out, so in those places the banner says what holds.
// About 30 characters fit between the cards on a phone.
const PROTECTED_BANNER = 'Protected from lone heroes';
const ONE_CHANCE = 'Special Initiative: You';
const THEIR_ONE_CHANCE = 'Special Initiative: Opponent';
const THEY_PASSED = 'Initiative: You (they passed)';
const STONES_CHOOSE = 'Five Smooth Stones: you choose';

// The refusals the spec asks for, each said where it can come up.
const KEEP_SON = { card: sonOfGod, line: 'Keep Son of God for your winning soul.' };
const HEROES_ATTACK = 'Heroes attack. Evil Characters block.';
// Evil Characters stay in hand on the learner's turns (lesson 5's reason,
// one card at a time). Prison Keepers are a crowd.
const KEEP_HIM = "Keep him in your hand, where they can't see him coming.";
const KEEP_THEM = "Keep them in your hand, where your opponent can't see them coming.";
const IN_BATTLE = 'Enhancements are played in battle.';
// A Hero sent into battle while the learner is still in Preparation.
const NOT_YET = 'Attacks happen in the Battle Phase, so go on to Battle first.';
const ATTACK_FIRST = 'Attack with a Hero first, then play enhancements on him.';
const SECOND_HERO = 'A second Hero needs a band ability to join. Read your cards.';
const NO_GOOD_ENHANCEMENT = { card: royalParade, line: "An Evil Character can't use a good enhancement." };
const secondBlocker = (card: CardRef) => ({ card, line: 'A second blocker needs a band ability to join.' });
const SECOND_BLOCKER = secondBlocker(bigBlocker);
// Strength is in hand from the deal. It's gold, and every Hero before turn 5
// is purple, so a matching brigade is the reason it waits (Tim, 12/03). On a
// gray blocker it's a good enhancement on an Evil Character.
const STRENGTH_ON_A_BLOCKER = { card: strength, line: "An Evil Character can't use a good enhancement." };
const MATCHING_BRIGADE = 'You can only play enhancements on characters that have a matching brigade.';
const STRENGTH_GOLD = { card: strength, line: `${MATCHING_BRIGADE} Strength is gold, and your Heroes are purple.`, preview: strength };
// Turn 5, with a Hero in battle: Strength on a purple Hero, a purple card on Gideon.
const STRENGTH_FOR_GIDEON = { card: strength, line: `${MATCHING_BRIGADE} Strength is gold, so only Gideon can use it.`, preview: strength };
const notOnGideon = (card: CardRef, name: string) => ({ card, line: `${MATCHING_BRIGADE} ${name} is purple, and Gideon is gold.`, preview: card });
// Sling before the war it is for. Played first it could discard their Sword
// (an evil enhancement, p. 128) and their protection with it, but The Ark Is
// Taken would then take Sling and bring the Sword back (p. 58); kept, it
// answers their card. The line grants the Sword and gives the reason to wait
// (the common-sense review, 12/03).
const SLING_WAIT = { card: sling, line: 'Sling could discard their weapon now, but keep it: if they play an evil enhancement, Sling can answer it.', preview: sling };
// Royal Parade is still in hand on turn 5 only after turn 3's mutual
// destruction. On Joab or Sibbechai it's 9 / 9 against 9 / 10: short.
const PARADE_SHORT = { card: royalParade, line: 'Royal Parade makes your strength 9, short of their toughness 10. Try Five Smooth Stones.', preview: royalParade };
// Royal Parade, tried while their negate stands.
const ANSWER_THEIRS = 'This time, answer The Ark Is Taken first: negate it with Sling.';

/**
 * Turn 5, either way of the negate war: the learner is losing, so the
 * initiative is theirs, and Sling, gold and purple, negates The Ark Is Taken
 * on either Hero and discards it. Their protection is on the Charioteers, not
 * on their enhancement (p. 53). One step on each route, so each route's steps
 * follow its branch.
 */
const negateTheirs = (id: string, route: 'purple' | 'gideon'): DoStep => ({
  id,
  kind: 'do',
  route: { branch: 't5-hero', id: route },
  bubble: tim('question', `Sling ${GOOD_ENH} says: Negate and discard an Evil Enhancement. Play it to negate The Ark Is Taken.`, atCard(sling)),
  allow: { moves: [played(sling)] },
  expect: [inBattle(sling)],
  notThatOne: [
    'Play Sling on your Hero: put it into battle with him.',
    'Sling is in your hand. Put it into battle to negate The Ark Is Taken.',
  ],
  notThisCard: [
    ...(route === 'purple'
      ? [STRENGTH_FOR_GIDEON, { card: royalParade, line: ANSWER_THEIRS }]
      : [notOnGideon(stones, 'Five Smooth Stones'), notOnGideon(royalParade, 'Royal Parade')]),
    { card: joab, line: SECOND_HERO },
    { card: sibbechai, line: SECOND_HERO },
    { card: gideon, line: SECOND_HERO },
    KEEP_SON,
  ],
});
// Never "held him" (Tim, 12/03): say what the block could have done.
const HELD_BY_THE_BIG_ONE = "Prison Keepers could have potentially blocked Caleb if they didn't have any enhancements to play.";
// Tim's words (12/03).
const HELD_BY_ARCHELAUS = 'Herod Archelaus could have potentially blocked him because Moses was a lone hero and Herod Archelaus is protected from lone heroes.';
const THEY_END_TURN = "They don't have anything else to do, so they end their turn.";

const END_TURN_NOT = ["That's everything for this turn. Choose End Turn.", "End Turn starts your opponent's turn. Choose it now."];
const SOUL_NOT = ['Pick one of your Lost Souls to give up.', "Any of your Lost Souls will do. They're all worth the same."];
const WIN_NOT = ['Not that one. Choose Win Battle, next to the battle zone.', 'You won the battle! Choose Win Battle.'];

// The lines that stay up while the learner runs a turn of their own from
// turn 3 on: one says what the turn is for, and nothing points at the phase
// bar (the spec, "How choices work"). Turn 3's shows a Herod in the
// preview, turn 5's Son of God: the card each one names. The attack steps
// say only what to do next and ring the souls at stake.
// Tim's words (12/03), for turn 3's phases.
const TURN_3_GOAL = "These new evil characters should be useful for blocking on their turn! Now let's rescue another soul! Move the phase to battle!";
// Once a Hero is in battle, on either way.
const T5_FIND_A_WAY = "You're losing, so it's your initiative. Let's find a way to win this battle!";
// Tim's words (12/03).
const TURN_5_GOAL = 'You can potentially win the game this turn: rescue a soul in battle, then Son of God can rescue the last Lost Soul you need to win the game.';

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const protectLesson: Lesson = {
  id: 'protect',
  learnerSeat: LEARNER,
  firstSeat: LEARNER,
  seats: [
    { displayName: 'You', deck: LEARNER_DECK, handSize: 8 },
    { displayName: 'Opponent', deck: OPPONENT_DECK, handSize: 8 },
  ],
  learnerRunsPhases: true,
  // Turn 2's stalemate: with nothing to play, the learner passes the initiative back.
  tableButtons: ['pass-initiative'],
  // The rings stay, but the table is never dimmed (Tim, 12/03).
  dim: false,
  phaseRefusals: {
    back: 'A turn only moves forward.',
    // Jumps straight to Battle are fine (Tim, 12/03); only Discard waits.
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
        // Players took "protected" to mean one thing (Tim, 12/29): what comes
        // after "from" decides what it stops.
        tim('happy', "Last lesson taught about Lost Souls. Today we'll learn about protection, and how to get past it!"),
        tim('happy', 'A protected card is only safe from what its ability names. So always read what comes after "protected from".'),
        tim('happy', "You'll run your own turns now and make more of the decisions. The first person to rescue 4 Lost Souls wins."),
      ],
    },

    // --- Turn 1, learner: Pharaoh, and a band against protection -------------
    // The learner moves the phase bar, one phase a step. The table opens on
    // Draw, and the player who goes first draws nothing.
    {
      id: 't1-upkeep',
      kind: 'do',
      bubble: tim('question', "It's your turn, and this time you'll move through the phases yourself. Go on to Upkeep.", atControl('phase-bar')),
      allow: {},
      expect: [{ type: 'phase', phase: 'upkeep' }],
      notThatOne: [
        'Try updating the phase. Go on to Upkeep.',
        "There's a soul to rescue first. Move the phase bar on to Upkeep.",
      ],
    },
    {
      id: 't1-preparation',
      kind: 'do',
      bubble: tim('question', "Nothing happens in Upkeep this game, so let's go on to Preparation!", atControl('phase-bar')),
      allow: {},
      expect: [{ type: 'phase', phase: 'preparation' }],
      notThatOne: [
        'Go on to Preparation, on the phase bar.',
        "There's a soul to rescue first. Move the phase bar on to Preparation.",
      ],
    },
    {
      // Said only before Battle: a learner who jumped straight there can no
      // longer put Heroes down this turn.
      id: 't1-prep',
      kind: 'branch',
      routes: [{ id: 'before-battle', when: not({ type: 'phase', phase: 'battle' } as const) }],
    },
    {
      id: 't1-territory',
      kind: 'say',
      route: { branch: 't1-prep', id: 'before-battle' },
      bubbles: [
        tim('happy', 'Heroes can attack from your hand or your territory. Put them in your territory, though, and your opponent can see them.', atZone('territory', LEARNER)),
      ],
    },
    {
      // A choice: Heroes down or kept in hand. The step ends on Battle, so
      // the learner can put down both, one, or neither first. Evil
      // Characters stay in hand on the learner's turns, with lesson 5's reason.
      id: 't1-to-battle',
      kind: 'do',
      bubble: tim('question', "It's up to you: put your Heroes in your territory, or keep them in your hand. Then go on to Battle."),
      allow: {
        moves: [
          { card: joab, from: myHand, to: myTerritory },
          { card: sibbechai, from: myHand, to: myTerritory },
        ],
      },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: [
        'Put Heroes in your territory if you like, then go on to Battle.',
        "When you're ready, move the phase bar on to Battle.",
      ],
      notThisCard: [
        { card: joab, line: NOT_YET },
        { card: sibbechai, line: NOT_YET },
        { card: bigBlocker, line: KEEP_THEM },
        { card: smallBlocker, line: KEEP_HIM },
        STRENGTH_GOLD,
      ],
    },
    {
      // A choice: either 6 / 6, from wherever the learner left him. The line
      // gives the goal, not the card.
      id: 't1-attack',
      kind: 'do',
      bubble: tim('question', "Now let's rescue a soul. Pick a Hero to attack with.", atCard(lostBoy), lostBoy),
      allow: { moves: heroesIntoBattle },
      expect: [{ type: 'anyOf', of: [inBattle(joab), inBattle(sibbechai)] }],
      notThatOne: [
        'Put one of your Heroes into battle to attack.',
        "There's a soul to rescue first. Pick a Hero and put him into battle.",
      ],
      notThisCard: [
        { card: bigBlocker, line: HEROES_ATTACK },
        { card: smallBlocker, line: HEROES_ATTACK },
        STRENGTH_GOLD,
        KEEP_SON,
      ],
    },
    {
      // Their territory is empty on turn 1, so he blocks from the hand.
      id: 't1-block',
      kind: 'opponent',
      banner: PROTECTED_BANNER,
      bubble: tim('surprised', 'They block with Pharaoh, Hard Hearted, from their hand.', undefined, pharaoh),
      actions: [{ type: 'block', character: pharaoh }],
    },
    {
      id: 't1-pharaoh',
      kind: 'say',
      banner: PROTECTED_BANNER,
      bubbles: [
        tim('happy', "Pharaoh's protected from lone Heroes. A lone Hero is in battle with no other Hero, and that's yours right now.", undefined, pharaoh),
        tim('sad', "Your Hero's strength is 6, but Pharaoh's protected from him. So against Pharaoh, a lone Hero's strength counts as zero.", atTotals, pharaoh),
        tim('sad', "The same goes for enhancements your lone Hero uses: no strength against Pharaoh, and their abilities can't target him.", undefined, pharaoh),
        // Lesson 5 negates him; no enhancement that negates is in hand here. A
        // negate targets the ability, not the protected card (p. 52).
        tim('happy', "Last lesson, a negate got you past him, because it stops his ability and not the card. You don't have a negate now.", undefined, pharaoh),
      ],
    },
    {
      // The one line on Sibbechai's protection (the spec, item 1), said only
      // with him in battle, where "Pharaoh isn't a giant" answers what his
      // card makes the learner wonder. With Joab attacking there are no
      // giants to speak of, so nothing is said. The catch rewinds to the
      // choice after this, so the line is never said twice. The lessons say
      // "protect", never "immune" (Tim, 2026-12-02).
      id: 't1-giants',
      kind: 'branch',
      routes: [{ id: 'sibbechai', when: inBattle(sibbechai) }],
    },
    {
      id: 't1-sibbechai',
      kind: 'say',
      route: { branch: 't1-giants', id: 'sibbechai' },
      banner: PROTECTED_BANNER,
      bubbles: [
        tim('happy', "Sibbechai's protected from giants, but Pharaoh isn't a giant.", atCard(sibbechai)),
      ],
    },
    {
      // The catch: either enhancement may be played. Loyalty of Jonathan goes
      // on with the main script; Royal Parade takes route `royal-parade`.
      id: 't1-enhance',
      kind: 'do',
      banner: PROTECTED_BANNER,
      bubble: tim('question', `Pharaoh's strength 6 beats your Hero's toughness 6, so it's your initiative. Pick a good enhancement ${GOOD_ENH} to play.`, undefined, pharaoh),
      allow: {
        moves: [
          { card: loyalty, from: myHand, to: myBattleSide },
          { card: royalParade, from: myHand, to: myBattleSide },
        ],
      },
      expect: [{ type: 'anyOf', of: [inBattle(loyalty), inBattle(royalParade)] }],
      notThatOne: [
        'Pick Loyalty of Jonathan or Royal Parade, and put it into battle with your Hero.',
        'Your enhancements are in your hand. Play one into battle with your Hero.',
      ],
      notThisCard: [
        { card: joab, line: 'A second Hero needs a band ability to join. Read your cards.' },
        { card: sibbechai, line: 'A second Hero needs a band ability to join. Read your cards.' },
        STRENGTH_GOLD,
        KEEP_SON,
      ],
    },
    {
      id: 't1-catch',
      kind: 'branch',
      routes: [{ id: 'royal-parade', when: inBattle(royalParade) }],
    },
    {
      // Royal Parade's 3 counts as zero too, but its toughness holds Pharaoh's
      // 6: a stalemate, and the band would still win after it. So the line
      // says it isn't needed, not that it fails. Every line comes before the
      // rewind: the route is forgotten once the rewind lands.
      id: 't1-catch-line',
      kind: 'say',
      route: { branch: 't1-catch', id: 'royal-parade' },
      banner: PROTECTED_BANNER,
      bubbles: [
        tim('sad', "Your Hero's still alone, so Royal Parade's strength 3 counts as zero too.", atCard(royalParade)),
        tim('happy', "Loyalty of Jonathan can bring in a second Hero and win without it. Let's keep Royal Parade for later.", atCard(loyalty)),
      ],
    },
    {
      // Only Royal Parade goes back to the hand. The block, the battle and
      // the Hero stay as they are.
      id: 't1-catch-back',
      kind: 'rewind',
      route: { branch: 't1-catch', id: 'royal-parade' },
      to: 't1-enhance',
    },
    {
      // Guided: the band. The other Hero joins from wherever he is.
      id: 't1-band',
      kind: 'do',
      banner: PROTECTED_BANNER,
      bubble: tim('question', 'Loyalty of Jonathan says: Hero may band to a purple hero. So bring your other Hero in to join him.', atCard(loyalty)),
      allow: { moves: heroesIntoBattle },
      expect: [{ type: 'allOf', of: [inBattle(joab), inBattle(sibbechai)] }],
      notThatOne: [
        'Bring your other Hero into battle, to band with the first.',
        'Loyalty of Jonathan lets your other purple Hero join. Put him into battle.',
      ],
      notThisCard: [STRENGTH_GOLD, KEEP_SON],
    },
    {
      // From here the table's own banner is right again: 14 / 14 against 6 / 6.
      id: 't1-band-numbers',
      kind: 'say',
      bubbles: [
        tim('happy', "You have two Heroes in battle now, so neither one's alone. All your strength counts: 14 against Pharaoh's toughness 6!", atTotals, pharaoh),
        tim('happy', 'So there are two ways past a protection from lone Heroes: negate it, or bring a second Hero!', undefined, pharaoh),
      ],
    },
    {
      id: 't1-win',
      kind: 'do',
      bubble: tim('question', "Pharaoh's strength 6 can't beat your toughness 14, and they pass. They lose the battle, so choose Win Battle!", atControl('win-battle'), pharaoh),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: [
        'Not that one. Choose Win Battle, next to the battle zone.',
        'Your band beats Pharaoh, so you won the battle! Choose Win Battle.',
      ],
    },
    {
      id: 't1-soul',
      kind: 'opponent',
      bubble: tim('happy', "Pharaoh's defeated, and they give up their Lost Soul. One rescued, three to go!", atZone('land-of-redemption', LEARNER), pharaoh),
      actions: [
        { type: 'discard', card: pharaoh },
        { type: 'chooseSoul', soul: lostBoy },
      ],
    },
    {
      // The soul was given up, so the table moved Battle on to Discard. The
      // hand is at five on every route: no Discard Phase to talk about.
      id: 't1-end-turn',
      kind: 'do',
      bubble: tim('question', "The battle's over, so the table moved on to Discard by itself. Choose End Turn.", atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 2, opponent: pick the bigger blocker ----------------------------
    {
      // Two Heroes down keep their hand at eight or fewer.
      id: 't2-prepares',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'They draw three. They drew a Lost Soul and put it in their Land of Bondage. They also decided to put two Heroes into their territory.', atCard(shepherds)),
      actions: [
        { type: 'playToTerritory', card: aaron },
        { type: 'playToTerritory', card: bezalel },
      ],
      waitForNext: 'after',
    },
    {
      id: 't2-attack',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', "Caleb attacks from their hand. He's 8 / 8.", undefined, caleb),
      actions: [{ type: 'attack', hero: caleb }],
    },
    {
      // A route for each: the big blocker holds, the small one loses, and no
      // block lets Caleb through. No hint before: Tim's ask was to let a weak
      // block lose, then say what would have held.
      id: 't2-blocker',
      kind: 'do',
      bubble: tim('question', "Caleb's after one of your Lost Souls. Block him if you can, or choose Battle Lost to let him through.", undefined, caleb),
      allow: {
        moves: [
          { card: bigBlocker, from: myHand, to: myBattleSide },
          { card: smallBlocker, from: myHand, to: myBattleSide },
        ],
        controls: ['battle-lost'],
      },
      expect: [{ type: 'anyOf', of: [inBattle(bigBlocker), inBattle(smallBlocker), { type: 'battle', state: 'awaiting-soul' }] }],
      notThatOne: [
        'Block Caleb with one of your Evil Characters, or choose Battle Lost.',
        'Put an Evil Character into battle to block him, or choose Battle Lost.',
      ],
      notThisCard: [
        NO_GOOD_ENHANCEMENT,
        STRENGTH_ON_A_BLOCKER,
        { card: joab, line: HEROES_ATTACK },
        { card: sibbechai, line: HEROES_ATTACK },
        KEEP_SON,
      ],
    },
    {
      // The big blocker is a route of its own: steps after the routes run on
      // every route, and only this one keeps the battle open.
      id: 't2-block',
      kind: 'branch',
      routes: [
        { id: 'big', when: inBattle(bigBlocker) },
        { id: 'small', when: inBattle(smallBlocker) },
        { id: 'none', when: { type: 'battle', state: 'awaiting-soul' } },
      ],
    },
    {
      // A stalemate, and the blocker played last, so the initiative is
      // theirs. Hands Held Up would make Caleb 11, still short of 12, so they
      // pass. The line doesn't peek at their hand.
      id: 't2-big-pass',
      kind: 'opponent',
      route: { branch: 't2-block', id: 'big' },
      bubble: tim('happy', "Caleb's strength 8 can't beat Prison Keepers' toughness 12. They pass.", undefined, bigBlocker),
      actions: [],
    },
    {
      // A stalemate doesn't end by itself (Tim, 12/03): once they pass, the
      // initiative is the learner's, who could play an evil enhancement.
      // Strength is a good one, so there's nothing: "Your init" passes back.
      id: 't2-big-yours',
      kind: 'do',
      route: { branch: 't2-block', id: 'big' },
      banner: THEY_PASSED,
      bubble: tim('question', "They passed, so it's your initiative. You don't have any evil enhancements to play, so choose Your init to pass.", atControl('pass-initiative'), bigBlocker),
      allow: { controls: ['pass-initiative'] },
      expect: [{ type: 'initiativePassed', by: LEARNER }],
      notThatOne: [
        'Choose Your init on the toolbar to pass the initiative back.',
        "You don't have anything to play here, so let's pass. Choose Your init.",
      ],
      notThisCard: [STRENGTH_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't2-big-over',
      kind: 'opponent',
      route: { branch: 't2-block', id: 'big' },
      bubble: tim('happy', "Neither of you has anything to play, so the battle ends. Nobody's rescued."),
      actions: [
        // The pass is closed, so turn 3's Your init counts anew.
        { type: 'takePassedInitiative' },
        { type: 'concedeBattle', as: 'attacker' },
      ],
    },
    {
      id: 't2-small-discard',
      kind: 'do',
      route: { branch: 't2-block', id: 'small' },
      bubble: tim('sad', "Caleb's strength 8 beats Roman Spearman's toughness 5, so he's defeated. Put him in your discard pile.", atCard(smallBlocker)),
      allow: { moves: [{ card: smallBlocker, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: smallBlocker, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        "Roman Spearman's defeated. Take him out of the battle and put him in your discard pile.",
        "A defeated character goes to its owner's discard pile. Put Roman Spearman in yours.",
      ],
      notThisCard: [SECOND_BLOCKER, NO_GOOD_ENHANCEMENT, STRENGTH_ON_A_BLOCKER, KEEP_SON],
    },
    {
      id: 't2-small-lost',
      kind: 'do',
      route: { branch: 't2-block', id: 'small' },
      bubble: tim('sad', 'Caleb won this one. Choose Battle Lost.', atControl('battle-lost'), caleb),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Caleb won this battle. Choose Battle Lost.'],
      notThisCard: [SECOND_BLOCKER, NO_GOOD_ENHANCEMENT, STRENGTH_ON_A_BLOCKER, KEEP_SON],
    },
    {
      id: 't2-small-soul',
      kind: 'do',
      route: { branch: 't2-block', id: 'small' },
      bubble: tim('sad', 'You lost this one, so you pick which Lost Soul to give up.', atControl('soul-chooser')),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'souls', seat: OPPONENT, count: 1 }],
      notThatOne: SOUL_NOT,
    },
    {
      id: 't2-small-held',
      kind: 'opponent',
      route: { branch: 't2-block', id: 'small' },
      abilityEffect: true,
      bubble: tim('sad', HELD_BY_THE_BIG_ONE, undefined, bigBlocker),
      actions: [],
    },
    {
      id: 't2-none-soul',
      kind: 'do',
      route: { branch: 't2-block', id: 'none' },
      bubble: tim('sad', 'You let Caleb through, so you pick which Lost Soul to give up.', atControl('soul-chooser'), caleb),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'souls', seat: OPPONENT, count: 1 }],
      notThatOne: SOUL_NOT,
    },
    {
      id: 't2-none-held',
      kind: 'opponent',
      route: { branch: 't2-block', id: 'none' },
      abilityEffect: true,
      bubble: tim('sad', HELD_BY_THE_BIG_ONE, undefined, bigBlocker),
      actions: [],
    },
    {
      id: 't2-end',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 3, learner: protect your Hero before they can harm him ----------
    {
      id: 't3-start',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(bravery, archelaus, agrippa)), dim: false },
      ],
    },
    {
      id: 't3-upkeep',
      kind: 'do',
      bubble: tim('question', TURN_3_GOAL, undefined, archelaus),
      allow: {},
      expect: [{ type: 'phase', phase: 'upkeep' }],
      notThatOne: ['Move the phase bar on to Upkeep.', "There's a soul to rescue first. Go on through your phases."],
    },
    {
      id: 't3-preparation',
      kind: 'do',
      bubble: tim('question', TURN_3_GOAL, undefined, archelaus),
      allow: {},
      expect: [{ type: 'phase', phase: 'preparation' }],
      notThatOne: ['Move the phase bar on to Preparation.', "There's a soul to rescue first. Go on through your phases."],
    },
    {
      // Joab and Sibbechai are in the territory already, and nothing else
      // goes down: enhancements wait for the battle, the Herods for their turn.
      id: 't3-to-battle',
      kind: 'do',
      bubble: tim('question', TURN_3_GOAL, undefined, archelaus),
      allow: {},
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: ["You don't need to put anything in your territory this turn. Go on to Battle.", "There's a soul to rescue first. Move the phase bar on to Battle."],
      notThisCard: [
        { card: joab, line: NOT_YET },
        { card: sibbechai, line: NOT_YET },
        { card: bravery, line: IN_BATTLE },
        { card: royalParade, line: IN_BATTLE },
        { card: archelaus, line: KEEP_HIM },
        { card: agrippa, line: KEEP_HIM },
        STRENGTH_GOLD,
        KEEP_SON,
      ],
    },
    {
      // A choice: either 6 / 6, from the territory. The numbers below hold for either.
      id: 't3-attack',
      kind: 'do',
      bubble: tim('question', 'Put one of your Heroes into battle to attack.', atCard(shepherds), shepherds),
      allow: { moves: heroesIntoBattle },
      expect: [{ type: 'anyOf', of: [inBattle(joab), inBattle(sibbechai)] }],
      notThatOne: [
        'Put one of your Heroes into battle to attack.',
        "There's a soul to rescue first. Pick a Hero and put him into battle.",
      ],
      notThisCard: [
        { card: archelaus, line: HEROES_ATTACK },
        { card: agrippa, line: HEROES_ATTACK },
        { card: bigBlocker, line: HEROES_ATTACK },
        { card: smallBlocker, line: HEROES_ATTACK },
        { card: bravery, line: ATTACK_FIRST },
        { card: royalParade, line: ATTACK_FIRST },
        STRENGTH_GOLD,
        KEEP_SON,
      ],
    },
    {
      // Their only Evil Character that can block, held since turn 2.
      id: 't3-block',
      kind: 'opponent',
      bubble: tim('surprised', "They block with the Egyptian Charioteers. There's no evil weapon in battle, so their protection is off.", undefined, egyptianCharioteers),
      actions: [{ type: 'block', character: egyptianCharioteers }],
    },
    {
      // Harm is defined here, before the choice that turns on it (by
      // alignment, REG p. 109). The strategy line is the choice's own.
      id: 't3-numbers',
      kind: 'say',
      bubbles: [
        tim('sad', "Their strength 6 beats your Hero's toughness 6. His strength 6 can't beat their toughness 8.", atTotals, egyptianCharioteers),
      ],
    },
    {
      // The trap: either enhancement may be played. Bravery of David goes on
      // with the main script; Royal Parade first takes the trap's route.
      id: 't3-enhance',
      kind: 'do',
      bubble: tim('question', "An evil card's ability targeting your Hero is called harm. Think about what they could do next, then play an enhancement.", undefined, egyptianCharioteers),
      allow: { moves: [played(bravery), played(royalParade)] },
      expect: [{ type: 'anyOf', of: [inBattle(bravery), inBattle(royalParade)] }],
      notThatOne: [
        'Play an enhancement from your hand, into battle with your Hero.',
        'Your enhancements are in your hand. Play one on your Hero.',
      ],
      notThisCard: [
        { card: joab, line: SECOND_HERO },
        { card: sibbechai, line: SECOND_HERO },
        { card: archelaus, line: HEROES_ATTACK },
        { card: agrippa, line: HEROES_ATTACK },
        STRENGTH_GOLD,
        KEEP_SON,
      ],
    },
    {
      // Make Bricks takes whichever Hero is in battle, so each has a route.
      id: 't3-order',
      kind: 'branch',
      routes: [
        { id: 'royal-parade-first-joab', when: { type: 'allOf', of: [inBattle(royalParade), not(inBattle(bravery)), inBattle(joab)] } },
        { id: 'royal-parade-first-sibbechai', when: { type: 'allOf', of: [inBattle(royalParade), not(inBattle(bravery)), inBattle(sibbechai)] } },
      ],
    },
    ...royalParadeFirst(joab, 'joab'),
    ...royalParadeFirst(sibbechai, 'sibbechai'),
    {
      // Bravery first: 13 / 6 against 6 / 8, and both would fall. They did
      // not play last, so the initiative is theirs. Make Bricks can't target
      // a protected Hero, and its numbers (8 / 12) would leave it so: they pass.
      id: 't3-protected',
      kind: 'say',
      bubbles: [
        tim('happy', "Your Hero's protected from harm now, so evil cards' abilities can't target him.", atCard(bravery)),
        // Lesson 4 said no negate stops a Dominant, so say why this does.
        tim('happy', `Even Christian Martyr ${EVIL_DOM}, an evil Dominant, couldn't target him now. No negate stops a Dominant, but protection still holds.`, undefined, christianMartyr),
        // The two protections side by side, just before the numbers matter.
        tim('sad', "Protection from harm stops abilities, not numbers. Pharaoh's protection was different: it stopped your strength too.", atTotals, pharaoh),
      ],
    },
    {
      // No action: they pass. The table's own banner would go on naming them.
      id: 't3-pass',
      kind: 'opponent',
      banner: THEY_PASSED,
      bubble: tim('happy', "They pass, so it's your initiative again.", atBanner),
      actions: [],
    },
    {
      // Guided: Royal Parade is the card that wins it, so it isn't the wrong
      // card twice (the spec, finding A13). 16 / 9 against 6 / 8.
      id: 't3-parade',
      kind: 'do',
      banner: THEY_PASSED,
      bubble: tim('question', 'Their strength 6 still beats his toughness 6, so both would be discarded by mutual destruction. Play Royal Parade to make his toughness 9.', atCard(royalParade)),
      // Or pass with Your init and let both fall (Tim, 12/03): the rescue
      // still succeeds by mutual destruction (REG p. 112).
      allow: { moves: [played(royalParade)], controls: ['pass-initiative'] },
      expect: [{ type: 'anyOf', of: [inBattle(royalParade), { type: 'initiativePassed', by: LEARNER }] }],
      notThatOne: [
        'Play Royal Parade on your Hero: put it into battle with him.',
        'Royal Parade is in your hand. Put it into battle with your Hero.',
      ],
      notThisCard: [STRENGTH_GOLD, KEEP_SON],
    },
    {
      id: 't3-finish',
      kind: 'branch',
      routes: [
        { id: 'parade', when: inBattle(royalParade) },
        ...(['joab', 'sibbechai'] as const).map((key) => ({
          id: `mutual-${key}`,
          when: { type: 'allOf' as const, of: [{ type: 'initiativePassed' as const, by: LEARNER }, inBattle(key === 'joab' ? joab : sibbechai)] },
        })),
      ],
    },
    ...mutualDestruction(joab, 'joab'),
    ...mutualDestruction(sibbechai, 'sibbechai'),
    {
      // Make Bricks would make them 8 / 12: 16 still beats 12, and 8 still
      // can't beat 9. So they pass.
      id: 't3-win',
      kind: 'do',
      route: { branch: 't3-finish', id: 'parade' },
      bubble: tim('question', "Their strength 6 can't beat his toughness 9, and they pass. They lose the battle, so choose Win Battle!", atControl('win-battle'), egyptianCharioteers),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
    },
    {
      id: 't3-soul',
      kind: 'opponent',
      bubble: tim('happy', 'The Charioteers are defeated, and they give up their Lost Soul. Two rescued, two to go! (Normally, games are played to 5 Lost Souls.)', atZone('land-of-redemption', LEARNER), egyptianCharioteers),
      actions: [
        { type: 'discard', card: egyptianCharioteers },
        { type: 'chooseSoul', soul: shepherds },
      ],
    },
    {
      // Make Bricks is named after the battle only to a learner who saw it,
      // in the trap the rewind took back (Tim, 12/03): "only talk about make
      // bricks if the player knows the opponent had it in their hand".
      id: 't3-seen',
      kind: 'branch',
      routes: [{ id: 'saw-bricks', when: { type: 'tookBack', branch: 't3-order' } }],
    },
    {
      // Tim's words (12/03), then why it held. "Cannot be prevented" is a
      // modifier, not a protect (Immune and Protect, Clarifications, p. 53),
      // which fits lesson 3, where it went through Jashobeam's Spear, a
      // prevent. Both lines show Make Bricks, hidden in their hand: each
      // names it, so the preview gives nothing more away.
      id: 't3-reveal',
      kind: 'say',
      route: { branch: 't3-seen', id: 'saw-bricks' },
      bubbles: [
        tim('happy', "Bravery of David kept your Hero protected, so their Make Bricks couldn't have targeted him.", undefined, makeBricks),
        tim('happy', "Make Bricks can't be prevented, but that only gets it past a prevent, not past protection.", undefined, makeBricks),
      ],
    },
    {
      id: 't3-end-turn',
      kind: 'do',
      bubble: tim('question', "There's nothing else to do this turn. Choose End Turn.", atControl('end-turn')),
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 4, opponent: Moses alone, and two Herods ------------------------
    {
      // A warrior may be given a weapon in Preparation (Weapon, p. 128; Equip,
      // p. 44), from their hand. Their hand is nine for a moment, and six once
      // Moses attacks.
      id: 't4-prepares',
      kind: 'opponent',
      phase: 'preparation',
      // The Charioteers lie in their territory, plain to see; the Sword lies
      // under them, so it is the one in the preview.
      bubble: tim('happy', "Their turn. They put the Philistine Charioteers in their territory, carrying Ishbibenob's Sword.", atZone('territory', OPPONENT), sword),
      actions: [
        { type: 'playToTerritory', card: philistineCharioteers },
        { type: 'equip', weapon: sword, on: philistineCharioteers },
      ],
      waitForNext: 'after',
    },
    {
      // This sets up turn 5: the Sword goes into battle with them.
      id: 't4-weapon',
      kind: 'say',
      bubbles: [
        tim('happy', `A warrior ${LINE_ICONS.warrior.char} can equip one weapon ${LINE_ICONS.weapon.char}, and that weapon becomes attached to them.`, atCards(philistineCharioteers, sword), sword),
      ],
    },
    {
      // They hold no band ability, so Moses is alone (the spec, finding A4).
      id: 't4-attack',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', "Moses attacks from their hand. He's 10 / 10.", undefined, moses),
      actions: [{ type: 'attack', hero: moses }],
    },
    {
      // A route for each block, and for none. The line names the question,
      // not the card, and shows Archelaus; Tim's ask was to let the one
      // protected from more than one Hero fall if the learner picks him.
      id: 't4-blocker',
      kind: 'do',
      bubble: tim('question', "Moses is alone and it's time to decide on a blocker. Read each of the Evil Characters in your hand and decide on the best block you have.", undefined, archelaus),
      allow: {
        moves: [
          { card: archelaus, from: myHand, to: myBattleSide },
          { card: agrippa, from: myHand, to: myBattleSide },
          { card: bigBlocker, from: myHand, to: myBattleSide },
          { card: bigBlocker, from: myTerritory, to: myBattleSide },
          { card: smallBlocker, from: myHand, to: myBattleSide },
        ],
        controls: ['battle-lost'],
      },
      expect: [{
        type: 'anyOf',
        of: [inBattle(archelaus), inBattle(agrippa), inBattle(bigBlocker), inBattle(smallBlocker), { type: 'battle', state: 'awaiting-soul' }],
      }],
      notThatOne: [
        'Block Moses with one of your Evil Characters, or choose Battle Lost.',
        'Put an Evil Character into battle to block him, or choose Battle Lost.',
      ],
      notThisCard: [
        NO_GOOD_ENHANCEMENT,
        STRENGTH_ON_A_BLOCKER,
        { card: joab, line: HEROES_ATTACK },
        { card: sibbechai, line: HEROES_ATTACK },
        KEEP_SON,
      ],
    },
    {
      // Every outcome has steps of its own, so each is a route.
      id: 't4-block',
      kind: 'branch',
      routes: [
        { id: 'archelaus', when: inBattle(archelaus) },
        { id: 'agrippa', when: inBattle(agrippa) },
        { id: 'big', when: inBattle(bigBlocker) },
        { id: 'small', when: inBattle(smallBlocker) },
        { id: 'none', when: { type: 'battle', state: 'awaiting-soul' } },
      ],
    },
    // Herod Archelaus holds. Moses is alone, so his 10 counts as zero, and
    // Archelaus' 9 can't beat his 10: a stalemate. Archelaus played last, so
    // the initiative is theirs; Hands Held Up, used by a lone Hero, would
    // count as zero too, so they pass. The table's own banner, from the
    // numbers alone, would have the learner losing.
    {
      id: 't4-archelaus-held',
      kind: 'say',
      route: { branch: 't4-block', id: 'archelaus' },
      banner: PROTECTED_BANNER,
      bubbles: [
        tim('happy', "Moses came alone, so his 10 counts as zero against Archelaus' toughness 10.", atTotals, archelaus),
        tim('happy', "Herod Archelaus is protected from lone Heroes, like Pharaoh was. Moses' strength and his enhancements can't touch him.", undefined, archelaus),
      ],
    },
    {
      id: 't4-archelaus-pass',
      kind: 'opponent',
      route: { branch: 't4-block', id: 'archelaus' },
      banner: PROTECTED_BANNER,
      bubble: tim('happy', "Archelaus' strength 9 can't beat Moses' toughness 10 either. They pass.", undefined, archelaus),
      actions: [],
    },
    {
      // As on turn 2: a stalemate doesn't end by itself (Tim, 12/03).
      id: 't4-archelaus-yours',
      kind: 'do',
      route: { branch: 't4-block', id: 'archelaus' },
      banner: THEY_PASSED,
      bubble: tim('question', "They passed, so it's your initiative. You don't have any evil enhancements to play, so choose Your init to pass.", atControl('pass-initiative'), archelaus),
      allow: { controls: ['pass-initiative'] },
      expect: [{ type: 'initiativePassed', by: LEARNER }],
      notThatOne: [
        'Choose Your init on the toolbar to pass the initiative back.',
        "You don't have anything to play here, so let's pass. Choose Your init.",
      ],
      notThisCard: [STRENGTH_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't4-archelaus-over',
      kind: 'opponent',
      route: { branch: 't4-block', id: 'archelaus' },
      banner: PROTECTED_BANNER,
      bubble: tim('happy', "Neither of you has anything to play, so the battle ends. Nobody's rescued."),
      actions: [
        { type: 'takePassedInitiative' },
        { type: 'concedeBattle', as: 'attacker' },
      ],
    },
    // Herod Agrippa ("yolo"). One Hero, so his protection is off: 11 / 9
    // against 10 / 10, and both would fall. They didn't play last, so the
    // initiative is theirs: Hands Held Up makes Moses 13 / 13, who survives
    // Agrippa's 11 and beats his 9.
    {
      id: 't4-agrippa-off',
      kind: 'say',
      route: { branch: 't4-block', id: 'agrippa' },
      bubbles: [
        tim('sad', "Agrippa's protected only while more than one Hero is in battle, and Moses came alone.", atCard(agrippa)),
        tim('sad', "Both would fall: his strength 11 beats Moses' toughness 10, and Moses' strength 10 beats his toughness 9.", atTotals, agrippa),
      ],
    },
    {
      id: 't4-agrippa-hands',
      kind: 'opponent',
      route: { branch: 't4-block', id: 'agrippa' },
      bubble: tim('surprised', `They play Hands Held Up ${GOOD_ENH}, so Moses is 13 / 13. Agrippa's strength 11 can't beat his toughness 13.`, undefined, handsHeldUp),
      actions: [{ type: 'playEnhancement', card: handsHeldUp, on: moses }],
    },
    {
      id: 't4-agrippa-discard',
      kind: 'do',
      route: { branch: 't4-block', id: 'agrippa' },
      bubble: tim('sad', "Moses' strength 13 beats Agrippa's toughness 9, so he's defeated. Put him in your discard pile.", atCard(agrippa)),
      allow: { moves: [{ card: agrippa, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: agrippa, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        "Herod Agrippa's defeated. Take him out of the battle and put him in your discard pile.",
        "A defeated character goes to its owner's discard pile. Put Herod Agrippa in yours.",
      ],
      notThisCard: [secondBlocker(archelaus), SECOND_BLOCKER, secondBlocker(smallBlocker), STRENGTH_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't4-agrippa-lost',
      kind: 'do',
      route: { branch: 't4-block', id: 'agrippa' },
      bubble: tim('sad', 'Moses won this one. Choose Battle Lost.', atControl('battle-lost'), moses),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Moses won this battle. Choose Battle Lost.'],
      notThisCard: [secondBlocker(archelaus), SECOND_BLOCKER, secondBlocker(smallBlocker), STRENGTH_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      // Their soul count after this differs by turn 2's route; the battle ending does not.
      id: 't4-agrippa-soul',
      kind: 'do',
      route: { branch: 't4-block', id: 'agrippa' },
      bubble: tim('sad', 'You lost this one, so you pick which Lost Soul to give up.', atControl('soul-chooser')),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: SOUL_NOT,
    },
    {
      id: 't4-agrippa-held',
      kind: 'opponent',
      route: { branch: 't4-block', id: 'agrippa' },
      abilityEffect: true,
      bubble: tim('sad', HELD_BY_ARCHELAUS, undefined, archelaus),
      actions: [],
    },
    // The big gray blocker: Moses' 10 can't beat its 12, nor its 6 his 10, a
    // stalemate. The blocker played last, so the initiative is theirs, and
    // Hands Held Up makes Moses 13: 13 beats 12, and 6 can't beat 13.
    {
      id: 't4-big-hands',
      kind: 'opponent',
      route: { branch: 't4-block', id: 'big' },
      bubble: tim('surprised', `Moses' strength 10 can't beat Prison Keepers' toughness 12, so they play Hands Held Up ${GOOD_ENH}. Now he's 13 / 13.`, undefined, handsHeldUp),
      actions: [{ type: 'playEnhancement', card: handsHeldUp, on: moses }],
    },
    {
      id: 't4-big-discard',
      kind: 'do',
      route: { branch: 't4-block', id: 'big' },
      bubble: tim('sad', "Moses' strength 13 beats Prison Keepers' toughness 12, so they're defeated. Put them in your discard pile.", atCard(bigBlocker)),
      allow: { moves: [{ card: bigBlocker, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: bigBlocker, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Prison Keepers are defeated. Take them out of the battle and put them in your discard pile.',
        "A defeated character goes to its owner's discard pile. Put Prison Keepers in yours.",
      ],
      notThisCard: [secondBlocker(archelaus), secondBlocker(agrippa), secondBlocker(smallBlocker), STRENGTH_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't4-big-lost',
      kind: 'do',
      route: { branch: 't4-block', id: 'big' },
      bubble: tim('sad', 'Moses won this one. Choose Battle Lost.', atControl('battle-lost'), moses),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Moses won this battle. Choose Battle Lost.'],
      notThisCard: [secondBlocker(archelaus), secondBlocker(agrippa), secondBlocker(smallBlocker), STRENGTH_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't4-big-soul',
      kind: 'do',
      route: { branch: 't4-block', id: 'big' },
      bubble: tim('sad', 'You lost this one, so you pick which Lost Soul to give up.', atControl('soul-chooser')),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: SOUL_NOT,
    },
    {
      id: 't4-big-held',
      kind: 'opponent',
      route: { branch: 't4-block', id: 'big' },
      abilityEffect: true,
      bubble: tim('sad', 'Against Herod Archelaus, a lone Moses counts as zero, and so does anything he uses.', undefined, archelaus),
      actions: [],
    },
    // The small gray blocker: Moses' 10 beats its 5. They're winning, so they play nothing.
    {
      id: 't4-small-discard',
      kind: 'do',
      route: { branch: 't4-block', id: 'small' },
      bubble: tim('sad', "Moses' strength 10 beats Roman Spearman's toughness 5 and we don't have any evil enhancements for the Spearman, so he's defeated. Put him in your discard pile.", atCard(smallBlocker)),
      allow: { moves: [{ card: smallBlocker, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: smallBlocker, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        "Roman Spearman's defeated. Take him out of the battle and put him in your discard pile.",
        "A defeated character goes to its owner's discard pile. Put Roman Spearman in yours.",
      ],
      notThisCard: [secondBlocker(archelaus), secondBlocker(agrippa), SECOND_BLOCKER, STRENGTH_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't4-small-lost',
      kind: 'do',
      route: { branch: 't4-block', id: 'small' },
      bubble: tim('sad', 'Moses won this one. Choose Battle Lost.', atControl('battle-lost'), moses),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Moses won this battle. Choose Battle Lost.'],
      notThisCard: [secondBlocker(archelaus), secondBlocker(agrippa), SECOND_BLOCKER, STRENGTH_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't4-small-soul',
      kind: 'do',
      route: { branch: 't4-block', id: 'small' },
      bubble: tim('sad', 'You lost this one, so you pick which Lost Soul to give up.', atControl('soul-chooser')),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: SOUL_NOT,
    },
    {
      id: 't4-small-held',
      kind: 'opponent',
      route: { branch: 't4-block', id: 'small' },
      abilityEffect: true,
      bubble: tim('sad', HELD_BY_ARCHELAUS, undefined, archelaus),
      actions: [],
    },
    // No block: Battle Lost, and a soul given up.
    {
      id: 't4-none-soul',
      kind: 'do',
      route: { branch: 't4-block', id: 'none' },
      bubble: tim('sad', 'You let Moses through, so you pick which Lost Soul to give up.', atControl('soul-chooser'), moses),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: SOUL_NOT,
    },
    {
      id: 't4-none-held',
      kind: 'opponent',
      route: { branch: 't4-block', id: 'none' },
      abilityEffect: true,
      bubble: tim('sad', HELD_BY_ARCHELAUS, undefined, archelaus),
      actions: [],
    },
    {
      id: 't4-end',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 5, learner: two ways past protection, then Son of God -----------
    {
      id: 't5-start',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(gideon, stones, sling)), dim: false },
        // After four turns of "your Heroes are purple", the gold one Strength waits for.
        { ...tim('happy', 'Gideon is gold, like Strength.', atCards(gideon, strength), gideon), dim: false },
        // And the other way round: one shared brigade is enough (REG p. 97).
        { ...tim('happy', 'Sling has two brigades, gold and purple. Matching one is enough, so any of your Heroes can use it.', atCard(sling), sling), dim: false },
      ],
    },
    {
      id: 't5-upkeep',
      kind: 'do',
      bubble: tim('question', TURN_5_GOAL, undefined, sonOfGod),
      allow: {},
      expect: [{ type: 'phase', phase: 'upkeep' }],
      notThatOne: ['Move the phase bar on to Upkeep.', "There's a soul to rescue first. Go on through your phases."],
    },
    {
      id: 't5-preparation',
      kind: 'do',
      bubble: tim('question', TURN_5_GOAL, undefined, sonOfGod),
      allow: {},
      expect: [{ type: 'phase', phase: 'preparation' }],
      notThatOne: ['Move the phase bar on to Preparation.', "There's a soul to rescue first. Go on through your phases."],
    },
    {
      // A choice, as on turn 1: Gideon down or kept in hand. Enhancements wait
      // for the battle.
      id: 't5-to-battle',
      kind: 'do',
      bubble: tim('question', TURN_5_GOAL, undefined, sonOfGod),
      allow: { moves: [{ card: gideon, from: myHand, to: myTerritory }] },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: ['Put Gideon in your territory if you like, then go on to Battle.', "When you're ready, move the phase bar on to Battle."],
      notThisCard: [
        { card: joab, line: NOT_YET },
        { card: sibbechai, line: NOT_YET },
        { card: gideon, line: NOT_YET },
        { card: strength, line: IN_BATTLE },
        { card: royalParade, line: IN_BATTLE },
        { card: stones, line: IN_BATTLE },
        { card: sling, line: 'Keep Sling in your hand for now. It negates and discards an evil enhancement.', preview: sling },
        KEEP_SON,
      ],
    },
    {
      // A choice: any of the three, from the hand or the territory.
      id: 't5-attack',
      kind: 'do',
      bubble: tim('question', 'Put one of your Heroes into battle to attack.', atCards(widow, shutDoor), widow),
      allow: { moves: intoBattle(joab, sibbechai, gideon) },
      expect: [{ type: 'anyOf', of: [inBattle(joab), inBattle(sibbechai), inBattle(gideon)] }],
      notThatOne: [
        'Put one of your Heroes into battle to attack.',
        "There's a soul to rescue first. Pick a Hero and put him into battle.",
      ],
      notThisCard: [
        { card: archelaus, line: HEROES_ATTACK },
        { card: agrippa, line: HEROES_ATTACK },
        { card: bigBlocker, line: HEROES_ATTACK },
        { card: smallBlocker, line: HEROES_ATTACK },
        { card: stones, line: ATTACK_FIRST },
        { card: strength, line: ATTACK_FIRST },
        { card: sling, line: ATTACK_FIRST },
        { card: royalParade, line: ATTACK_FIRST },
        KEEP_SON,
      ],
    },
    {
      // From their territory, and their Sword goes in with them (Used By, p. 127).
      // The Sword, under the Charioteers on the table, is the one in the preview.
      id: 't5-block',
      kind: 'opponent',
      bubble: tim('surprised', "They block with the Philistine Charioteers, and Ishbibenob's Sword goes in with them. Together they're 9 / 10.", undefined, sword),
      actions: [{ type: 'block', character: philistineCharioteers }],
    },
    {
      // Every Hero this turn is 6 / 6, so the line names both sides' numbers.
      id: 't5-numbers',
      kind: 'say',
      bubbles: [
        tim('happy', "Their Charioteers carry an evil weapon, so in battle they're protected from harm.", atCards(philistineCharioteers, sword), philistineCharioteers),
        tim('sad', "Their strength 9 beats your Hero's toughness 6, and his strength 6 can't beat their toughness 10.", atTotals, philistineCharioteers),
      ],
    },
    {
      // Harm before the choice, not after it (Tim, 12/03: said afterwards,
      // about a way the learner may not have taken, it didn't land). Harm is
      // an ability of the other alignment (p. 109); a protected card "may be
      // targeted by the strength" (p. 52).
      id: 't5-harm',
      kind: 'say',
      bubbles: [
        tim('happy', "Harm works both ways: a good ability targeting an evil card is harm too. So your abilities can't target the Charioteers.", undefined, philistineCharioteers),
        // Targeting an ability doesn't target the card, so it isn't harm (p. 109).
        tim('happy', "A negate isn't harm, because it stops an ability and not the card. But none of yours can negate a character.", undefined, philistineCharioteers),
        tim('happy', "They aren't protected from lone Heroes, like Pharaoh was. So your strength still counts, even with one Hero.", atTotals, pharaoh),
        tim('happy', 'We can beat them two ways: finding a way around their protection or trying to win a battle by the numbers.', atTotals, philistineCharioteers),
      ],
    },
    {
      // Which Hero attacked decides the way, as brigades must match (Tim,
      // 12/03): Gideon with Strength, 10 / 10 against 9 / 10, wins by the
      // numbers; Joab or Sibbechai with Five Smooth Stones gets past their
      // protection. Either way, their card answers it: the negate war (Tim,
      // 12/03: "have the black enhancement negate and discard the good
      // enhancement so both battles would need the negate").
      id: 't5-hero',
      kind: 'branch',
      routes: [
        { id: 'gideon', when: inBattle(gideon) },
        { id: 'purple', when: { type: 'anyOf', of: [inBattle(joab), inBattle(sibbechai)] } },
      ],
    },
    {
      id: 't5-goal-purple',
      kind: 'do',
      route: { branch: 't5-hero', id: 'purple' },
      bubble: tim('question', T5_FIND_A_WAY, undefined, philistineCharioteers),
      allow: { moves: [played(stones)] },
      expect: [inBattle(stones)],
      notThatOne: [
        'Play an enhancement from your hand, into battle with your Hero.',
        'Your enhancements are in your hand. Play one on your Hero.',
      ],
      notThisCard: [
        { card: joab, line: SECOND_HERO },
        { card: sibbechai, line: SECOND_HERO },
        { card: gideon, line: SECOND_HERO },
        STRENGTH_FOR_GIDEON,
        SLING_WAIT,
        PARADE_SHORT,
        KEEP_SON,
      ],
    },
    // Stones way: Five Smooth Stones is taking their last character, so they
    // get Special Initiative (p. 122), and The Ark Is Taken negates it (and
    // so both its effect and its ability) and discards it.
    {
      id: 't5-stones-war',
      kind: 'opponent',
      route: { branch: 't5-hero', id: 'purple' },
      banner: THEIR_ONE_CHANCE,
      bubble: tim('surprised', `Five Smooth Stones would discard their last character, so they get Special Initiative. They play The Ark Is Taken ${EVIL_ENH}.`, atCard(ark), ark),
      actions: [{ type: 'playEnhancement', card: ark, on: philistineCharioteers }],
    },
    {
      id: 't5-stones-negated',
      kind: 'opponent',
      route: { branch: 't5-hero', id: 'purple' },
      abilityEffect: true,
      bubble: tim('sad', 'The Ark Is Taken negates Five Smooth Stones and discards it. Their Charioteers stay in battle.', atCard(philistineCharioteers), ark),
      actions: [{ type: 'moveCard', card: stones, to: myDiscard }],
    },
    negateTheirs('t5-stones-negate', 'purple'),
    // Negating their negate undoes it: the card it moved comes back to battle
    // (p. 58), and Five Smooth Stones' discard reactivates (p. 6), which gives
    // them Special Initiative again (p. 122). Sling then discards their card.
    {
      id: 't5-stones-back',
      kind: 'opponent',
      route: { branch: 't5-hero', id: 'purple' },
      abilityEffect: true,
      bubble: tim('happy', 'The Ark Is Taken is negated and discarded. Five Smooth Stones comes back, and its discard goes on.', atCard(stones), stones),
      actions: [
        { type: 'moveCard', card: ark, to: theirDiscard },
        { type: 'moveCard', card: stones, to: myBattleSide },
      ],
    },
    {
      id: 't5-stones-again',
      kind: 'opponent',
      route: { branch: 't5-hero', id: 'purple' },
      banner: THEIR_ONE_CHANCE,
      bubble: tim('happy', 'Five Smooth Stones is discarding their last character again. Special Initiative again, but they have nothing left.', atBanner, stones),
      actions: [],
    },
    // Then Five Smooth Stones' target, as lesson 2's Dagger: the learner puts
    // the Charioteers in the discard pile, regardless of their protection, and
    // the Sword follows the card it was on. The Sword alone is a legal target
    // in a real game; leaving it out keeps the routes to two.
    {
      id: 't5-stones-discard',
      kind: 'do',
      route: { branch: 't5-hero', id: 'purple' },
      banner: STONES_CHOOSE,
      leavesBattleByAbility: [philistineCharioteers],
      bubble: tim('question', 'Five Smooth Stones says: Discard an evil card in battle. Regardless of protect abilities. So discard the Charioteers.', atCard(philistineCharioteers), stones),
      allow: {
        moves: [
          { card: philistineCharioteers, from: theirBattleSide, to: theirDiscard },
          { card: philistineCharioteers, from: theirBattleSide, to: myDiscard },
        ],
      },
      expect: [{ type: 'cardInZone', card: philistineCharioteers, zone: 'discard', seat: OPPONENT }],
      notThatOne: [
        "Put the Philistine Charioteers in your opponent's discard pile.",
        "A discarded card goes to its owner's pile. Put the Charioteers in your opponent's.",
      ],
      notThisCard: [{ card: sword, line: 'Discard the Charioteers, and their Sword goes with them.', preview: sword }],
    },
    {
      // The table sends a weapon to the discard pile with its warrior, so the
      // Sword is there already and the runner skips this move (isApplied). It
      // stays for a table that is a version behind and leaves the Sword lying.
      id: 't5-sword',
      kind: 'opponent',
      route: { branch: 't5-hero', id: 'purple' },
      abilityEffect: true,
      bubble: tim('happy', "Ishbibenob's Sword goes with them, to their discard pile.", atZone('discard', OPPONENT), sword),
      actions: [{ type: 'moveCard', card: sword, to: { zone: 'discard', seat: OPPONENT } }],
    },
    {
      // The way taken first, then the other one, true on this route.
      id: 't5-how-stones',
      kind: 'say',
      route: { branch: 't5-hero', id: 'purple' },
      bubbles: [
        tim('happy', 'Five Smooth Stones works regardless of protect abilities.', undefined, stones),
        tim('happy', "Gideon with Strength would've won too: protection from harm doesn't stop strength.", undefined, strength),
      ],
    },
    {
      id: 't5-goal-gideon',
      kind: 'do',
      route: { branch: 't5-hero', id: 'gideon' },
      bubble: tim('question', T5_FIND_A_WAY, undefined, philistineCharioteers),
      // Named, so the table lays Strength on Gideon; 10 / 10 against 9 / 10 is winning.
      allow: { moves: [played(strength)] },
      expect: [inBattle(strength)],
      notThatOne: [
        'Play an enhancement from your hand, into battle with your Hero.',
        'Your enhancements are in your hand. Play one on your Hero.',
      ],
      notThisCard: [
        { card: joab, line: SECOND_HERO },
        { card: sibbechai, line: SECOND_HERO },
        notOnGideon(stones, 'Five Smooth Stones'),
        notOnGideon(royalParade, 'Royal Parade'),
        SLING_WAIT,
        KEEP_SON,
      ],
    },
    // Strength way: Gideon with Strength is 10 / 10 against 9 / 10, winning,
    // so the initiative is theirs. Strength has no ability, so the negate does
    // nothing to it (p. 58): The Ark Is Taken only discards it.
    {
      id: 't5-strength-war',
      kind: 'opponent',
      route: { branch: 't5-hero', id: 'gideon' },
      bubble: tim('surprised', `Gideon's winning, so it's their initiative. They play The Ark Is Taken ${EVIL_ENH}.`, atCard(ark), ark),
      actions: [{ type: 'playEnhancement', card: ark, on: philistineCharioteers }],
    },
    {
      id: 't5-strength-discarded',
      kind: 'opponent',
      route: { branch: 't5-hero', id: 'gideon' },
      abilityEffect: true,
      bubble: tim('sad', "The Ark Is Taken discards Strength. Gideon's 6 / 6 again, and losing.", atTotals, ark),
      actions: [{ type: 'moveCard', card: strength, to: myDiscard }],
    },
    negateTheirs('t5-strength-negate', 'gideon'),
    {
      // Negated, its discard is undone (p. 58), and Sling discards it, 0 / 3
      // and all. 6 / 6 + Strength 4 / 4 + Sling 4 / 2 is 14 / 12.
      id: 't5-strength-back',
      kind: 'opponent',
      route: { branch: 't5-hero', id: 'gideon' },
      abilityEffect: true,
      bubble: tim('happy', 'The Ark Is Taken is negated and discarded, so Strength comes back: 14 / 12 against 9 / 10.', atTotals, strength),
      actions: [
        { type: 'moveCard', card: ark, to: theirDiscard },
        { type: 'moveCard', card: strength, to: myBattleSide },
      ],
    },
    {
      // Make Bricks, held since turn 3, is pale green, and only here are the
      // Charioteers still in battle. Losing, they can't pass (p. 111): they
      // play nothing, and the battle resolves (p. 94).
      id: 't5-strength-pass',
      kind: 'opponent',
      route: { branch: 't5-hero', id: 'gideon' },
      bubble: tim('happy', "They don't have any other evil enhancements that match their black Charioteers, so they don't have anything to play.", undefined, philistineCharioteers),
      actions: [],
    },
    {
      id: 't5-how-strength',
      kind: 'say',
      route: { branch: 't5-hero', id: 'gideon' },
      bubbles: [
        tim('happy', 'Protection from harm stops abilities, not numbers.', atTotals),
        tim('happy', "Five Smooth Stones would've worked too, on a purple Hero: it says regardless of protect abilities.", atCard(stones)),
      ],
    },
    {
      id: 't5-win',
      kind: 'do',
      bubble: tim('question', 'You won the battle! Choose Win Battle.', atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Win Battle, next to the battle zone.', "You're winning this battle. Choose Win Battle."],
    },
    {
      // With Strength the Charioteers are still in battle, beaten by the
      // numbers; after Five Smooth Stones they are gone already. Sling
      // discarded their card either way.
      id: 't5-soul',
      kind: 'opponent',
      bubble: tim('happy', 'They give up a Lost Soul. Three rescued, one to go!', atZone('land-of-redemption', LEARNER), widow),
      actions: [
        { type: 'discard', card: philistineCharioteers },
        { type: 'chooseSoul', soul: widow },
      ],
    },
    {
      // The soul given up moved the table on to Discard. A Dominant works in any phase.
      id: 't5-son-of-god',
      kind: 'do',
      bubble: tim('question', "Now let's play Son of God: Negate and rescue a Lost Soul. Put it in your territory.", atCard(sonOfGod)),
      allow: { moves: [{ card: sonOfGod, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: sonOfGod, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Play Son of God by putting it in your territory.',
        'Son of God is in your hand. Put it in your territory.',
      ],
    },
    {
      id: 't5-rescue',
      kind: 'do',
      bubble: {
        ...tim('question', 'Your fourth soul wins the game. Rescue their last Lost Soul, from its menu or by moving it.', atCard(shutDoor)),
        hint: 'card-menu',
      },
      allow: {
        moves: [{ card: shutDoor, from: theirBondage, to: myRedemption }],
        menu: [{ card: shutDoor, from: theirBondage, item: 'rescue' }],
      },
      expect: [{ type: 'souls', seat: LEARNER, count: 4 }],
      notThatOne: [
        'Rescue their last Lost Soul from its menu, or move it to your Land of Redemption.',
        'The soul goes in your Land of Redemption, with your other three. Use its menu or move it.',
      ],
    },
    {
      // A Dominant is discarded once it is played (REG p. 103-104).
      id: 't5-son-discarded',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', "Four rescued! Son of God goes to your discard pile, as a Dominant does once it's played.", undefined, sonOfGod),
      actions: [{ type: 'moveCard', card: sonOfGod, to: myDiscard }],
    },
    {
      id: 'outro',
      kind: 'say',
      bubbles: [
        tim('happy', "That's the game! You've seen protection from both sides: getting past it, and using it yourself.", atZone('land-of-redemption', LEARNER)),
        tim('happy', "Protected from lone Heroes means a Hero who's alone can't touch that card: not with strength, abilities or enhancements.", undefined, pharaoh),
        tim('happy', "Protected from harm stops evil abilities on good cards, and good abilities on evil cards. Strength still counts.", undefined, bravery),
        tim('happy', 'Any card can be protected, not only characters, like the Lost Souls last lesson. Just read what comes after "from".'),
        tim('happy', "Next lesson, we'll learn about Fortresses, Artifacts and the Reserve. Good game!"),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Four Lost Souls rescued. You won again!'),
      learned: ['Protect', 'Banding', 'Harm', 'Regardless', 'Your own turn', 'Negate wars'],
    },
  ],
};

/**
 * Turn 3 when the learner, after Bravery, passes with Your init instead of
 * playing Royal Parade (Tim, 12/03): 13 / 6 against 6 / 8, both defeated.
 * Neither side plays more, so the battle ends in mutual destruction: every
 * character is discarded and the rescue still succeeds (REG p. 112). The
 * learner discards their own Hero, as in lesson 1, then wins the battle; the
 * shared t3-soul discards the Charioteers and gives up the soul. One route
 * for each Hero, as the one discarded is whichever attacked.
 */
function mutualDestruction(hero: CardRef, key: string): Step[] {
  const route = { branch: 't3-finish', id: `mutual-${key}` };
  return [
    {
      id: `t3-mutual-${key}`,
      kind: 'opponent',
      route,
      bubble: tim('sad', "You passed, and so did they, so both are discarded by mutual destruction. The rescue still succeeds!", atTotals, hero),
      actions: [{ type: 'takePassedInitiative' }],
    },
    {
      id: `t3-mutual-discard-${key}`,
      kind: 'do',
      route,
      bubble: tim('question', `${hero.name} gave everything. Put him in your discard pile.`, atCard(hero)),
      allow: { moves: [{ card: hero, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: hero, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        `Take ${hero.name} out of the battle and put him in your discard pile.`,
        "A defeated character goes to its owner's discard pile. Put him in yours.",
      ],
      notThisCard: [KEEP_SON],
    },
    {
      id: `t3-mutual-win-${key}`,
      kind: 'do',
      route,
      bubble: tim('question', 'The rescue succeeded even though your Hero was discarded, so you won the battle! Choose Win Battle.', atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
    },
  ];
}

/**
 * Turn 3's trap, for the Hero who attacked (Make Bricks takes whichever one
 * is in battle, so each Hero has a route, with the same lines). Royal Parade
 * makes him 9 / 9 against 6 / 8, winning, so the initiative is theirs: they
 * play Make Bricks (8 / 12), whose "Underdeck a hero" would take the
 * learner's last Hero. Special Initiative comes first (p. 122): only an
 * enhancement that interrupts or negates, and the learner holds none. Then
 * the Hero goes under the deck, and the battle stays open. BaboonyTim says
 * why, and the rewind puts back the Hero, Royal Parade and Make Bricks, to
 * the enhancement choice. Every line comes before the rewind: the route is
 * forgotten once it lands.
 */
function royalParadeFirst(hero: CardRef, key: string): Step[] {
  const route = { branch: 't3-order', id: `royal-parade-first-${key}` };
  return [
    {
      id: `t3-bricks-${key}`,
      kind: 'opponent',
      route,
      bubble: tim('surprised', `Your strength 9 beats their toughness 8, so they play Make Bricks ${EVIL_ENH}: Underdeck a hero. Cannot be prevented.`, undefined, makeBricks),
      actions: [{ type: 'playEnhancement', card: makeBricks, on: egyptianCharioteers }],
    },
    {
      // Nothing is allowed: the learner holds nothing that interrupts or
      // negates, so Next is the only way on. Bravery and Son of God are what
      // they'd likely try, and each has its reason.
      id: `t3-special-${key}`,
      kind: 'do',
      route,
      optional: true,
      banner: ONE_CHANCE,
      bubble: tim('question', "It'd take your last Hero, so you get Special Initiative. You don't have a negate or interrupt to stop it, so choose Next.", atBanner, makeBricks),
      allow: {},
      expect: [{ type: 'anyOf', of: [] }],
      notThatOne: [
        "You don't have an enhancement that interrupts or negates. Choose Next.",
        'Special Initiative only lets you play an enhancement that interrupts or negates. Choose Next.',
      ],
      notThisCard: [
        { card: bravery, line: 'Bravery of David protects, and Special Initiative only lets you play an enhancement that interrupts or negates.' },
        { card: sonOfGod, line: "Dominants can't be played in Special Initiative." },
      ],
    },
    {
      id: `t3-underdeck-${key}`,
      kind: 'opponent',
      route,
      abilityEffect: true,
      leavesBattleByAbility: [hero],
      bubble: tim('sad', 'Make Bricks sends your Hero to the bottom of your deck. He was your only Hero in battle, so the rescue fails.', atZone('deck', LEARNER), makeBricks),
      actions: [{ type: 'underdeck', card: hero }],
    },
    {
      id: `t3-harm-${key}`,
      kind: 'say',
      route,
      bubbles: [
        tim('sad', "That's called harm: an evil card's ability targeting your Hero. Playing Bravery of David first would've protected him.", undefined, bravery),
        tim('happy', "Let's take that back. Your Hero returns to the battle, and you can choose again."),
      ],
    },
    { id: `t3-take-back-${key}`, kind: 'rewind', route, to: 't3-enhance' },
  ];
}
