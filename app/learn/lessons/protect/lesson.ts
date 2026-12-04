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
//                battle they're protected from harm. Five Smooth Stones
//                discards them regardless, or Abishai with Shields of Gold
//                beats them by the numbers. Son of God takes the fourth. 4 / 0-2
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
//   - Harm: an ability on a card of the opposite alignment targeting a card
//     (p. 109). Make Bricks on a Hero, Five Smooth Stones on the Charioteers,
//     and Christian Martyr (an evil Dominant) are harm.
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
  ABISHAI,
  AHOLIAB,
  BENAIAH,
  BEZALEL,
  BRAVERY_OF_DAVID,
  CALEB,
  CHRISTIAN_MARTYR,
  EGYPTIAN_CHARIOTEERS,
  ELEAZAR,
  FIVE_SMOOTH_STONES,
  GRAY_BLOCKER_BIG,
  GRAY_BLOCKER_SMALL,
  HANDS_HELD_UP,
  HEROD_AGRIPPA,
  HEROD_ARCHELAUS,
  HUSHAI,
  ISHBIBENOBS_SWORD,
  JOAB,
  JOCHEBED,
  JONATHANS_ARROWS,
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
  SHIELDS_OF_GOLD,
  SIBBECHAI,
  SON_OF_GOD_NEGATE,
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
//   - The learner never holds Jonathan's Arrows before turn 5: on turn 3 it
//     would answer Make Bricks in Special Initiative and spoil the trap.
//   - Turn 4: the Philistine Charioteers and Ishbibenob's Sword come in its
//     draw, with Moses; none of its Heroes can band.
//   - Its Land of Bondage holds a soul at the start of turns 1 and 3, and two
//     at the start of turn 5. Christian Martyr is never drawn: turn 3 shows
//     it in the preview.
//   - The learner's Land of Bondage holds two souls, one for each of the
//     opponent's turns that may cost one.
//   - Hands are eight or fewer at the end of each turn, both seats.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand. Shields
  // of Gold waits in hand for turn 5 (the lines save it on turns 1 and 3), so
  // that turn's draw has room for Jonathan's Arrows.
  LOST_SOUL_PRISONER, LOST_SOUL_CAPTIVE,
  JOAB, SIBBECHAI, LOYALTY_OF_JONATHAN, ROYAL_PARADE, GRAY_BLOCKER_BIG, GRAY_BLOCKER_SMALL, SON_OF_GOD_NEGATE, SHIELDS_OF_GOLD,
  // Turn 3: protection from harm, and two Herods for turn 4's block.
  BRAVERY_OF_DAVID, HEROD_ARCHELAUS, HEROD_AGRIPPA,
  // Turn 5: Abishai and Five Smooth Stones, with Shields of Gold the two ways
  // past the Charioteers' protection, and Jonathan's Arrows for the negate war.
  ABISHAI, FIVE_SMOOTH_STONES, JONATHANS_ARROWS,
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
const abishai = mine(ABISHAI);
const loyalty = mine(LOYALTY_OF_JONATHAN);
const royalParade = mine(ROYAL_PARADE);
const bravery = mine(BRAVERY_OF_DAVID);
const stones = mine(FIVE_SMOOTH_STONES);
const shields = mine(SHIELDS_OF_GOLD);
const bigBlocker = mine(GRAY_BLOCKER_BIG);
const smallBlocker = mine(GRAY_BLOCKER_SMALL);
const archelaus = mine(HEROD_ARCHELAUS);
const agrippa = mine(HEROD_AGRIPPA);
const sonOfGod = mine(SON_OF_GOD_NEGATE);
const arrows = mine(JONATHANS_ARROWS);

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
const winning = { type: 'battleWinning', seat: LEARNER } as const;
/** Each Hero, from the hand or the territory, into battle. */
const intoBattle = (...heroes: CardRef[]) => heroes.flatMap((card) => [
  { card, from: myHand, to: myBattleSide },
  { card, from: myTerritory, to: myBattleSide },
]);
/** Either 6 / 6. */
const heroesIntoBattle = intoBattle(joab, sibbechai);
/** An enhancement from the hand, played on the Hero in battle. */
const played = (card: CardRef) => ({ card, from: myHand, to: myBattleSide });

