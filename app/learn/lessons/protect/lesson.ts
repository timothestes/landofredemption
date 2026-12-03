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
//     script carries on after them (turn 2's block).
//   - Catch: a route that ends in a `rewind` to the choice. Turn 1's Royal
//     Parade lands, BaboonyTim says why it adds nothing against Pharaoh, and
//     only it goes back to the hand, with the battle still open.
//
// The game, turn by turn (the learner's souls / the opponent's):
//   1  learner   Joab or Sibbechai attacks; Pharaoh, Hard Hearted blocks. He
//                is protected from lone heroes, so Loyalty of Jonathan bands
//                the other in, and the two win.                          1 / 0
//   2  opponent  Caleb (8 / 8) attacks. Prison Keepers (6 / 12) holds him; the
//                Roman Spearman (5 / 5), or no block, costs a soul.      1 / 0-1
//   3-5          Written in the next part of the plan.
//
// The rules, checked against the official rules (REG 11.1, page numbers as
// printed on the pages):
//   - Protect and immune are the same thing. Against a card protected from
//     it, a character's strength counts as zero, and so does an enhancement
//     it uses (Immune and Protect, p. 52).
//   - Alone: no other character on the same side of the battle (p. 92). Once
//     a second Hero bands in, neither is alone. A band can bring a Hero in
//     from the hand or the territory (Band, p. 27).
//   - Initiative goes to the side that is losing; in a stalemate, to the side
//     that did not play last, who passes it back if they play nothing
//     (p. 111). So Royal Parade then the band would still win, and the catch
//     line doesn't deny it.
//   - A turn runs Draw, Upkeep, Preparation, Battle, Discard, and only goes
//     forward (Turn, p. 125). The table moves Battle to Discard by itself
//     once a battle ends.
//   - A tie defeats: strength equal to toughness is enough (p. 112).
//
// Abilities are not carried out by the table, and it knows nothing of
// protection. BaboonyTim's lines carry Pharaoh's, and so does the banner over
// the battle wherever the table's own line, worked out from the numbers
// alone, would be wrong (from Pharaoh's block until the band).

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
  ESAUS_ANGER,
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
  SEVENTY_ELDERS,
  SHIELDS_OF_GOLD,
  SIBBECHAI,
  SON_OF_GOD_NEGATE,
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
//     Bricks its only evil enhancement; it held both since turn 2.
//   - Turn 4: the Philistine Charioteers and Ishbibenob's Sword come in its
//     draw, with Moses; none of its Heroes can band.
//   - Its Land of Bondage holds a soul at the start of turns 1 and 3, and two
//     at the start of turn 5. Christian Martyr is never drawn: turn 3 shows
//     it in the preview.
//   - The learner's Land of Bondage holds two souls, one for each of the
//     opponent's turns that may cost one.
//   - Hands are eight or fewer at the end of each turn, both seats.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand. Esau's
  // Anger has no use this game: nothing of the learner's is brown.
  LOST_SOUL_PRISONER, LOST_SOUL_CAPTIVE,
  JOAB, SIBBECHAI, LOYALTY_OF_JONATHAN, ROYAL_PARADE, GRAY_BLOCKER_BIG, GRAY_BLOCKER_SMALL, SON_OF_GOD_NEGATE, ESAUS_ANGER,
  // Turn 3: protection from harm, and two Herods for turn 4's block.
  BRAVERY_OF_DAVID, HEROD_ARCHELAUS, HEROD_AGRIPPA,
  // Turn 5: two ways past the Charioteers' protection.
  ABISHAI, FIVE_SMOOTH_STONES, SHIELDS_OF_GOLD,
  // Never drawn. They keep the deck from running out.
  HUSHAI, ELEAZAR, BENAIAH,
];