// Where each side keeps its characters, as in the earlier lessons: Heroes in
// a row along the top of a territory, Evil Characters in a row below and to
// the side (a phone's territory is one card tall, so there the rows are one
// line). A character back from battle lands where the table puts it, and the
// script slides it to its row.
const HERO_ROW = [
  { x: 0.03, y: 0.05 },
  { x: 0.12, y: 0.05 },
];
const EVIL_ROW = [
  { x: 0.33, y: 0.45 },
  { x: 0.42, y: 0.45 },
];
const THEIR_HERO_ROW = [
  { x: 0.42, y: 0.3 },
  { x: 0.51, y: 0.3 },
  { x: 0.6, y: 0.3 },
  { x: 0.69, y: 0.3 },
];
const THEIR_EVIL_ROW = [{ x: 0.33, y: 0.63 }];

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
// Shields of Gold is in hand from the deal: on a step where a gray blocker
// might want an enhancement, and on turns 1 and 3, where it would be a second
// Royal Parade (a weapon, it could be equipped in Preparation too).
const SHIELDS_ON_A_BLOCKER = { card: shields, line: "An Evil Character can't use a good enhancement." };
const SAVE_SHIELDS = { card: shields, line: 'Save Shields of Gold for a later battle.', preview: shields };
// Jonathan's Arrows before the war it is for. On Abishai it would take both
// sides out (11 / 9 against 9 / 10); kept, it answers their enhancement.
const ARROWS_WAIT = { card: arrows, line: "Jonathan's Arrows negates an evil enhancement. You should keep it for when they play one.", preview: arrows };
// Royal Parade is still in hand on turn 5 only after turn 3's mutual
// destruction. It would win by the numbers like Shields of Gold; the script's
// turn 5 lines are written for Shields, so it is answered honestly.
const PARADE_KEEP = { card: royalParade, line: 'Keep Royal Parade this time. Try Five Smooth Stones or Shields of Gold.', preview: royalParade };
// On t5-short a 6 / 6 already has Shields of Gold: Royal Parade would make 11 / 11 against 9 / 10.
const PARADE_SHORT = { card: royalParade, line: 'Royal Parade would win too: your strength 11 against their toughness 10. This time, try Five Smooth Stones.', preview: royalParade };
// The other way past their protection, tried while their negate stands.
const ANSWER_THEIRS = "This time, answer The Ark Is Taken first: negate it with Jonathan's Arrows.";

/**
 * Turn 5, either way of the negate war: the learner is losing, so the
 * initiative is theirs again, and Jonathan's Arrows negates The Ark Is Taken.
 * Their protection is on the Charioteers, not on their enhancement (p. 53).
 * With their card spent, the other way would win too (Stones; Shields on
 * Abishai), so the refusal says "this time", not "won't work". One step on
 * each route, so each route's steps follow its branch.
 */
const negateTheirs = (id: string, route: 'stones' | 'shields'): DoStep => ({
  id,
  kind: 'do',
  route: { branch: 't5-target', id: route },
  bubble: tim('question', `Jonathan's Arrows ${GOOD_ENH} says: Negate an Evil Enhancement. Play it to negate The Ark Is Taken.`, atCard(arrows)),
  allow: { moves: [played(arrows)] },
  expect: [inBattle(arrows)],
  notThatOne: [
    "Play Jonathan's Arrows on your Hero: put it into battle with him.",
    "Jonathan's Arrows is in your hand. Put it into battle to negate The Ark Is Taken.",
  ],
  notThisCard: [
    { card: stones, line: ANSWER_THEIRS },
    { card: shields, line: ANSWER_THEIRS },
    { card: joab, line: SECOND_HERO },
    { card: sibbechai, line: SECOND_HERO },
    { card: abishai, line: SECOND_HERO },
    KEEP_SON,
  ],
});
// Never "held him" (Tim, 12/03): say what the block could have done.
const HELD_BY_THE_BIG_ONE = "Prison Keepers could have potentially blocked Caleb if they didn't have any enhancements to play.";
// Tim's words (12/03).
const HELD_BY_ARCHELAUS = 'Herod Archelaus could have potentially blocked him because Moses was a lone hero and Herod Archelaus is protected from lone heroes.';
const THEY_END_TURN = "They don't have anything else to do, so they end their turn.";

const END_TURN_NOT = ["That's everything for this turn. Choose End Turn.", 'End Turn hands the game to your opponent. Choose it now.'];
const SOUL_NOT = ['Pick one of your Lost Souls to give up.', "Any of your Lost Souls will do. They're all worth the same."];
const WIN_NOT = ['Not that one. Choose Win Battle, next to the battle zone.', "The battle's yours. Choose Win Battle."];

// The lines that stay up while the learner runs a turn of their own from
// turn 3 on: one says what the turn is for, and nothing points at the phase
// bar (the spec, "How choices work"). The attack step keeps the same words
// and rings the souls at stake, so nothing is said twice. Turn 3's shows a
// Herod in the preview, turn 5's Son of God: the card each one names.
// Tim's words (12/03), for turn 3's phases.
const TURN_3_GOAL = "These new evil characters should be useful for blocking on their turn! Now let's rescue another soul! Move the phase to battle!";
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
        tim('happy', "Last time was Lost Souls. Today it's protect: cards you can't touch, and how to get past them."),
        tim('happy', "You'll run your own turns now and make more of the calls. First to rescue four Lost Souls wins."),
      ],
    },

    // --- Turn 1, learner: Pharaoh, and a band against protection -------------
    // The learner moves the phase bar, one phase a step. The table opens on
    // Draw, and the player who goes first draws nothing.
    {
      id: 't1-upkeep',
      kind: 'do',
      bubble: tim('question', "It's your turn, and this time you move the phase bar yourself. Go on to Upkeep.", atControl('phase-bar')),
      allow: {},
      expect: [{ type: 'phase', phase: 'upkeep' }],
      notThatOne: [
        "The phase bar's yours now. Go on to Upkeep.",
        "There's a soul to rescue first. Move the phase bar on to Upkeep.",
      ],
    },
    {
      id: 't1-preparation',
      kind: 'do',
      bubble: tim('question', 'Nothing happens in Upkeep today, so go on to Preparation.', atControl('phase-bar')),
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
        SAVE_SHIELDS,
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
        SAVE_SHIELDS,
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
        tim('sad', "The numbers say 6, but against him a lone Hero's strength counts as zero because he's protected from you.", atTotals, pharaoh),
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
      bubble: tim('question', `Pharaoh's strength 6 beats your Hero's toughness 6, so the initiative is yours. Pick a good enhancement ${GOOD_ENH} to play.`, undefined, pharaoh),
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
        SAVE_SHIELDS,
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
      notThisCard: [SAVE_SHIELDS, KEEP_SON],
    },
    {
      // From here the table's own banner is right again: 14 / 14 against 6 / 6.
      id: 't1-band-numbers',
      kind: 'say',
      bubbles: [
        tim('happy', "Two Heroes now, so neither one's alone. All your strength counts: 14 against Pharaoh's toughness 6.", atTotals, pharaoh),
      ],
    },
    {
      id: 't1-win',
      kind: 'do',
      bubble: tim('question', "Pharaoh's strength 6 can't beat your toughness 14, and they pass. Choose Win Battle.", atControl('win-battle'), pharaoh),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: [
        'Not that one. Choose Win Battle, next to the battle zone.',
        "Your band beats Pharaoh, so the battle's yours. Choose Win Battle.",
      ],
    },
    {
      id: 't1-soul',
      kind: 'opponent',
      bubble: tim('happy', "Pharaoh's defeated, and they give up their Lost Soul. One rescued, three to go!", atZone('land-of-redemption', LEARNER), pharaoh),
      actions: [
        { type: 'discard', card: pharaoh },
        { type: 'chooseSoul', soul: lostBoy },
        { type: 'arrange', card: joab, at: HERO_ROW[0] },
        { type: 'arrange', card: sibbechai, at: HERO_ROW[1] },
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
        { type: 'playToTerritory', card: aaron, at: THEIR_HERO_ROW[0] },
        { type: 'playToTerritory', card: bezalel, at: THEIR_HERO_ROW[1] },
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
        SHIELDS_ON_A_BLOCKER,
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
      // Shields of Gold is a good one, so there's nothing: "Your init" passes back.
      id: 't2-big-yours',
      kind: 'do',
      route: { branch: 't2-block', id: 'big' },
      banner: THEY_PASSED,
      bubble: tim('question', "They passed, so the initiative comes to you. You've no evil enhancement to play, so choose Your init to pass.", atControl('pass-initiative'), bigBlocker),
      allow: { controls: ['pass-initiative'] },
      expect: [{ type: 'initiativePassed', by: LEARNER }],
      notThatOne: [
        'Choose Your init on the toolbar to pass the initiative back.',
        "You've nothing to play here, so pass: choose Your init.",
      ],
      notThisCard: [SHIELDS_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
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
        { type: 'arrange', card: caleb, at: THEIR_HERO_ROW[2] },
        { type: 'arrange', card: bigBlocker, at: EVIL_ROW[0] },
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
      notThisCard: [SECOND_BLOCKER, NO_GOOD_ENHANCEMENT, SHIELDS_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't2-small-lost',
      kind: 'do',
      route: { branch: 't2-block', id: 'small' },
      bubble: tim('sad', 'Caleb won this one. Choose Battle Lost.', atControl('battle-lost'), caleb),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Caleb won this battle. Choose Battle Lost.'],
      notThisCard: [SECOND_BLOCKER, NO_GOOD_ENHANCEMENT, SHIELDS_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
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
      // Caleb came from their hand, so he goes to his place in their Heroes' row.
      id: 't2-small-held',
      kind: 'opponent',
      route: { branch: 't2-block', id: 'small' },
      abilityEffect: true,
      bubble: tim('sad', HELD_BY_THE_BIG_ONE, undefined, bigBlocker),
      actions: [{ type: 'arrange', card: caleb, at: THEIR_HERO_ROW[2] }],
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
      actions: [{ type: 'arrange', card: caleb, at: THEIR_HERO_ROW[2] }],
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
      notThatOne: ['Nothing needs to go down this turn. Go on to Battle.', "There's a soul to rescue first. Move the phase bar on to Battle."],
      notThisCard: [
        { card: joab, line: NOT_YET },
        { card: sibbechai, line: NOT_YET },
        { card: bravery, line: IN_BATTLE },
        { card: royalParade, line: IN_BATTLE },
        { card: archelaus, line: KEEP_HIM },
        { card: agrippa, line: KEEP_HIM },
        SAVE_SHIELDS,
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
        SAVE_SHIELDS,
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
      bubble: tim('question', 'Some evil cards can take a Hero out of battle (known as harm). Think about what they could do next, then play an enhancement.', undefined, egyptianCharioteers),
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
        SAVE_SHIELDS,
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
        tim('happy', `Your Hero's protected from harm now, even from Christian Martyr ${EVIL_DOM}, an evil Dominant.`, undefined, christianMartyr),
      ],
    },
    {
      // No action: they pass. The table's own banner would go on naming them.
      id: 't3-pass',
      kind: 'opponent',
      banner: THEY_PASSED,
      bubble: tim('happy', 'They pass, so the initiative comes back to you.', atBanner),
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
      notThisCard: [SAVE_SHIELDS, KEEP_SON],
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
      bubble: tim('question', "Their strength 6 can't beat his toughness 9, and they pass. Choose Win Battle.", atControl('win-battle'), egyptianCharioteers),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
    },
    {
      // A Hero that came back from the deck in a trap has no spot to go home
      // to, so both go to their places in the row.
      id: 't3-soul',
      kind: 'opponent',
      bubble: tim('happy', 'The Charioteers are defeated, and they give up their Lost Soul. Two rescued, two to go! (Normally, games are played to 5 Lost Souls.)', atZone('land-of-redemption', LEARNER), egyptianCharioteers),
      actions: [
        { type: 'discard', card: egyptianCharioteers },
        { type: 'chooseSoul', soul: shepherds },
        { type: 'arrange', card: joab, at: HERO_ROW[0] },
        { type: 'arrange', card: sibbechai, at: HERO_ROW[1] },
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
        tim('happy', "Bravery of David kept your Hero protected so their Make Bricks wouldn't have been able to stop them.", undefined, makeBricks),
        tim('happy', "Make Bricks can't be prevented, but that only gets it past a prevent, not past protection.", undefined, makeBricks),
      ],
    },
    {
      id: 't3-end-turn',
      kind: 'do',
      bubble: tim('question', 'Nothing else to do this turn. Choose End Turn.', atControl('end-turn')),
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
        { type: 'playToTerritory', card: philistineCharioteers, at: THEIR_EVIL_ROW[0] },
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
        SHIELDS_ON_A_BLOCKER,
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
        tim('happy', 'Herod Archelaus is protected from any enhancements Moses uses and protected from dying by the numbers.', undefined, archelaus),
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
      bubble: tim('question', "They passed, so the initiative comes to you. You've no evil enhancement to play, so choose Your init to pass.", atControl('pass-initiative'), archelaus),
      allow: { controls: ['pass-initiative'] },
      expect: [{ type: 'initiativePassed', by: LEARNER }],
      notThatOne: [
        'Choose Your init on the toolbar to pass the initiative back.',
        "You've nothing to play here, so pass: choose Your init.",
      ],
      notThisCard: [SHIELDS_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't4-archelaus-over',
      kind: 'opponent',
      route: { branch: 't4-block', id: 'archelaus' },
      bubble: tim('happy', "Neither of you has anything to play, so the battle ends. Nobody's rescued."),
      actions: [
        { type: 'takePassedInitiative' },
        { type: 'concedeBattle', as: 'attacker' },
        { type: 'arrange', card: moses, at: THEIR_HERO_ROW[3] },
        { type: 'arrange', card: archelaus, at: EVIL_ROW[1] },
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
      notThisCard: [secondBlocker(archelaus), SECOND_BLOCKER, secondBlocker(smallBlocker), SHIELDS_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't4-agrippa-lost',
      kind: 'do',
      route: { branch: 't4-block', id: 'agrippa' },
      bubble: tim('sad', 'Moses won this one. Choose Battle Lost.', atControl('battle-lost'), moses),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Moses won this battle. Choose Battle Lost.'],
      notThisCard: [secondBlocker(archelaus), SECOND_BLOCKER, secondBlocker(smallBlocker), SHIELDS_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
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
      actions: [{ type: 'arrange', card: moses, at: THEIR_HERO_ROW[3] }],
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
      notThisCard: [secondBlocker(archelaus), secondBlocker(agrippa), secondBlocker(smallBlocker), SHIELDS_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't4-big-lost',
      kind: 'do',
      route: { branch: 't4-block', id: 'big' },
      bubble: tim('sad', 'Moses won this one. Choose Battle Lost.', atControl('battle-lost'), moses),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Moses won this battle. Choose Battle Lost.'],
      notThisCard: [secondBlocker(archelaus), secondBlocker(agrippa), secondBlocker(smallBlocker), SHIELDS_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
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
      actions: [{ type: 'arrange', card: moses, at: THEIR_HERO_ROW[3] }],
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
      notThisCard: [secondBlocker(archelaus), secondBlocker(agrippa), SECOND_BLOCKER, SHIELDS_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't4-small-lost',
      kind: 'do',
      route: { branch: 't4-block', id: 'small' },
      bubble: tim('sad', 'Moses won this one. Choose Battle Lost.', atControl('battle-lost'), moses),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Moses won this battle. Choose Battle Lost.'],
      notThisCard: [secondBlocker(archelaus), secondBlocker(agrippa), SECOND_BLOCKER, SHIELDS_ON_A_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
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
      actions: [{ type: 'arrange', card: moses, at: THEIR_HERO_ROW[3] }],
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
      actions: [{ type: 'arrange', card: moses, at: THEIR_HERO_ROW[3] }],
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
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(abishai, stones, arrows)), dim: false },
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
      // A choice, as on turn 1: Abishai down or kept in hand. Shields of Gold
      // stays in hand by a guardrail; it's a weapon, so the line grants it
      // could be equipped now.
      id: 't5-to-battle',
      kind: 'do',
      bubble: tim('question', TURN_5_GOAL, undefined, sonOfGod),
      allow: { moves: [{ card: abishai, from: myHand, to: myTerritory }] },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: ['Put Abishai in your territory if you like, then go on to Battle.', "When you're ready, move the phase bar on to Battle."],
      notThisCard: [
        { card: joab, line: NOT_YET },
        { card: sibbechai, line: NOT_YET },
        { card: abishai, line: NOT_YET },
        { card: shields, line: 'You could equip it now, but keep Shields of Gold for the battle.' },
        { card: royalParade, line: IN_BATTLE },
        { card: stones, line: IN_BATTLE },
        { card: arrows, line: "Keep Jonathan's Arrows in your hand for now. It negates an evil enhancement.", preview: arrows },
        KEEP_SON,
      ],
    },
    {
      // A choice: any of the three, from the hand or the territory.
      id: 't5-attack',
      kind: 'do',
      bubble: tim('question', 'Put one of your Heroes into battle to attack.', atCards(widow, shutDoor), sonOfGod),
      allow: { moves: intoBattle(joab, sibbechai, abishai) },
      expect: [{ type: 'anyOf', of: [inBattle(joab), inBattle(sibbechai), inBattle(abishai)] }],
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
        { card: shields, line: ATTACK_FIRST },
        { card: arrows, line: ATTACK_FIRST },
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
      // Against a 6 / 6 or Abishai's 8 / 8 alike, so the line names their
      // numbers and the totals show the learner's (the spec's exception).
      id: 't5-numbers',
      kind: 'say',
      bubbles: [
        tim('happy', "Their Charioteers carry an evil weapon, so in battle they're protected from harm.", atCards(philistineCharioteers, sword), philistineCharioteers),
        tim('sad', "Their strength 9 beats your Hero's toughness, and his strength can't beat their toughness 10.", atTotals, philistineCharioteers),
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
        tim('happy', "Protected from harm stops most abilities on your cards. But protection from harm doesn't stop dying by the numbers.", atTotals, philistineCharioteers),
        tim('happy', 'We can beat them two ways: finding a way around their protection or trying to win a battle by the numbers.', atTotals, philistineCharioteers),
      ],
    },
    {
      // The goal, not a card. It ends when the learner is winning (Abishai
      // with Shields of Gold, 10 / 10 against 9 / 10), when Shields of Gold
      // leaves a 6 / 6 short (8 / 8: a nudge), or when Five Smooth Stones is
      // played. Either way, their card answers it: the negate war.
      id: 't5-goal',
      kind: 'do',
      bubble: tim('question', "You're losing, so it's your move. Find a way to win this battle.", undefined, philistineCharioteers),
      allow: { moves: [played(stones), played(shields)] },
      expect: [{
        type: 'anyOf',
        of: [winning, { type: 'allOf', of: [inBattle(shields), not(winning), not(inBattle(stones))] }, inBattle(stones)],
      }],
      notThatOne: [
        'Play an enhancement from your hand, into battle with your Hero.',
        'Your enhancements are in your hand. Play one on your Hero.',
      ],
      notThisCard: [
        { card: joab, line: SECOND_HERO },
        { card: sibbechai, line: SECOND_HERO },
        { card: abishai, line: SECOND_HERO },
        ARROWS_WAIT,
        PARADE_KEEP,
        KEEP_SON,
      ],
    },
    {
      id: 't5-nudge',
      kind: 'branch',
      routes: [{ id: 'short', when: { type: 'allOf', of: [inBattle(shields), not(inBattle(stones)), not(winning)] } }],
    },
    {
      // A 6 / 6 with Shields of Gold is 8 / 8 against 9 / 10. Stones is what's left.
      id: 't5-short',
      kind: 'do',
      route: { branch: 't5-nudge', id: 'short' },
      bubble: tim('question', 'Still short: your strength 8 against their toughness 10. What else do you hold?', atTotals, philistineCharioteers),
      allow: { moves: [played(stones)] },
      expect: [inBattle(stones)],
      notThatOne: ['Play another enhancement on your Hero.', 'Look at what you hold. Another enhancement goes into battle with your Hero.'],
      notThisCard: [ARROWS_WAIT, PARADE_SHORT, KEEP_SON],
    },
    {
      // Short, the learner has played Stones as well: the Stones way.
      id: 't5-target',
      kind: 'branch',
      routes: [
        { id: 'stones', when: inBattle(stones) },
        { id: 'shields', when: inBattle(shields) },
      ],
    },
    // The negate war (Tim, 12/03: "have the black enhancement negate and
    // discard the good enhancement so both battles would need the negate").
    //
    // Stones way: Five Smooth Stones is taking their last character, so they
    // get Special Initiative (p. 122), and The Ark Is Taken negates it (and
    // so both its effect and its ability) and discards it.
    {
      id: 't5-stones-war',
      kind: 'opponent',
      route: { branch: 't5-target', id: 'stones' },
      banner: THEIR_ONE_CHANCE,
      bubble: tim('surprised', `Five Smooth Stones would discard their last character, so they get Special Initiative. They play The Ark Is Taken ${EVIL_ENH}.`, atCard(ark), ark),
      actions: [{ type: 'playEnhancement', card: ark, on: philistineCharioteers }],
    },
    {
      id: 't5-stones-negated',
      kind: 'opponent',
      route: { branch: 't5-target', id: 'stones' },
      abilityEffect: true,
      bubble: tim('sad', 'The Ark Is Taken negates Five Smooth Stones and discards it. Their Charioteers stay in battle.', atCard(philistineCharioteers), ark),
      actions: [{ type: 'moveCard', card: stones, to: myDiscard }],
    },
    negateTheirs('t5-stones-negate', 'stones'),
    // Negating their negate undoes it: the card it moved comes back to battle
    // (p. 58), and Five Smooth Stones' discard reactivates (p. 6), which gives
    // them Special Initiative again (p. 122). The stamp goes with the battle.
    {
      id: 't5-stones-back',
      kind: 'opponent',
      route: { branch: 't5-target', id: 'stones' },
      abilityEffect: true,
      bubble: tim('happy', 'The Ark Is Taken is negated, so its negate never happened. Five Smooth Stones comes back, and its discard goes on.', atCard(ark), stones),
      actions: [
        { type: 'setNote', card: ark, text: 'Negated' },
        { type: 'moveCard', card: stones, to: myBattleSide },
      ],
    },
    {
      id: 't5-stones-again',
      kind: 'opponent',
      route: { branch: 't5-target', id: 'stones' },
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
      route: { branch: 't5-target', id: 'stones' },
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
      // The table leaves a weapon lying in the battle when its warrior is
      // moved to a discard pile, so the script takes it after him.
      id: 't5-sword',
      kind: 'opponent',
      route: { branch: 't5-target', id: 'stones' },
      abilityEffect: true,
      bubble: tim('happy', "Ishbibenob's Sword goes with them, to their discard pile.", atZone('discard', OPPONENT), sword),
      actions: [{ type: 'moveCard', card: sword, to: { zone: 'discard', seat: OPPONENT } }],
    },
    // Shields way: Abishai with Shields of Gold is 10 / 10 against 9 / 10,
    // winning, so the initiative is theirs. Shields has no ability, so the
    // negate does nothing to it (p. 58): The Ark Is Taken only discards it.
    {
      id: 't5-shields-war',
      kind: 'opponent',
      route: { branch: 't5-target', id: 'shields' },
      bubble: tim('surprised', `Abishai's winning, so the initiative is theirs. They play The Ark Is Taken ${EVIL_ENH}.`, atCard(ark), ark),
      actions: [{ type: 'playEnhancement', card: ark, on: philistineCharioteers }],
    },
    {
      id: 't5-shields-discarded',
      kind: 'opponent',
      route: { branch: 't5-target', id: 'shields' },
      abilityEffect: true,
      bubble: tim('sad', "The Ark Is Taken discards Shields of Gold. Abishai's 8 / 8 again, and losing.", atTotals, ark),
      actions: [{ type: 'moveCard', card: shields, to: myDiscard }],
    },
    negateTheirs('t5-shields-negate', 'shields'),
    {
      // 8 / 8 + Shields of Gold 2 / 2 + Jonathan's Arrows 3 / 1 is 13 / 11.
      id: 't5-shields-back',
      kind: 'opponent',
      route: { branch: 't5-target', id: 'shields' },
      abilityEffect: true,
      bubble: tim('happy', 'The Ark Is Taken is negated, so its discard never happened. Shields of Gold is back: 13 / 11 against 9 / 13.', atTotals, shields),
      actions: [
        { type: 'setNote', card: ark, text: 'Negated' },
        { type: 'moveCard', card: shields, to: myBattleSide },
      ],
    },
    // Each route says its own way past first, then the other one, true for
    // that route. The numbers differ by route, so the lines name none.
    {
      id: 't5-how',
      kind: 'branch',
      routes: [
        { id: 'stones-abishai', when: { type: 'allOf', of: [inBattle(stones), inBattle(abishai)] } },
        { id: 'stones-six', when: inBattle(stones) },
        { id: 'shields-abishai', when: inBattle(shields) },
      ],
    },
    {
      // Abishai with Shields of Gold, 10 / 10, would have beaten their 9 / 10 too.
      id: 't5-how-stones-abishai',
      kind: 'say',
      route: { branch: 't5-how', id: 'stones-abishai' },
      bubbles: [
        tim('happy', 'Five Smooth Stones works regardless of protect abilities.', undefined, stones),
        tim('happy', "Shields of Gold would've worked too: protection from harm stops abilities, not strength.", atCard(shields)),
      ],
    },
    {
      // A 6 / 6 with Shields of Gold is 8 / 8: short. Abishai with it is 10 / 10.
      id: 't5-how-stones-six',
      kind: 'say',
      route: { branch: 't5-how', id: 'stones-six' },
      bubbles: [
        tim('happy', 'Five Smooth Stones works regardless of protect abilities.', undefined, stones),
        tim('happy', "Protection from harm doesn't stop strength. With Abishai, Shields of Gold would've won too.", undefined, shields),
      ],
    },
    {
      // Abishai with Shields of Gold, 10 / 10 against 9 / 10: winning, so the
      // initiative is theirs. Make Bricks, held since turn 3, is pale green,
      // and only here are the Charioteers still in battle when they pass.
      id: 't5-shields-pass',
      kind: 'opponent',
      route: { branch: 't5-how', id: 'shields-abishai' },
      bubble: tim('happy', "They've no other evil enhancement that matches their black Charioteers, so they pass.", undefined, philistineCharioteers),
      actions: [],
    },
    {
      id: 't5-how-shields-abishai',
      kind: 'say',
      route: { branch: 't5-how', id: 'shields-abishai' },
      bubbles: [
        tim('happy', 'Protection from harm stops abilities, not numbers.', atTotals),
        tim('happy', "Five Smooth Stones would've worked too: it says regardless of protect abilities.", atCard(stones)),
      ],
    },
    {
      id: 't5-win',
      kind: 'do',
      bubble: tim('question', "The battle's yours. Choose Win Battle.", atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Win Battle, next to the battle zone.', "You're winning this battle. Choose Win Battle."],
    },
    {
      // With Shields of Gold the Charioteers are still in battle, beaten by
      // the numbers; after Five Smooth Stones they are gone already.
      id: 't5-soul',
      kind: 'opponent',
      bubble: tim('happy', 'They give up a Lost Soul. Three rescued, one to go!', atZone('land-of-redemption', LEARNER), widow),
      actions: [
        { type: 'discard', card: philistineCharioteers },
        // Their negated card has nothing left to use it (p. 94).
        { type: 'discard', card: ark },
        { type: 'chooseSoul', soul: widow },
      ],
    },
    {
      // The soul given up moved the table on to Discard. A Dominant works in any phase.
      id: 't5-son-of-god',
      kind: 'do',
      bubble: tim('question', 'Now for Son of God: Negate and rescue a Lost Soul. Play it: put it in your territory.', atCard(sonOfGod)),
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
        tim('happy', 'Next lesson: Fortresses, Artifacts and the Reserve. Good game!'),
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
      bubble: tim('sad', "You passed, and so do they, so both are discarded by mutual destruction. The rescue still succeeds!", atTotals, hero),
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
      bubble: tim('question', 'The rescue succeeded even though your Hero was discarded, so the battle is yours. Choose Win Battle.', atControl('win-battle')),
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
        'You hold no enhancement that interrupts or negates. Choose Next.',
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
        tim('sad', "That was harm: an evil card's ability targeting your Hero. Bravery of David first would've protected him.", undefined, bravery),
        tim('happy', "Let's take that back. Your Hero comes back: choose again."),
      ],
    },
    { id: `t3-take-back-${key}`, kind: 'rewind', route, to: 't3-enhance' },
  ];
}