const OPPONENT_DECK: LessonCard[] = [
  // The deal: their first soul, Pharaoh, Caleb and Hands Held Up, and White
  // Heroes to put in their territory.
  LOST_SOUL_LOST_BOY,
  PHARAOH, CALEB, HANDS_HELD_UP, AARON, BEZALEL, MIRIAM, AHOLIAB, JOCHEBED,
  // Turn 2: the Egyptian Charioteers and Make Bricks, held for turn 3.
  EGYPTIAN_CHARIOTEERS, LOST_SOUL_SHEPHERDS, MAKE_BRICKS, SEVENTY_ELDERS,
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
const atZone = (zone: LessonZone, seat: Seat): LessonTarget => ({ kind: 'zone', zone, seat });
const atControl = (control: LessonControl): LessonTarget => ({ kind: 'control', control });
const atTotals: LessonTarget = { kind: 'battleTotals' };

const tim = (mood: Mood, text: string, pointAt?: LessonTarget, preview?: CardRef): Bubble => ({ text, mood, pointAt, preview });

// The icon printed on a good enhancement, drawn in the line where they are offered.
const GOOD_ENH = LINE_ICONS.goodEnhancement.char;

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myDiscard = { zone: 'discard', seat: LEARNER } as const;

const joab = mine(JOAB);
const sibbechai = mine(SIBBECHAI);
const loyalty = mine(LOYALTY_OF_JONATHAN);
const royalParade = mine(ROYAL_PARADE);
const bigBlocker = mine(GRAY_BLOCKER_BIG);
const smallBlocker = mine(GRAY_BLOCKER_SMALL);
const sonOfGod = mine(SON_OF_GOD_NEGATE);

const pharaoh = theirs(PHARAOH);
const caleb = theirs(CALEB);
const lostBoy = theirs(LOST_SOUL_LOST_BOY);
const aaron = theirs(AARON);
const bezalel = theirs(BEZALEL);

const inBattle = (card: CardRef) => ({ type: 'cardInBattle', card, side: LEARNER }) as const;
/** Either Hero, from the hand or the territory, into battle. */
const heroesIntoBattle = [joab, sibbechai].flatMap((card) => [
  { card, from: myHand, to: myBattleSide },
  { card, from: myTerritory, to: myBattleSide },
]);

// Where each side keeps its characters, as in the earlier lessons: Heroes in
// a row along the top of a territory, Evil Characters in a row below and to
// the side (a phone's territory is one card tall, so there the rows are one
// line). A character back from battle lands where the table puts it, and the
// script slides it to its row.
const HERO_ROW = [
  { x: 0.03, y: 0.05 },
  { x: 0.12, y: 0.05 },
];
const EVIL_ROW = [{ x: 0.33, y: 0.45 }];
const THEIR_HERO_ROW = [
  { x: 0.42, y: 0.3 },
  { x: 0.51, y: 0.3 },
  { x: 0.6, y: 0.3 },
];

// The table works the banner over a battle out from the numbers alone, and
// they know nothing of protection: against Pharaoh a lone Hero's strength
// counts as zero. From his block until the band, the banner says why.
// About 30 characters fit between the cards on a phone.
const PROTECTED_BANNER = 'Protected from lone heroes';

// The refusals the spec asks for, each said where it can come up.
const KEEP_SON = { card: sonOfGod, line: 'Keep Son of God for your winning soul.' };
const HEROES_ATTACK = 'Heroes attack. Evil Characters block.';
const NO_GOOD_ENHANCEMENT = { card: royalParade, line: "An Evil Character can't use a good enhancement." };
const SECOND_BLOCKER = { card: bigBlocker, line: 'A second blocker needs a band ability to join.' };
const HELD_BY_THE_BIG_ONE = "Prison Keepers would've held Caleb: his strength 8 can't beat their toughness 12.";

const END_TURN_NOT = ["That's everything for this turn. Choose End Turn.", 'End Turn hands the game to your opponent. Choose it now.'];
const SOUL_NOT = ['Pick one of your Lost Souls to give up.', "Any of your Lost Souls will do. They're all worth the same."];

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
  phaseRefusals: {
    back: 'A turn only moves forward.',
    skip: 'One phase at a time. Next is {next}.',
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
      id: 't1-territory',
      kind: 'say',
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
        { card: joab, line: 'Attacks happen in the Battle Phase, so go on to Battle first.' },
        { card: sibbechai, line: 'Attacks happen in the Battle Phase, so go on to Battle first.' },
        { card: bigBlocker, line: "Keep Evil Characters in your hand, where they can't see them coming." },
        { card: smallBlocker, line: "Keep Evil Characters in your hand, where they can't see them coming." },
      ],
    },
    {
      // A choice: either 6 / 6, from wherever the learner left him. The line
      // gives the goal, not the card.
      id: 't1-attack',
      kind: 'do',
      bubble: tim('question', "Now let's rescue a soul. Pick a Hero to attack with.", atZone('land-of-bondage', OPPONENT), lostBoy),
      allow: { moves: heroesIntoBattle },
      expect: [{ type: 'anyOf', of: [inBattle(joab), inBattle(sibbechai)] }],
      notThatOne: [
        'Put one of your Heroes into battle to attack.',
        "There's a soul to rescue first. Pick a Hero and put him into battle.",
      ],
      notThisCard: [
        { card: bigBlocker, line: HEROES_ATTACK },
        { card: smallBlocker, line: HEROES_ATTACK },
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
        tim('sad', "Pharaoh's protected from lone heroes. The numbers say 6, but against him a lone Hero's strength counts as zero.", atTotals, pharaoh),
      ],
    },
    {
      // The one line on immune (the spec, item 1), said only with Sibbechai
      // in battle, where "Pharaoh isn't a giant" answers what his card makes
      // the learner wonder. With Joab attacking there are no giants to speak
      // of, so nothing is said. The catch rewinds to the choice after this,
      // so the line is never said twice.
      id: 't1-immune',
      kind: 'branch',
      routes: [{ id: 'sibbechai', when: inBattle(sibbechai) }],
    },
    {
      id: 't1-sibbechai',
      kind: 'say',
      route: { branch: 't1-immune', id: 'sibbechai' },
      banner: PROTECTED_BANNER,
      bubbles: [
        tim('happy', "Sibbechai's immune to giants. Immune means the same as protected, but Pharaoh isn't a giant.", atCard(sibbechai)),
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
      notThisCard: [KEEP_SON],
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
      bubble: tim('happy', 'Their turn. They draw three, a Lost Soul goes to their Land of Bondage, and two Heroes go in their territory.', atZone('land-of-bondage', OPPONENT)),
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
      // pass and the battle ends. The line doesn't peek at their hand.
      id: 't2-big-pass',
      kind: 'opponent',
      route: { branch: 't2-block', id: 'big' },
      bubble: tim('happy', "Caleb's strength 8 can't beat Prison Keepers' toughness 12. They pass, and nobody's rescued.", undefined, bigBlocker),
      actions: [
        { type: 'concedeBattle', as: 'attacker' },
        { type: 'arrange', card: caleb, at: THEIR_HERO_ROW[2] },
        { type: 'arrange', card: bigBlocker, at: EVIL_ROW[0] },
      ],
    },
    {
      id: 't2-small-discard',
      kind: 'do',
      route: { branch: 't2-block', id: 'small' },
      bubble: tim('question', "Caleb's strength 8 beats Roman Spearman's toughness 5, so he's defeated. Put him in your discard pile.", atCard(smallBlocker)),
      allow: { moves: [{ card: smallBlocker, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: smallBlocker, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        "Roman Spearman's defeated. Take him out of the battle and put him in your discard pile.",
        "A defeated character goes to its owner's discard pile. Put Roman Spearman in yours.",
      ],
      notThisCard: [SECOND_BLOCKER, NO_GOOD_ENHANCEMENT, KEEP_SON],
    },
    {
      id: 't2-small-lost',
      kind: 'do',
      route: { branch: 't2-block', id: 'small' },
      bubble: tim('question', 'Caleb won this one. Choose Battle Lost.', atControl('battle-lost'), caleb),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Caleb won this battle. Choose Battle Lost.'],
      notThisCard: [SECOND_BLOCKER, KEEP_SON],
    },
    {
      id: 't2-small-soul',
      kind: 'do',
      route: { branch: 't2-block', id: 'small' },
      bubble: tim('question', 'You lost this one, so you pick which Lost Soul to give up.', atControl('soul-chooser')),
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
      bubble: tim('question', 'You let Caleb through, so you pick which Lost Soul to give up.', atControl('soul-chooser'), caleb),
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
      bubble: tim('happy', "They don't have anything else to do, so they end their turn."),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- End ----------------------------------------------------------------
    // Turns 3 to 5 come in the next part of the plan, which replaces this.
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Good game so far!'),
      learned: ['Protect', 'Banding past it', 'Your own turn'],
    },
  ],
};
