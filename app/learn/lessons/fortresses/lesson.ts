// The seventh lesson: Fortresses, Artifacts and the Reserve. The second
// intermediate lesson, on lesson 6's table: the learner runs their own phases
// and makes the calls. A whole game to five Lost Souls: three battles, then
// Son of God and New Jerusalem. Both decks in dealt order, each seat's
// Reserve, the steps, and everything BaboonyTim says. Design, approved by the
// site owner and read by a rules reviewer and a common-sense reviewer:
// docs/superpowers/specs/2026-12-08-learn-lesson-7-design.md.
//
// His lines follow lesson 6's rules: a friend talking, one or two short
// sentences, the outcome and never the gesture (but for a card taken out of
// the Reserve window, where the learner needs to know what to do with their
// hand, and for Tim's own words: "Have a look by clicking it", "Press the Draw
// button"), both numbers in every comparison, a card shown in the preview
// whenever a line names one. No line says immune or ignore.
//
// The game, turn by turn (the learner's souls / the opponent's):
//   1  learner   Storehouse goes down, then the Ark of the Covenant, turned
//                face up. Joab or Asahel attacks; Philistine Raiders block,
//                and the Ark prevents their discard. They hold more cards, so
//                Help for David draws Hushai, and wins.                  1 / 0
//   2  opponent  Moses (10 / 10) attacks alone. The Ark prevents Herod
//                Archelaus's protection too, so Prison Keepers (6 / 12) is
//                the block: a stalemate. Archelaus, or no block, costs a
//                soul. After the battle they play Philistine Outpost.    1 / 0-1
//   3  learner   Upkeep: Storehouse takes David's Staff or Five Smooth Stones
//                from the Reserve. Wool Fleece goes down beside the Ark.
//                Philistine Governors (2 / 4) block and lose, which gives
//                them the initiative: the Outpost brings Goliath out of
//                their Reserve. The Staff bounces him (and goes back to the
//                Reserve), or the Stones discard him.                    2 / 0-1
//   4  opponent  Altar of Dagon goes down and up, and takes Ishbibenob from
//                their Reserve, shown. If Prison Keepers is in the learner's
//                territory they don't attack; otherwise Moses comes again.
//                                                                        2 / 0-2
//   5  learner   Upkeep: Storehouse again. They block with Goliath (if the
//                Staff sent him back) or Lahmi, with the Ark still up.
//                Dedicated to the Lord turns Wool Fleece up in the middle of
//                the battle: the Ark goes down, and a third soul comes out
//                of their deck. Then the Reserve card removes the blocker.
//                Son of God and New Jerusalem take the last two.         5 / 0-2
//
// The rules, checked against the official rules (REG 11.1; the page numbers
// are in the design, "The rules it rests on"):
//   - A Fortress is played by putting it in a territory, in Preparation or in
//     Discard; it has no brigade and may be good or evil.
//   - An Artifact goes down face down and is active while face up: one
//     activation a turn, in Preparation, and keeping one active counts. An
//     "activate an Artifact" effect works in any phase, and deactivates the
//     one already up.
//   - A prevent catches a character that enters battle later, and stops a
//     protection as well. So the Ark is still working on the opponent's turn,
//     on the learner's own Herod.
//   - Initiative goes to the side that is losing, so once their only blocker
//     is gone the learner may play nothing more: turn 5 turns the Fleece up
//     while the learner is still losing.
//   - A card found by a search is shown; a Reserve is known to its owner.
//   - Five Smooth Stones is a weapon (the site owner, 12/09: "5 smooth stones
//     should also stay on warriors"; its Forge row says class "Warrior", the
//     same value the warriors carry). A warrior keeps one weapon when the
//     battle ends, and its ability happens again when he next enters battle
//     carrying it; lesson 2 teaches both and quotes the rules (REG 11.1, pp.
//     16, 95, 127, 128). Joab and Asahel are warriors and Hushai is not, so
//     the Stones go home with either of the first two and are discarded with
//     Hushai. David's Staff is a weapon as well, but reserving it is its cost.
//
// Abilities are not carried out by the table: BaboonyTim's lines carry them,
// and the script moves what a card moves (Goliath out of their Reserve and
// back to their hand, the Ark face down, the Fleece's soul).

import type {
  Bubble,
  CardRef,
  DoStep,
  Lesson,
  LessonCard,
  LessonControl,
  LessonTarget,
  LessonZone,
  Mood,
  Seat,
  Step,
} from '../types';
import { LINE_ICONS } from '../types';
import {
  AARON,
  ABISHAI,
  ACTIVATE_ARTIFACT_ENHANCEMENT,
  AHOLIAB,
  ALTAR_OF_DAGON,
  ARK_OF_THE_COVENANT,
  ASAHEL,
  BEZALEL,
  CALEB,
  DAVIDS_STAFF,
  FIVE_SMOOTH_STONES,
  GOLIATH,
  GRAY_BLOCKER_BIG,
  HAND_ADVANTAGE_ENHANCEMENT,
  HANDS_HELD_UP,
  HEROD_ARCHELAUS,
  HUSHAI,
  ISHBIBENOB,
  JACOBS_LADDER,
  JETHRO,
  JOAB,
  JOCHEBED,
  JOSHUA,
  LAHMI,
  LOST_SOUL_CAPTIVE,
  LOST_SOUL_LOST_BOY,
  LOST_SOUL_PRISONER,
  LOST_SOUL_SHEPHERDS,
  LOST_SOUL_SHUT_DOOR,
  LOST_SOUL_WIDOW,
  MIRIAM,
  MOSES,
  NEW_JERUSALEM,
  PHILISTINE_GOVERNORS,
  PHILISTINE_OUTPOST,
  PHILISTINE_RAIDERS,
  ROYAL_PARADE,
  SAMSONS_STRENGTH,
  SERVANTS_OF_ACHISH,
  SEVENTY_ELDERS,
  SHIELDS_OF_GOLD,
  SON_OF_GOD_NEGATE,
  STOREHOUSE,
  STRENGTH,
  WOOL_FLEECE,
  ZIPPORAH,
} from '../cards';

const LEARNER: Seat = 0;
const OPPONENT: Seat = 1;

// ---------------------------------------------------------------------------
// The decks, top card first, and each seat's Reserve
// ---------------------------------------------------------------------------
// The deal is not shuffled. Lost Souls drawn on the way to a hand go to the
// Land of Bondage and are replaced. After the deal every line is one turn's
// draw of three cards (a soul among them is extra). There is no draw on the
// first turn.
//
// What each hand holds is what makes BaboonyTim's lines true. The design
// lists it under "Deck constraints", and the whole-script test checks each
// item on every route:
//   - The learner never holds a band ability, and no good enhancement but
//     Help for David, the Reserve's pick, Dedicated to the Lord, and three
//     with no use (white, gold and blue: no purple Hero can play them).
//   - The opponent holds more cards when Help for David is played.
//   - No Hero of the learner's outside the Reserve is bigger than 6 / 6.
//   - The opponent holds no enhancement all game, so it never has a card to
//     play in battle. Its Heroes but Moses are White, under strength 10, with
//     no ability.
//   - Its Evil Characters in hand: Raiders the biggest on turn 1, Governors
//     the only one on turn 3, the giants the only ones on turn 5 (Lahmi comes
//     in the turn 4 draw).
//   - Its Land of Bondage holds a soul at the start of turns 1 and 3, and
//     exactly two at the start of turn 5, with one more in its deck for Wool
//     Fleece. The learner is dealt two souls and draws no other.
//   - Hands are eight or fewer at the end of every turn, both seats.

const LEARNER_DECK: LessonCard[] = [
  // The deal: two souls to the Land of Bondage, eight cards to hand.
  LOST_SOUL_PRISONER, LOST_SOUL_CAPTIVE,
  JOAB, ASAHEL, HAND_ADVANTAGE_ENHANCEMENT, STOREHOUSE, ARK_OF_THE_COVENANT, GRAY_BLOCKER_BIG, HEROD_ARCHELAUS, SON_OF_GOD_NEGATE,
  // Turn 1: the card Help for David draws.
  HUSHAI,
  // Turn 3: Wool Fleece, and a white and a gold enhancement no purple Hero
  // can use. Not Honey from a Lion: it shares its picture with Samson's Strength.
  WOOL_FLEECE, HANDS_HELD_UP, SAMSONS_STRENGTH,
  // Turn 5: Dedicated to the Lord, New Jerusalem, and a blue enhancement with no use.
  ACTIVATE_ARTIFACT_ENHANCEMENT, NEW_JERUSALEM, JACOBS_LADDER,
  // Never drawn. They keep the deck from running out.
  STRENGTH, ROYAL_PARADE,
];

// Storehouse searches here. The Staff and the Stones remove a character;
// Abishai and Shields of Gold are the picks that don't.
const LEARNER_RESERVE: LessonCard[] = [DAVIDS_STAFF, FIVE_SMOOTH_STONES, ABISHAI, SHIELDS_OF_GOLD];

const OPPONENT_DECK: LessonCard[] = [
  // The deal: their first soul, Raiders and Governors, Moses, their Outpost, and White Heroes.
  LOST_SOUL_LOST_BOY,
  PHILISTINE_RAIDERS, MOSES, PHILISTINE_GOVERNORS, PHILISTINE_OUTPOST, AARON, BEZALEL, MIRIAM, JOCHEBED,
  // Turn 2: a soul for turn 3, and three more White Heroes.
  LOST_SOUL_SHEPHERDS, AHOLIAB, JETHRO, ZIPPORAH,
  // Turn 4: two souls for turn 5, their Altar, Lahmi, and a White Hero.
  LOST_SOUL_WIDOW, ALTAR_OF_DAGON, LOST_SOUL_SHUT_DOOR, LAHMI, CALEB,
  // Never drawn. The soul is the one Wool Fleece plays on turn 5.
  JOSHUA, LOST_SOUL_PRISONER, SEVENTY_ELDERS,
];

// Their Outpost brings Goliath out, their Altar takes Ishbibenob. No step takes the third.
const OPPONENT_RESERVE: LessonCard[] = [GOLIATH, ISHBIBENOB, SERVANTS_OF_ACHISH];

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

// The shield under the corner box, drawn in the line as lesson 2 draws it.
const WEAPON = LINE_ICONS.weapon.char;
const WARRIOR = LINE_ICONS.warrior.char;
const FORTRESS = LINE_ICONS.goodFortress.char;
const EVIL_FORTRESS = LINE_ICONS.evilFortress.char;
const ARTIFACT = LINE_ICONS.artifact.char;

const myHand = { zone: 'hand', seat: LEARNER } as const;
const myTerritory = { zone: 'territory', seat: LEARNER } as const;
const myBattleSide = { zone: 'battle', seat: LEARNER } as const;
const myDiscard = { zone: 'discard', seat: LEARNER } as const;
const myReserve = { zone: 'reserve', seat: LEARNER } as const;
const myRedemption = { zone: 'land-of-redemption', seat: LEARNER } as const;
const theirHand = { zone: 'hand', seat: OPPONENT } as const;
const theirBattleSide = { zone: 'battle', seat: OPPONENT } as const;
const theirDiscard = { zone: 'discard', seat: OPPONENT } as const;
const theirBondage = { zone: 'land-of-bondage', seat: OPPONENT } as const;

const joab = mine(JOAB);
const asahel = mine(ASAHEL);
const hushai = mine(HUSHAI);
const abishai = mine(ABISHAI);
const helpForDavid = mine(HAND_ADVANTAGE_ENHANCEMENT);
const dedicated = mine(ACTIVATE_ARTIFACT_ENHANCEMENT);
const storehouse = mine(STOREHOUSE);
const ark = mine(ARK_OF_THE_COVENANT);
const fleece = mine(WOOL_FLEECE);
const staff = mine(DAVIDS_STAFF);
const stones = mine(FIVE_SMOOTH_STONES);
const shields = mine(SHIELDS_OF_GOLD);
const keepers = mine(GRAY_BLOCKER_BIG);
const archelaus = mine(HEROD_ARCHELAUS);
const sonOfGod = mine(SON_OF_GOD_NEGATE);
const newJerusalem = mine(NEW_JERUSALEM);
const handsUp = mine(HANDS_HELD_UP);
const samsons = mine(SAMSONS_STRENGTH);
const ladder = mine(JACOBS_LADDER);

const raiders = theirs(PHILISTINE_RAIDERS);
const governors = theirs(PHILISTINE_GOVERNORS);
const moses = theirs(MOSES);
const outpost = theirs(PHILISTINE_OUTPOST);
const altar = theirs(ALTAR_OF_DAGON);
const goliath = theirs(GOLIATH);
const ishbibenob = theirs(ISHBIBENOB);
const lahmi = theirs(LAHMI);
const aaron = theirs(AARON);
const bezalel = theirs(BEZALEL);
const miriam = theirs(MIRIAM);
const lostBoy = theirs(LOST_SOUL_LOST_BOY);
const shepherds = theirs(LOST_SOUL_SHEPHERDS);
const widow = theirs(LOST_SOUL_WIDOW);
const shutDoor = theirs(LOST_SOUL_SHUT_DOOR);
/** The soul Wool Fleece plays from their deck. */
const fleeceSoul = theirs(LOST_SOUL_PRISONER);

const inBattle = (card: CardRef) => ({ type: 'cardInBattle', card, side: LEARNER }) as const;
const inMyHand = (card: CardRef) => ({ type: 'cardInZone', card, zone: 'hand', seat: LEARNER }) as const;
/** Each Hero, from the hand or the territory, into battle. */
const intoBattle = (...heroes: CardRef[]) => heroes.flatMap((card) => [
  { card, from: myHand, to: myBattleSide },
  { card, from: myTerritory, to: myBattleSide },
]);
/** Each character still in the hand, into the territory. */
const down = (...characters: CardRef[]) => characters.map((card) => ({ card, from: myHand, to: myTerritory }));
/** An enhancement from the hand, played on the Hero in battle. */
const played = (card: CardRef) => ({ card, from: myHand, to: myBattleSide });
/** A card Storehouse's search takes: out of the Reserve, into the hand. */
const taken = (card: CardRef) => ({ card, from: myReserve, to: myHand });

// Where each side keeps its cards: Heroes in a row along the top of a
// territory, Evil Characters in a row below and to the side, and the
// Fortress and the Artifacts beside them (a phone's territory is one card
// tall, so there the rows are one line and only the spacing matters).
const HERO_ROW = [
  { x: 0.03, y: 0.05 },
  { x: 0.12, y: 0.05 },
  { x: 0.21, y: 0.05 },
];
const EVIL_ROW = [
  { x: 0.33, y: 0.45 },
  { x: 0.42, y: 0.45 },
];
const MY_FORTRESS = { x: 0.54, y: 0.45 };
const MY_ARK = { x: 0.63, y: 0.45 };
const MY_FLEECE = { x: 0.72, y: 0.45 };
/**
 * The learner's characters, slid into their rows. For the start of the
 * opponent's turn, after an End Turn step that let the learner put them down
 * wherever they let go. A card still in the hand is left there.
 */
const MY_ROWS = [
  { type: 'arrange', card: joab, at: HERO_ROW[0] },
  { type: 'arrange', card: asahel, at: HERO_ROW[1] },
  { type: 'arrange', card: hushai, at: HERO_ROW[2] },
  { type: 'arrange', card: keepers, at: EVIL_ROW[0] },
  { type: 'arrange', card: archelaus, at: EVIL_ROW[1] },
] as const;
const THEIR_HERO_ROW = [
  { x: 0.42, y: 0.3 },
  { x: 0.51, y: 0.3 },
  { x: 0.6, y: 0.3 },
  { x: 0.69, y: 0.3 },
];
// Their Outpost and their Altar share a place: the Outpost is discarded on
// turn 3, before the Altar goes down on turn 4. Left of 0.24 a card of theirs
// sits under the "Opponent's territory" label (to x 0.2 at 1440x900, 0.23 on
// an 844x390 phone).
const THEIR_FORTRESS = { x: 0.24, y: 0.63 };
const THEIR_ARTIFACT = { x: 0.24, y: 0.63 };

// The table works the banner over a battle out from the numbers alone. It
// knows nothing of a pass, of Special Initiative, or of an ability being
// carried out, so in those places the banner says what holds.
const THEY_PASSED = 'Initiative: You (they passed)';
// The note on a character whose ability the Ark prevents: lesson 4's word for a prevented card.
const PREVENTED = 'Prevented';
const THEIR_ONE_CHANCE = 'Special Initiative: Opponent';
const STONES_CHOOSE = 'Five Smooth Stones: you choose';

// The refusals, each said where it can come up. Lesson 6's line for Son of
// God ("for your winning soul") is no longer true: New Jerusalem takes the
// last one.
const KEEP_SON = { card: sonOfGod, line: 'Keep Son of God for the end, with New Jerusalem right behind it.', preview: sonOfGod };
const KEEP_NEW_JERUSALEM = { card: newJerusalem, line: 'Keep New Jerusalem for the end, right behind Son of God.', preview: newJerusalem };
// With turn 5's battle open.
const FINISH_FIRST = 'Finish the battle first. New Jerusalem only copies a Dominant played in the same phase.';
// Son of God tried: the line is about New Jerusalem, so that's the card shown.
const FINISH_SON = { card: sonOfGod, line: FINISH_FIRST, preview: newJerusalem };
const FINISH_NEW_JERUSALEM = { card: newJerusalem, line: FINISH_FIRST, preview: newJerusalem };
const HEROES_ATTACK = 'Heroes attack. Evil Characters block.';
// Evil Characters stay in hand on turn 1: turn 2's block is the learner's
// surprise. From turn 3 they may go down like the Heroes (Tim, 12/09:
// "Couldn't they play these characters if they choose?"), and turn 4 turns on
// whether the opponent can see Prison Keepers. Prison Keepers are a crowd.
const KEEP_HIM = { card: archelaus, line: "Keep him in your hand, where they can't see him coming." };
const KEEP_THEM = { card: keepers, line: "Keep them in your hand, where your opponent can't see them coming." };
const IN_BATTLE = 'Enhancements are played in battle.';
// A Hero sent into battle while the learner is still in Preparation.
const NOT_YET = 'Attacks happen in the Battle Phase, so go on to Battle first.';
const ATTACK_FIRST = 'Attack with a Hero first, then play enhancements on him.';
const SECOND_HERO = 'A second Hero needs a band ability to join.';
const SECOND_BLOCKER = 'A second blocker needs a band ability to join.';
// The three cards with no use this game.
const noUse = (card: CardRef, colour: string) => ({ card, line: `That one's ${colour}, and your Heroes are purple. An enhancement needs a matching brigade.` });
const NO_USE = [noUse(handsUp, 'white'), noUse(samsons, 'gold')];
const NO_USE_TURN_5 = [...NO_USE, noUse(ladder, 'blue')];
// A flip the turn doesn't want: the card's menu is closed, and the line says
// what the flip would do (Tim, 12/09: "keep the refusal with a better
// reason"). Turn 3's Storehouse line has said their Outpost can bring a
// Philistine out of their Reserve. One line for the Fleece, one for the Ark.
const KEEP_ARK_3_FLEECE = "Turn the Fleece up and your Ark goes face down, so whoever comes out of their Reserve isn't prevented. Keep the Ark up.";
const KEEP_ARK_3 = "Turn your Ark face down and whoever comes out of their Reserve isn't prevented. Keep it up.";
const KEEP_ARK_5 = 'Ishbibenob negates enhancements, and your Ark is what stops him. Keep it up for now.';
// Turn 5: removing their blocker before the Fleece is up. Lesson 1's rule.
const FLEECE_FIRST = "Remove him and you're winning, and the winning player can't play an enhancement. Turn the Fleece up first.";
const fleeceFirst = (card: CardRef) => ({ card, line: FLEECE_FIRST, preview: fleece });
// The same, a step earlier: Dedicated to the Lord is the enhancement still to play.
const DEDICATED_FIRST = "Remove him and you're winning, and the winning player can't play an enhancement. Play Dedicated to the Lord first.";
const dedicatedFirst = (card: CardRef) => ({ card, line: DEDICATED_FIRST, preview: dedicated });

// The Reserve's cards on turn 1, reached for before anything takes them out:
// the Reserve's rule, then the step's own instruction.
// On a phone the window stays open and the line is said over it, so each
// fits two rows (100 characters), as at the search steps.
const inReserve = (then: string) => [abishai, staff, stones, shields].map((card) => ({
  card,
  line: card === abishai
    ? `Abishai's in your Reserve, and only a card's ability can take him out. ${then}`
    : `Only a card's ability can take ${card.name} out of your Reserve. ${then}`,
  preview: card,
}));

const THEY_END_TURN = "They don't have anything else to do, so they end their turn.";
const END_TURN_NOT = ["That's everything for this turn. Choose End Turn.", 'End Turn hands the game to your opponent. Choose it now.'];
const SOUL_NOT = ['Pick one of your Lost Souls to give up.', "Any of your Lost Souls will do. They're all worth the same."];
const WIN_NOT = ['Not that one. Choose Win Battle, next to the battle zone.', "The battle's yours. Choose Win Battle."];
const TO_BATTLE_NOT = ['Put Heroes in your territory if you like, then go on to Battle.', "When you're ready, move the phase bar on to Battle."];
const ATTACK = 'Put one of your Heroes into battle to attack.';
// Where the attacker goes, with a soul at stake in the preview. Pointed at
// their Land of Bondage, Tim sat at the top of the table while the learner
// worked at the bottom (Tim, 12/09: "why is baboony all the way up here?").
const atBattle = atZone('battle', LEARNER);
/** The attack line, said at the battle zone itself (Bubble.place). */
const attackLine = (soul: CardRef): Bubble => ({ ...tim('question', ATTACK, atBattle, soul), place: 'battle' });
const ATTACK_NOT = [ATTACK, "There's a soul to rescue first. Pick a Hero and put him into battle."];
// A phase move while Storehouse's search waits, ahead or back.
const SEARCH_FIRST = "Storehouse's search comes first. Open your Reserve and take a card to your hand.";

/**
 * Their Moses attacks alone, on turn 2 and again on turn 4 if turn 2 cost a
 * soul: the same question, the same lines, a second go. The Ark is face up,
 * so Herod Archelaus's protection is prevented and he loses by the numbers
 * (9 / 10 against 10 / 10); Prison Keepers (6 / 12) is a stalemate. On turn 4
 * every step belongs to the route where Moses attacks (`within`), and the
 * blocks are routes inside it.
 */
function mosesBlocked(turn: 't2' | 't4', within?: Step['route']): Step[] {
  const branch = `${turn}-block`;
  const on = (id: string) => ({ branch, id });
  const notNow = [{ card: keepers, line: SECOND_BLOCKER }, KEEP_SON];
  // Moses goes home to his place in their row, whichever way the battle went.
  const mosesHome = { type: 'arrange', card: moses, at: THEIR_HERO_ROW[1] } as const;
  // Turn 4's Moses comes only after he got through on turn 2, where this
  // line was said, so turn 4 says it as a second time.
  const couldHaveBlocked = turn === 't2'
    ? tim('sad', "Prison Keepers' toughness 12 could have blocked Moses' strength 10.", undefined, keepers)
    : tim('sad', "Prison Keepers could've blocked Moses this time too: his strength 10 can't beat toughness 12.", undefined, keepers);
  return [
    {
      // A route for each block, and for none. No hint before it but the Ark's line.
      id: `${turn}-blocker`,
      kind: 'do',
      route: within,
      bubble: tim('question', 'Moses is after one of your Lost Souls. Block him if you can, or choose Battle Lost to let him through.', undefined, moses),
      allow: {
        moves: [
          { card: keepers, from: myHand, to: myBattleSide },
          // Still in hand on turn 4 only if he didn't block on turn 2, or in
          // the territory if the learner put him down on turn 3.
          { card: archelaus, from: myHand, to: myBattleSide },
          { card: archelaus, from: myTerritory, to: myBattleSide },
        ],
        controls: ['battle-lost'],
      },
      expect: [{ type: 'anyOf', of: [inBattle(keepers), inBattle(archelaus), { type: 'battle', state: 'awaiting-soul' }] }],
      notThatOne: [
        'Block Moses with one of your Evil Characters, or choose Battle Lost.',
        'Put an Evil Character into battle to block him, or choose Battle Lost.',
      ],
      notThisCard: [
        { card: joab, line: HEROES_ATTACK },
        { card: asahel, line: HEROES_ATTACK },
        { card: hushai, line: HEROES_ATTACK },
        KEEP_SON,
      ],
    },
    {
      id: branch,
      kind: 'branch',
      route: within,
      routes: [
        { id: 'keepers', when: inBattle(keepers) },
        { id: 'archelaus', when: inBattle(archelaus) },
        { id: 'none', when: { type: 'battle', state: 'awaiting-soul' } },
      ],
    },
    // Prison Keepers: 6 / 12 against 10 / 10, a stalemate. The blocker played
    // last, so the initiative is theirs; they hold no enhancement, so they pass.
    {
      id: `${turn}-keepers-held`,
      kind: 'say',
      route: on('keepers'),
      bubbles: [tim('happy', "Moses' strength 10 can't beat toughness 12. Prison Keepers didn't need an ability.", atTotals, keepers)],
    },
    {
      id: `${turn}-keepers-pass`,
      kind: 'opponent',
      route: on('keepers'),
      bubble: tim('happy', "Prison Keepers' strength 6 can't beat Moses' toughness 10 either, so nobody's winning. Your opponent passes.", undefined, keepers),
      actions: [],
    },
    {
      // A stalemate doesn't end by itself (Tim, 12/03, lesson 6): once they
      // pass, the initiative is the learner's, who has nothing to play.
      id: `${turn}-keepers-yours`,
      kind: 'do',
      route: on('keepers'),
      banner: THEY_PASSED,
      bubble: tim('question', "They passed, so the initiative comes to you. You've no evil enhancement to play, so choose Your init to pass.", atControl('pass-initiative'), keepers),
      allow: { controls: ['pass-initiative'] },
      expect: [{ type: 'initiativePassed', by: LEARNER }],
      notThatOne: [
        'Choose Your init on the toolbar to pass the initiative back.',
        "You've nothing to play here, so pass: choose Your init.",
      ],
      notThisCard: [{ card: archelaus, line: SECOND_BLOCKER }, KEEP_SON],
    },
    {
      id: `${turn}-keepers-over`,
      kind: 'opponent',
      route: on('keepers'),
      bubble: tim('happy', "Neither of you has anything to play, so the battle ends. Nobody's rescued."),
      actions: [
        // The pass is closed, so a later Your init counts anew.
        { type: 'takePassedInitiative' },
        { type: 'concedeBattle', as: 'attacker' },
        mosesHome,
        { type: 'arrange', card: keepers, at: EVIL_ROW[0] },
      ],
    },
    // Herod Archelaus: in lesson 6 he was the block against a lone Moses.
    // Here the learner's own Ark has prevented his protection, marked on him
    // as on Raiders (turn 1). Tim's words (12/09). The note goes when he's
    // discarded.
    {
      id: `${turn}-archelaus-prevented`,
      kind: 'opponent',
      route: on('archelaus'),
      abilityEffect: true,
      bubble: tim('sad', 'You blocked with Archelaus, but your own Ark prevented his special ability.', atCard(archelaus)),
      actions: [{ type: 'setNote', card: archelaus, text: PREVENTED }],
    },
    {
      id: `${turn}-archelaus-off`,
      kind: 'say',
      route: on('archelaus'),
      bubbles: [
        tim('sad', "That sweet sweet protection ability isn't going to help you this battle!", undefined, archelaus),
        tim('sad', "Moses' strength 10 beats Archelaus's toughness 10, and his strength 9 can't beat Moses' toughness 10.", atTotals, archelaus),
      ],
    },
    {
      id: `${turn}-archelaus-discard`,
      kind: 'do',
      route: on('archelaus'),
      bubble: tim('sad', 'Herod Archelaus is defeated. Put him in your discard pile.', atCard(archelaus)),
      allow: { moves: [{ card: archelaus, from: myBattleSide, to: myDiscard }] },
      expect: [{ type: 'cardInZone', card: archelaus, zone: 'discard', seat: LEARNER }],
      notThatOne: [
        'Herod Archelaus is defeated. Take him out of the battle and put him in your discard pile.',
        "A defeated character goes to its owner's discard pile. Put Herod Archelaus in yours.",
      ],
      notThisCard: notNow,
    },
    {
      id: `${turn}-archelaus-lost`,
      kind: 'do',
      route: on('archelaus'),
      bubble: tim('sad', 'Moses won this one. Choose Battle Lost.', atControl('battle-lost'), moses),
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Battle Lost, next to the battle zone.', 'Moses won this battle. Choose Battle Lost.'],
      notThisCard: notNow,
    },
    {
      // Their soul count after this differs by route on turn 4; the battle ending does not.
      id: `${turn}-archelaus-soul`,
      kind: 'do',
      route: on('archelaus'),
      bubble: tim('sad', 'You lost this one, so you pick which Lost Soul to give up.', atControl('soul-chooser')),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: SOUL_NOT,
    },
    {
      id: `${turn}-archelaus-keepers`,
      kind: 'opponent',
      route: on('archelaus'),
      abilityEffect: true,
      bubble: couldHaveBlocked,
      actions: [mosesHome],
    },
    // No block: Battle Lost, and a soul given up.
    {
      id: `${turn}-none-soul`,
      kind: 'do',
      route: on('none'),
      bubble: tim('sad', 'You let Moses through, so you pick which Lost Soul to give up.', atControl('soul-chooser'), moses),
      allow: { controls: ['soul-chooser'] },
      expect: [{ type: 'battle', state: 'none' }],
      notThatOne: SOUL_NOT,
    },
    {
      id: `${turn}-none-keepers`,
      kind: 'opponent',
      route: on('none'),
      abilityEffect: true,
      bubble: couldHaveBlocked,
      actions: [mosesHome],
    },
  ];
}

/**
 * David's Staff, played and paid for: "Reserve this card to bounce a card."
 * The learner plays it on their Hero, then puts it in their Reserve, which is
 * its cost. What it bounces, the script carries out in the step after.
 */
function staffPlayed(turn: 't3' | 't5', route: NonNullable<Step['route']>, play: string, refused: DoStep['notThisCard']): Step[] {
  return [
    {
      id: `${turn}-staff-play`,
      kind: 'do',
      route,
      bubble: tim('question', play, atCard(staff)),
      allow: { moves: [played(staff)] },
      expect: [inBattle(staff)],
      notThatOne: [
        "Play David's Staff on your Hero: put it into battle with him.",
        "David's Staff is in your hand. Put it into battle with your Hero.",
      ],
      notThisCard: refused,
    },
    {
      id: `${turn}-staff-reserve`,
      kind: 'do',
      route,
      bubble: tim('question', "Now reserve it: put David's Staff in your Reserve.", atCard(staff)),
      allow: { moves: [{ card: staff, from: myBattleSide, to: myReserve }] },
      expect: [{ type: 'cardInZone', card: staff, zone: 'reserve', seat: LEARNER }],
      notThatOne: [
        "Put David's Staff in your Reserve, the pile you took it from.",
        "David's Staff is in battle with your Hero. Move it to your Reserve.",
      ],
      notThisCard: refused,
    },
  ];
}

/**
 * Five Smooth Stones, played: "Discard an evil card in battle. Regardless of
 * protect abilities." The learner plays it on their Hero; the discard itself
 * is a step of the turn's own, as what comes between differs.
 */
function stonesPlayed(turn: 't3' | 't5', route: NonNullable<Step['route']>, play: string, refused: DoStep['notThisCard']): Step {
  return {
    id: `${turn}-stones-play`,
    kind: 'do',
    route,
    bubble: tim('question', play, atCard(stones)),
    allow: { moves: [played(stones)] },
    expect: [inBattle(stones)],
    notThatOne: [
      'Play Five Smooth Stones on your Hero: put it into battle with him.',
      'Five Smooth Stones is in your hand. Put it into battle with your Hero.',
    ],
    notThisCard: refused,
  };
}

/**
 * Five Smooth Stones on a warrior: the script tucks it in behind him as soon
 * as it is played, as lesson 2's `wield-weapon` does with Ehud's Dagger, and
 * it goes home with him when the battle ends. A branch on who attacked: Joab
 * and Asahel are warriors. Hushai is not, so with him nothing is tucked and
 * the Stones are discarded with the battle. Turn 3 says so afterwards
 * (`t3-stones-lost`), so there Hushai has a route of his own; turn 5 goes
 * straight on to the Dominants.
 */
function stonesCarried(turn: 't3' | 't5', within: NonNullable<Step['route']>, banner?: string): Step[] {
  const branch = `${turn}-carrier`;
  const routeOf = (hero: CardRef) => hero.name.toLowerCase();
  return [
    {
      id: branch,
      kind: 'branch',
      route: within,
      routes: (turn === 't3' ? [joab, asahel, hushai] : [joab, asahel]).map((hero) => ({ id: routeOf(hero), when: inBattle(hero) })),
    },
    ...[joab, asahel].map((hero): Step => ({
      id: `${turn}-stones-carried-${routeOf(hero)}`,
      kind: 'opponent',
      route: { branch, id: routeOf(hero) },
      abilityEffect: true,
      banner,
      bubble: tim('happy', `Five Smooth Stones is a weapon ${WEAPON}, so ${hero.name} carries it: it tucks in behind him.`, atCards(hero, stones), stones),
      actions: [{ type: 'equip', weapon: stones, on: hero }],
    })),
  ];
}

/** The learner carries out Five Smooth Stones on Goliath, as lesson 6's: either discard pile is his own. */
function goliathDiscarded(turn: 't3' | 't5', route: NonNullable<Step['route']>, refused: DoStep['notThisCard']): Step {
  return {
    id: `${turn}-stones-discard`,
    kind: 'do',
    route,
    banner: STONES_CHOOSE,
    leavesBattleByAbility: [goliath],
    bubble: tim('question', 'Now discard Goliath: put him in their discard pile.', atCard(goliath)),
    allow: {
      moves: [
        { card: goliath, from: theirBattleSide, to: theirDiscard },
        { card: goliath, from: theirBattleSide, to: myDiscard },
      ],
    },
    expect: [{ type: 'cardInZone', card: goliath, zone: 'discard', seat: OPPONENT }],
    notThatOne: [
      "Put Goliath in your opponent's discard pile.",
      "A discarded card goes to its owner's pile. Put Goliath in your opponent's.",
    ],
    notThisCard: refused,
  };
}

/** Storehouse's search on turn 5, by what turn 3 took: the Staff is back in the Reserve, the Stones are on a warrior or discarded. */
function searchAgain(after: 'staff' | 'stones'): Step {
  const both = after === 'staff';
  return {
    id: `t5-search-after-${after}`,
    kind: 'do',
    route: { branch: 't3-pick', id: after },
    bubble: both
      ? tim('question', "Goliath's in their hand, and now Ishbibenob too. What will you take?", atZone('reserve', LEARNER), ishbibenob)
      : tim('question', "They took Ishbibenob. What's left in your Reserve that can remove a blocker?", atZone('reserve', LEARNER), ishbibenob),
    allow: { moves: both ? [taken(staff), taken(stones)] : [taken(staff)] },
    expect: [{ type: 'anyOf', of: [inMyHand(staff), inMyHand(stones)] }],
    // The refusals name Storehouse, or the Staff when it's the one card left.
    refusalPreview: both ? storehouse : staff,
    phaseRefusal: both ? SEARCH_FIRST : "Storehouse's search comes first. Open your Reserve and put David's Staff in your hand.",
    notThatOne: both
      ? [
        'Storehouse searches again. Open your Reserve and put a card in your hand.',
        'Pick the card that removes whoever blocks. Open your Reserve and put it in your hand.',
      ]
      : [
        "Storehouse searches again. Open your Reserve and put David's Staff in your hand.",
        "David's Staff can still remove a character. Open your Reserve and put it in your hand.",
      ],
    // On the Stones route Lahmi (10 / 10) blocks, unseen until he does. The
    // line names Ishbibenob (8 / 10), the one the learner has seen, and its
    // toughness 10 is Lahmi's too.
    notThisCard: [
      {
        card: abishai,
        line: both
          ? "Abishai's strength 8 can't beat Goliath's toughness 12 or Ishbibenob's 10. Take the Staff or Stones."
          : "Abishai's strength 8 can't beat Ishbibenob's toughness 10. Take David's Staff.",
        preview: abishai,
      },
      { card: shields, line: 'Shields of Gold only adds numbers. Take a card that can remove whoever blocks.', preview: shields },
    ],
  };
}

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export const fortressesLesson: Lesson = {
  id: 'fortresses',
  learnerSeat: LEARNER,
  firstSeat: LEARNER,
  seats: [
    { displayName: 'You', deck: LEARNER_DECK, handSize: 8, reserve: LEARNER_RESERVE },
    { displayName: 'Opponent', deck: OPPONENT_DECK, handSize: 8, reserve: OPPONENT_RESERVE },
  ],
  learnerRunsPhases: true,
  // Tim, 12/09: Storehouse's own menu opens the Reserve too, as the pile does.
  reserveSearchCard: STOREHOUSE.name,
  // The stalemate against Prison Keepers: with nothing to play, the learner passes the initiative back.
  tableButtons: ['pass-initiative'],
  dim: false,
  phaseRefusals: {
    back: 'A turn only moves forward.',
    // Each phase of the learner's turns has something to wait for (the spec, "Shape").
    skip: 'One phase at a time this game. {next} comes next.',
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
        tim('happy', 'Last time was protect. Today: Fortresses, Artifacts, and a pile of cards called the Reserve.'),
        tim('happy', 'From here on we play to five Lost Souls, like a real game.'),
      ],
    },

    // --- Turn 1, learner: a Fortress, and the first Artifact -----------------
    {
      id: 't1-reserve-pile',
      kind: 'say',
      // A real Reserve holds up to 10 cards (15 in Type 2): the deck building
      // rules. Only a card that targets the Reserve takes from it (REG p. 120).
      bubbles: [
        tim('happy', "See that pile? That's your Reserve: up to 10 cards you set aside before the game.", atZone('reserve', LEARNER)),
        tim('happy', "Only a card's ability can take a card out of it.", atZone('reserve', LEARNER)),
      ],
    },
    {
      // Looking is not forced: Next moves on. A card taken out goes back.
      // "By clicking it" is Tim's own wording (12/09), the one line here that names a gesture.
      id: 't1-reserve',
      kind: 'do',
      optional: true,
      bubble: tim('happy', 'You can look through it any time. Have a look by clicking it.', atZone('reserve', LEARNER)),
      allow: {},
      expect: [{ type: 'anyOf', of: [] }],
      phaseRefusal: 'Your Reserve first: look through it if you like, then choose Next.',
      notThatOne: [
        "A card only leaves your Reserve when a card's ability takes it. Look all you like, then choose Next.",
        'Nothing moves yet. Look through your Reserve if you like, then choose Next.',
      ],
      notThisCard: [staff, stones, abishai, shields].map((card) => ({
        card,
        line: "A card only leaves your Reserve when a card's ability takes it. Look all you like, then choose Next.",
      })),
    },
    {
      // The learner moves the phase bar, one phase a step: each phase of
      // their turns has something to wait for from turn 3 on. The table
      // opens on Draw, and the player who goes first draws nothing.
      id: 't1-upkeep',
      kind: 'do',
      bubble: tim('question', "It's your turn, and you run your own phases again. Go on to Upkeep.", atControl('phase-bar')),
      allow: {},
      expect: [{ type: 'phase', phase: 'upkeep', only: true }],
      notThatOne: [
        'The phase bar is yours. Go on to Upkeep.',
        'Upkeep comes after Draw. Move the phase bar on to Upkeep.',
      ],
    },
    {
      id: 't1-preparation',
      kind: 'do',
      bubble: tim('question', 'Nothing happens in Upkeep yet, so go on to Preparation.', atControl('phase-bar')),
      allow: {},
      expect: [{ type: 'phase', phase: 'preparation', only: true }],
      notThatOne: [
        'Go on to Preparation, on the phase bar.',
        "Preparation is where your cards go down. Move the phase bar on to it.",
      ],
    },
    {
      // Tim's words (12/09), split: what a Fortress is, then what to do. A
      // Fortress goes down in Preparation or Discard (REG p. 117-118, p. 102).
      id: 't1-storehouse-intro',
      kind: 'say',
      bubbles: [tim('happy', `Storehouse is a Fortress ${FORTRESS}, a card type we haven't seen yet. Fortresses can be played in your Preparation or Discard phases.`, atCard(storehouse))],
    },
    {
      // Storehouse has to be down before the battle: the block's line names it.
      id: 't1-storehouse',
      kind: 'do',
      bubble: tim('question', 'They stay in play and keep working, turn after turn. Play Storehouse to your territory.', atCard(storehouse)),
      allow: { moves: [{ card: storehouse, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: storehouse, zone: 'territory', seat: LEARNER }],
      phaseRefusal: 'Stay in Preparation for now: play Storehouse to your territory first.',
      notThatOne: [
        'Play Storehouse to your territory.',
        'Storehouse is in your hand. Play it to your territory.',
      ],
    },
    {
      id: 't1-fortress',
      kind: 'say',
      bubbles: [
        tim('happy', "A Fortress has no brigade, and it can be good or evil. This one's good.", atCard(storehouse)),
        tim('happy', "It searches your Reserve at the start of your Upkeep. We'll have to wait until your next Upkeep phase to use this effect.", atCard(storehouse)),
      ],
    },
    {
      // The same shape as Storehouse's (Tim, 12/09). An Artifact goes down
      // face down, in Preparation or Discard (REG p. 117-118, p. 102), and is
      // active only while face up (p. 92).
      id: 't1-ark-intro',
      kind: 'say',
      bubbles: [tim('happy', `The Ark of the Covenant is an Artifact ${ARTIFACT}, another new card type. Artifacts can be played face down in Preparation or Discard.`, atCard(ark))],
    },
    {
      // An Artifact played from the hand lands face down.
      id: 't1-ark',
      kind: 'do',
      bubble: tim('question', 'They do nothing until you turn them face up. Play the Ark to your territory.', atCard(ark)),
      allow: { moves: [{ card: ark, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: ark, zone: 'territory', seat: LEARNER }],
      phaseRefusal: 'Stay in Preparation for now: play the Ark of the Covenant to your territory first.',
      notThatOne: [
        'Play the Ark of the Covenant to your territory.',
        'The Ark of the Covenant is in your hand. Play it to your territory.',
      ],
    },
    {
      id: 't1-ark-up',
      kind: 'do',
      bubble: { ...tim('question', 'Turn it face up to activate it. You can activate one Artifact a turn, in your Preparation phase.', atCard(ark)), hint: 'card-menu' },
      allow: { menu: [{ card: ark, from: myTerritory, item: 'flip' }] },
      expect: [{ type: 'faceDown', card: ark, down: false }],
      phaseRefusal: 'Stay in Preparation for now: turn the Ark of the Covenant face up first.',
      notThatOne: [
        'Turn the Ark of the Covenant face up, from its menu.',
        "The Ark is face down in your territory. Open its menu and turn it face up.",
      ],
    },
    {
      id: 't1-ark-active',
      kind: 'say',
      bubbles: [tim('happy', "Now it prevents the ability of every character in battle, until it's face down again.", atCard(ark))],
    },
    {
      // A choice: Heroes down or kept in hand. The step ends on Battle.
      id: 't1-to-battle',
      kind: 'do',
      bubble: tim('question', "It's up to you: put your Heroes in your territory, or keep them in your hand. Then go on to Battle."),
      allow: { moves: down(joab, asahel) },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: TO_BATTLE_NOT,
      notThisCard: [
        // The menu the learner has just used, tried again.
        { card: ark, line: 'Leave the Ark face up: face down, it prevents nothing.', preview: ark },
        { card: joab, line: NOT_YET },
        { card: asahel, line: NOT_YET },
        KEEP_THEM,
        KEEP_HIM,
        { card: helpForDavid, line: IN_BATTLE },
        KEEP_SON,
        ...inReserve('Go on to Battle.'),
      ],
    },
    {
      // A choice: either Hero, from wherever the learner left him. The lines
      // after hold for both: Joab 6 / 6 and Asahel 4 / 5 against Raiders 7 / 6.
      id: 't1-attack',
      kind: 'do',
      bubble: attackLine(lostBoy),
      allow: { moves: intoBattle(joab, asahel) },
      expect: [{ type: 'anyOf', of: [inBattle(joab), inBattle(asahel)] }],
      notThatOne: ATTACK_NOT,
      notThisCard: [
        { card: keepers, line: HEROES_ATTACK },
        { card: archelaus, line: HEROES_ATTACK },
        { card: helpForDavid, line: ATTACK_FIRST },
        KEEP_SON,
        ...inReserve('Attack with Joab or Asahel.'),
      ],
    },
    {
      // Their territory is empty on turn 1, so they block from the hand.
      id: 't1-block',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with Philistine Raiders, from their hand.', undefined, raiders),
      actions: [{ type: 'block', character: raiders }],
    },
    {
      // The Ark pays for itself in front of the learner.
      id: 't1-prevented',
      kind: 'say',
      bubbles: [tim('surprised', "Philistine Raiders may discard a good card in a territory. That could've been your Storehouse.", undefined, raiders)],
    },
    {
      // Marked on the card the way lesson 4 marks a prevented Sword (Tim,
      // 12/09: "shouldn't Philistine Raiders say prevented on it"). The table
      // drops the note when they're discarded.
      id: 't1-ark-prevents',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Your Ark prevented it.', atCard(raiders), ark),
      actions: [{ type: 'setNote', card: raiders, text: PREVENTED }],
    },
    {
      // Joab: both would fall, and they played last. Asahel: losing. Either
      // way the initiative is the learner's. Raiders' 7 beats Joab's
      // toughness 6 and Asahel's 5: the line gives both, as it can't know
      // which attacked. ("Won't survive that alone" invited a band.)
      id: 't1-numbers',
      kind: 'say',
      bubbles: [tim('sad', "Philistine Raiders are 7 / 6, and their strength 7 beats Joab's toughness 6 or Asahel's 5. It's your move.", atTotals, raiders)],
    },
    {
      // Nobody has drawn yet: they hold seven (eight dealt, Raiders played),
      // the learner five or four (eight dealt, Storehouse, the Ark, the
      // attacker, and maybe the other Hero put down).
      id: 't1-hands',
      kind: 'say',
      bubbles: [
        tim('happy', 'Before you play anything, count the hands: they hold seven cards, and you hold five at most.', atZone('hand', OPPONENT)),
        tim('happy', "That's called hand advantage, and right now it's theirs.", atZone('hand', OPPONENT)),
        tim('happy', "Now read Help for David: If your opponent has hand advantage, draw 1. They do, so you'll draw.", atCard(helpForDavid)),
      ],
    },
    {
      // Passing here is refused: Joab would win the soul and fall with
      // Raiders, and the enhancement saves him.
      id: 't1-enhance',
      kind: 'do',
      bubble: tim('question', 'Play Help for David on your Hero.', atCard(helpForDavid)),
      allow: { moves: [played(helpForDavid)] },
      expect: [inBattle(helpForDavid)],
      notThatOne: [
        'Play Help for David on your Hero: put it into battle with him.',
        'Your Hero falls without Help for David. Put it into battle with him.',
      ],
      notThisCard: [
        { card: joab, line: `${SECOND_HERO} Play Help for David on your Hero.` },
        { card: asahel, line: `${SECOND_HERO} Play Help for David on your Hero.` },
        KEEP_SON,
        ...inReserve('Play Help for David.'),
      ],
    },
    {
      // The card's ability, carried out by the learner: one card, Hushai.
      id: 't1-draw',
      kind: 'do',
      // "Press the Draw button": Tim's words (12/09). On a phone the toolbar
      // is folded, so the ring goes round the deck, which draws as well. The
      // reason has been said twice already, at t1-hands.
      bubble: tim('question', 'Help for David says draw 1. Press the Draw button.', atControl('draw'), helpForDavid),
      allow: { controls: ['draw'] },
      draws: 1,
      expect: [inMyHand(hushai)],
      notThatOne: [
        'Help for David says draw 1. Press the Draw button.',
        'Help for David lets you draw one card. Press the Draw button.',
      ],
    },
    {
      // Joab 9 / 9 or Asahel 7 / 8 against 7 / 6: winning.
      id: 't1-drawn',
      kind: 'say',
      bubbles: [tim('happy', "That's Hushai, a third Hero for later. And Help for David's 3 / 3 has your Hero winning now.", atTotals, hushai)],
    },
    {
      id: 't1-win',
      kind: 'do',
      bubble: tim('question', "They've nothing to play. Choose Win Battle.", atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
      notThisCard: [KEEP_SON],
    },
    {
      id: 't1-soul',
      kind: 'opponent',
      bubble: tim('happy', 'Philistine Raiders are defeated, and they give up their Lost Soul. One rescued, four to go!', atZone('land-of-redemption', LEARNER), raiders),
      actions: [
        { type: 'discard', card: raiders },
        { type: 'chooseSoul', soul: lostBoy },
        { type: 'arrange', card: joab, at: HERO_ROW[0] },
        { type: 'arrange', card: asahel, at: HERO_ROW[1] },
        { type: 'arrange', card: storehouse, at: MY_FORTRESS },
        { type: 'arrange', card: ark, at: MY_ARK },
      ],
    },
    {
      id: 't1-end-turn',
      kind: 'do',
      bubble: tim('question', "The battle's over, so the table moved on to Discard by itself. Choose End Turn.", atControl('end-turn')),
      // A Hero still in the hand may go down first, as in Preparation.
      allow: { moves: down(joab, asahel, hushai), controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
      notThisCard: [KEEP_THEM, KEEP_HIM],
    },

    // --- Turn 2, opponent: the Ark works on your characters too ---------------
    {
      id: 't2-prepares',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'They draw three: a Lost Soul goes to their Land of Bondage, and a Hero to their territory.', atCard(shepherds)),
      // MY_ROWS second: the step's phase is set before its first action, and
      // an arrange with nothing to move is passed over.
      actions: [{ type: 'playToTerritory', card: aaron, at: THEIR_HERO_ROW[0] }, ...MY_ROWS],
      waitForNext: 'after',
    },
    {
      // They hold no band ability, so Moses is alone.
      id: 't2-attack',
      kind: 'opponent',
      phase: 'battle',
      bubble: tim('surprised', "Moses attacks from their hand. He's 10 / 10.", undefined, moses),
      actions: [{ type: 'attack', hero: moses }],
    },
    {
      // The one guiding line before the block.
      id: 't2-ark',
      kind: 'say',
      bubbles: [tim('happy', "Your Ark is still face up, and it prevents every character's ability in battle. Yours too.", atCard(ark))],
    },
    ...mosesBlocked('t2'),
    {
      // A Fortress may be played in the Discard Phase too (Tim, 12/08).
      id: 't2-outpost',
      kind: 'opponent',
      phase: 'discard',
      bubble: tim('surprised', 'They put Philistine Outpost in their territory.', atZone('territory', OPPONENT), outpost),
      actions: [{ type: 'playToTerritory', card: outpost, at: THEIR_FORTRESS }],
      waitForNext: 'after',
    },
    {
      id: 't2-fortress',
      kind: 'say',
      bubbles: [
        tim('happy', `They just played an evil Fortress ${EVIL_FORTRESS}. Let's take a look at it!`, atCard(outpost)),
        tim('happy', 'They played it after the battle. A Fortress can go down in Preparation or in Discard.', atCard(outpost)),
      ],
    },
    {
      id: 't2-end',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 3, learner: Storehouse, and Goliath ------------------------------
    {
      id: 't3-start',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(fleece, handsUp, samsons)), dim: false },
        { ...tim('happy', "One enhancement's white and one's gold. Neither matches your purple Heroes, so they'll wait in your hand.", atCards(handsUp, samsons)), dim: false },
      ],
    },
    {
      id: 't3-upkeep',
      kind: 'do',
      bubble: tim('question', 'Go on to Upkeep. This time something happens there.'),
      allow: {},
      expect: [{ type: 'phase', phase: 'upkeep', only: true }],
      notThatOne: ['Move the phase bar on to Upkeep.', 'Upkeep comes after Draw. Go on to Upkeep.'],
    },
    {
      // Their Outpost first, then the Reserve: what to take, and why.
      id: 't3-storehouse',
      kind: 'say',
      bubbles: [
        tim('happy', "Storehouse's turn: at the start of your Upkeep, you search your Reserve for a good card.", atCard(storehouse)),
        tim('happy', 'Look at their Outpost first. It can bring a Philistine out of their Reserve in the middle of a battle.', atCard(outpost)),
        tim('question', "You can't see their Reserve. So take something that can remove a character.", atZone('reserve', LEARNER)),
      ],
    },
    {
      // A choice: David's Staff or Five Smooth Stones, both right. The line
      // says where the card goes, not how: a drag on desktop, Move to... on a
      // phone, and the window's own hint says which. A wrong card closes the
      // window, and its line sends the learner back in.
      id: 't3-search',
      kind: 'do',
      bubble: tim('question', 'Open your Reserve and pick a card. Put it in your hand.', atZone('reserve', LEARNER), storehouse),
      allow: { moves: [taken(staff), taken(stones)] },
      expect: [{ type: 'anyOf', of: [inMyHand(staff), inMyHand(stones)] }],
      phaseRefusal: SEARCH_FIRST,
      notThatOne: [
        'Storehouse gives you one good card. Open your Reserve and put one in your hand.',
        'Take a card that can remove a character. Open your Reserve and put it in your hand.',
      ],
      notThisCard: [
        { card: abishai, line: "Abishai's a big Hero, but you can't see who's coming. Take a card that can remove a character.", preview: abishai },
        { card: shields, line: 'Shields of Gold adds numbers. You want a card that can remove whoever their Outpost brings.', preview: shields },
      ],
    },
    {
      // The pick decides how Goliath leaves the battle, and what turn 5 has to work with.
      id: 't3-pick',
      kind: 'branch',
      routes: [
        { id: 'staff', when: inMyHand(staff) },
        { id: 'stones', when: inMyHand(stones) },
      ],
    },
    {
      // Tim's words (12/09), at the first Upkeep trigger the learner has used.
      id: 't3-upkeep-triggers',
      kind: 'say',
      bubbles: [tim('happy', 'Upkeep triggers can be very powerful, but also easy to forget. It takes some time to remember them consistently!', atCard(storehouse))],
    },
    {
      id: 't3-preparation',
      kind: 'do',
      bubble: tim('question', 'Now go on to Preparation.'),
      allow: {},
      expect: [{ type: 'phase', phase: 'preparation', only: true }],
      notThatOne: ['Move the phase bar on to Preparation.', 'Preparation comes after Upkeep. Go on to it now.'],
    },
    {
      id: 't3-fleece',
      kind: 'do',
      // The line says where the card goes and that it lands face down by
      // itself: told to "put it face down by your Ark", Tim (12/09) went for
      // the Ark, and its line there was about turning it over.
      bubble: tim('question', 'Wool Fleece is another Artifact, and only one can be face up. Put it in your territory: it lands face down by your Ark.', atCard(fleece)),
      allow: { moves: [{ card: fleece, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: fleece, zone: 'territory', seat: LEARNER }],
      phaseRefusal: 'Stay in Preparation for now: put Wool Fleece in your territory first.',
      notThatOne: [
        'Put Wool Fleece in your territory, face down by your Ark.',
        'Wool Fleece is in your hand. Put it in your territory, where it lands face down.',
      ],
      notThisCard: [{ card: ark, line: 'Leave your Ark alone. Put Wool Fleece in your territory, and it lands face down beside it.', preview: fleece }],
    },
    {
      // Heroes down or kept in hand, the learner's call. Turning the Fleece
      // up, or the Ark down, is refused.
      id: 't3-to-battle',
      kind: 'do',
      bubble: tim('question', 'Heroes in your territory or in your hand, your call again. Then go on to Battle.'),
      allow: { moves: down(joab, asahel, hushai, keepers, archelaus) },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: TO_BATTLE_NOT,
      notThisCard: [
        { card: fleece, line: KEEP_ARK_3_FLEECE, preview: ark },
        { card: ark, line: KEEP_ARK_3, preview: ark },
        { card: joab, line: NOT_YET },
        { card: asahel, line: NOT_YET },
        { card: hushai, line: NOT_YET },
        { card: staff, line: IN_BATTLE },
        { card: stones, line: IN_BATTLE },
        KEEP_SON,
      ],
    },
    {
      // A choice: any of the three. Each beats the Governors' 2 / 4.
      id: 't3-attack',
      kind: 'do',
      bubble: attackLine(shepherds),
      allow: { moves: intoBattle(joab, asahel, hushai) },
      expect: [{ type: 'anyOf', of: [inBattle(joab), inBattle(asahel), inBattle(hushai)] }],
      notThatOne: ATTACK_NOT,
      notThisCard: [
        { card: keepers, line: HEROES_ATTACK },
        { card: archelaus, line: HEROES_ATTACK },
        { card: staff, line: ATTACK_FIRST },
        { card: stones, line: ATTACK_FIRST },
        ...NO_USE,
        KEEP_SON,
      ],
    },
    {
      // The only Evil Character they hold.
      id: 't3-block',
      kind: 'opponent',
      bubble: tim('surprised', 'They block with Philistine Governors, from their hand.', undefined, governors),
      actions: [{ type: 'block', character: governors }],
    },
    {
      id: 't3-why',
      kind: 'say',
      bubbles: [tim('question', "Philistine Governors, a 2 / 4, can't stop your Hero. Why would they block with that?", atTotals, governors)],
    },
    {
      // Losing gave them the initiative, and the Outpost needs it.
      id: 't3-initiative',
      kind: 'say',
      bubbles: [tim('surprised', "You're winning, so they have initiative. That's what their Outpost was waiting for.", atBanner, outpost)],
    },
    {
      // Goliath and not Ishbibenob: with the Ark up his ability would be
      // prevented, and Goliath is bigger. No line says so; the learner has
      // not seen Ishbibenob yet.
      id: 't3-outpost',
      kind: 'opponent',
      bubble: tim('surprised', 'They discarded the Outpost, and Goliath came out of their Reserve.', undefined, goliath),
      actions: [
        { type: 'discard', card: outpost },
        { type: 'moveCard', card: goliath, to: theirBattleSide },
      ],
    },
    {
      // Their side is 14 / 16 now.
      id: 't3-goliath',
      kind: 'say',
      bubbles: [tim('sad', "Goliath's a 12 / 12, so now you're losing. Time for the card you took.", atTotals, goliath)],
    },
    // The Staff: played, put in the Reserve as its cost, and Goliath goes back to their hand.
    ...staffPlayed('t3', { branch: 't3-pick', id: 'staff' }, "David's Staff says: Reserve this card to bounce a card. Play it on your Hero.", [
      { card: joab, line: SECOND_HERO },
      { card: asahel, line: SECOND_HERO },
      { card: hushai, line: SECOND_HERO },
      ...NO_USE,
      KEEP_SON,
    ]),
    {
      id: 't3-staff-bounce',
      kind: 'opponent',
      route: { branch: 't3-pick', id: 'staff' },
      abilityEffect: true,
      leavesBattleByAbility: [goliath],
      bubble: tim('happy', 'Putting the Staff in your Reserve is its cost. Now Goliath goes back to their hand.', atCard(goliath)),
      actions: [{ type: 'moveCard', card: goliath, to: theirHand }],
    },
    // The Stones: played, and the learner discards Goliath. Aimed at the
    // Governors they'd leave Goliath winning the battle.
    stonesPlayed('t3', { branch: 't3-pick', id: 'stones' }, 'Five Smooth Stones says: Discard an evil card in battle. Regardless of protect abilities. Play it on your Hero.', [
      { card: joab, line: SECOND_HERO },
      { card: asahel, line: SECOND_HERO },
      { card: hushai, line: SECOND_HERO },
      ...NO_USE,
      KEEP_SON,
    ]),
    ...stonesCarried('t3', { branch: 't3-pick', id: 'stones' }, STONES_CHOOSE),
    goliathDiscarded('t3', { branch: 't3-pick', id: 'stones' }, [
      { card: governors, line: "Goliath's the one winning them this battle. Discard him." },
    ]),
    {
      // Either way only the Governors are left, and every attacker beats them.
      id: 't3-win',
      kind: 'do',
      bubble: tim('question', "Only Philistine Governors are left, and they've nothing to play. Choose Win Battle.", atControl('win-battle'), governors),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: WIN_NOT,
      notThisCard: [KEEP_SON],
    },
    {
      id: 't3-soul',
      kind: 'opponent',
      bubble: tim('happy', 'Philistine Governors are defeated, and they give up their Lost Soul. Two rescued, three to go!', atZone('land-of-redemption', LEARNER), governors),
      actions: [
        { type: 'discard', card: governors },
        { type: 'chooseSoul', soul: shepherds },
        ...MY_ROWS,
        { type: 'arrange', card: fleece, at: MY_FLEECE },
      ],
    },
    {
      // What the pick cost.
      id: 't3-staff-cost',
      kind: 'say',
      route: { branch: 't3-pick', id: 'staff' },
      bubbles: [tim('happy', "Goliath's back in their hand. But your Staff is back in your Reserve, and Storehouse can find it again next turn.", atZone('reserve', LEARNER), staff)],
    },
    // What the Stones cost, by who carried them. One line each. A second
    // compared the Staff, a card this learner never took (Tim, 12/09: "doesn't
    // make any sense for those who didn't pick up the staff").
    ...[joab, asahel].map((hero): Step => ({
      id: `t3-stones-kept-${hero.name.toLowerCase()}`,
      kind: 'say',
      route: { branch: 't3-carrier', id: hero.name.toLowerCase() },
      bubbles: [tim('happy', `Goliath's gone for good. ${hero.name}'s a warrior ${WARRIOR}, so he took Five Smooth Stones home with him.`, atCards(hero, stones), stones)],
    })),
    {
      id: 't3-stones-lost',
      kind: 'say',
      route: { branch: 't3-carrier', id: 'hushai' },
      bubbles: [tim('happy', `Goliath's gone for good. So are your Stones: Hushai isn't a warrior ${WARRIOR}, so he can't keep a weapon ${WEAPON}.`, atZone('discard', LEARNER), stones)],
    },
    {
      id: 't3-end-turn',
      kind: 'do',
      bubble: tim('question', 'Nothing else to do this turn. Choose End Turn.', atControl('end-turn')),
      // Any character still in the hand may go down first (Tim, 12/09).
      allow: { moves: down(joab, asahel, hushai, keepers, archelaus), controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: OPPONENT }],
      notThatOne: END_TURN_NOT,
    },

    // --- Turn 4, opponent: their Artifact, and their Reserve -------------------
    {
      // Lahmi came in their draw and stays in their hand; no line names him
      // yet. Two Heroes down keep their hand at eight or fewer.
      id: 't4-prepares',
      kind: 'opponent',
      phase: 'preparation',
      bubble: tim('happy', 'Their turn. They put two more Heroes in their territory, and one card face down.', atZone('territory', OPPONENT)),
      // MY_ROWS after their own cards: the step's phase is set before its
      // first action, and an arrange with nothing to move is passed over.
      actions: [
        { type: 'playToTerritory', card: bezalel, at: THEIR_HERO_ROW[2] },
        { type: 'playToTerritory', card: miriam, at: THEIR_HERO_ROW[3] },
        { type: 'playToTerritory', card: altar, at: THEIR_ARTIFACT },
        ...MY_ROWS,
      ],
      waitForNext: 'after',
    },
    {
      // Down and up in one Preparation, as the learner's Ark on turn 1.
      id: 't4-altar',
      kind: 'opponent',
      bubble: tim('surprised', "That's an Artifact of theirs: Altar of Dagon. Turned face up, it takes a black card from their Reserve.", atCard(altar)),
      actions: [
        { type: 'flip', card: altar, faceDown: false },
        { type: 'moveCard', card: ishbibenob, to: theirHand },
      ],
    },
    {
      // A card found by a search is shown: the one card in their hand the preview may show.
      id: 't4-shown',
      kind: 'say',
      bubbles: [tim('happy', 'They have to show you what they take. Read him: he negates enhancements.', undefined, ishbibenob)],
    },
    {
      // Prison Keepers in the learner's territory is a block they can see.
      // In the hand still (turn 2 cost a soul), Moses comes again.
      id: 't4-moses',
      kind: 'branch',
      routes: [
        { id: 'stays', when: { type: 'cardInZone', card: keepers, zone: 'territory', seat: LEARNER } },
        { id: 'attacks', when: { type: 'not', of: { type: 'cardInZone', card: keepers, zone: 'territory', seat: LEARNER } } },
      ],
    },
    {
      id: 't4-stays',
      kind: 'say',
      route: { branch: 't4-moses', id: 'stays' },
      // Tim, 12/09, of "They can see Prison Keepers… A player doesn't have to
      // attack.": "makes no sense to new players".
      bubbles: [tim('happy', "Moses can't beat Prison Keepers, and your opponent can see them waiting in your territory. So they don't attack this turn.", atCard(keepers))],
    },
    {
      id: 't4-attack',
      kind: 'opponent',
      route: { branch: 't4-moses', id: 'attacks' },
      phase: 'battle',
      bubble: tim('surprised', "Moses attacks again, alone, from their territory. Your Ark's still face up.", undefined, moses),
      actions: [{ type: 'attack', hero: moses }],
    },
    ...mosesBlocked('t4', { branch: 't4-moses', id: 'attacks' }),
    {
      id: 't4-end',
      kind: 'opponent',
      bubble: tim('happy', THEY_END_TURN),
      actions: [{ type: 'endTurn' }],
      waitForNext: 'before',
    },

    // --- Turn 5, learner: both Artifacts in one battle, then two Dominants -----
    {
      id: 't5-start',
      kind: 'say',
      bubbles: [
        { ...tim('happy', 'Your turn. These are the three cards you drew.', atCards(dedicated, newJerusalem, ladder)), dim: false },
        { ...tim('happy', "New Jerusalem copies the last good Dominant you played this phase. Right after Son of God, that's a second soul.", atCard(newJerusalem)), dim: false },
      ],
    },
    {
      id: 't5-upkeep',
      kind: 'do',
      bubble: tim('question', "Go on to Upkeep for Storehouse's search.", undefined, storehouse),
      allow: {},
      expect: [{ type: 'phase', phase: 'upkeep', only: true }],
      notThatOne: ['Move the phase bar on to Upkeep.', 'Storehouse searches in Upkeep. Go on to Upkeep.'],
    },
    // The learner knows what they hold: the line before the pick says what
    // they've seen go to that hand.
    searchAgain('staff'),
    searchAgain('stones'),
    {
      id: 't5-pick',
      kind: 'branch',
      routes: [
        { id: 'staff', when: inMyHand(staff) },
        { id: 'stones', when: inMyHand(stones) },
      ],
    },
    {
      id: 't5-preparation',
      kind: 'do',
      bubble: tim('question', 'Now go on to Preparation.'),
      allow: {},
      expect: [{ type: 'phase', phase: 'preparation', only: true }],
      notThatOne: ['Move the phase bar on to Preparation.', 'Preparation comes after Upkeep. Go on to it now.'],
    },
    {
      // Two problems, one activation. It ends on a question, not the answer.
      id: 't5-plan',
      kind: 'say',
      bubbles: [
        tim('happy', 'You need three more souls: this battle, Son of God and New Jerusalem. Their Land of Bondage holds two.', atZone('land-of-bondage', OPPONENT), sonOfGod),
        tim('happy', 'Wool Fleece could bring out a third. But turn it face up now and your Ark goes face down.', atCard(fleece)),
        tim('sad', 'And Ishbibenob negates enhancements unless your Ark prevents him.', undefined, ishbibenob),
        tim('question', 'Dedicated to the Lord activates an Artifact mid-battle. So which one do you want face up when they block?', atCard(dedicated), dedicated),
      ],
    },
    {
      // Turning the Fleece up in Preparation, or the Ark down, is refused.
      id: 't5-to-battle',
      kind: 'do',
      bubble: tim('question', 'Put Heroes in your territory if you like, then go on to Battle.'),
      allow: { moves: down(joab, asahel, hushai, keepers, archelaus) },
      expect: [{ type: 'phase', phase: 'battle' }],
      notThatOne: TO_BATTLE_NOT,
      notThisCard: [
        { card: fleece, line: KEEP_ARK_5, preview: ark },
        { card: ark, line: KEEP_ARK_5, preview: ark },
        { card: joab, line: NOT_YET },
        { card: asahel, line: NOT_YET },
        { card: hushai, line: NOT_YET },
        { card: dedicated, line: IN_BATTLE },
        { card: staff, line: IN_BATTLE },
        { card: stones, line: IN_BATTLE },
        KEEP_SON,
        KEEP_NEW_JERUSALEM,
      ],
    },
    {
      id: 't5-attack',
      kind: 'do',
      bubble: attackLine(widow),
      allow: { moves: intoBattle(joab, asahel, hushai) },
      expect: [{ type: 'anyOf', of: [inBattle(joab), inBattle(asahel), inBattle(hushai)] }],
      notThatOne: ATTACK_NOT,
      notThisCard: [
        { card: keepers, line: HEROES_ATTACK },
        { card: archelaus, line: HEROES_ATTACK },
        { card: dedicated, line: ATTACK_FIRST },
        { card: staff, line: ATTACK_FIRST },
        { card: stones, line: ATTACK_FIRST },
        ...NO_USE_TURN_5,
        KEEP_SON,
        KEEP_NEW_JERUSALEM,
      ],
    },
    // A warrior who kept the Stones on turn 3 brings them: a weapon's ability
    // happens again as its warrior enters battle (lesson 2's `weapon-again`),
    // and here that is before any block, with no evil card in battle to take.
    {
      id: 't5-armed',
      kind: 'branch',
      route: { branch: 't3-pick', id: 'stones' },
      routes: [{ id: 'carried', when: inBattle(stones) }],
    },
    {
      id: 't5-stones-again',
      kind: 'say',
      route: { branch: 't5-armed', id: 'carried' },
      bubbles: [
        tim('happy', 'Your Hero carried Five Smooth Stones into battle, so its ability happens again.', atCard(stones), stones),
        tim('sad', "But nobody's blocked yet, so there's no evil card in battle to discard.", atZone('battle', OPPONENT)),
      ],
    },
    // They block with their biggest giant. With the Ark up, Ishbibenob's
    // ability would be prevented, so he is only an 8 / 10 and they have
    // bigger: Goliath if the Staff sent him back to their hand on turn 3,
    // Lahmi if the Stones discarded him.
    {
      id: 't5-block-goliath',
      kind: 'opponent',
      route: { branch: 't3-pick', id: 'staff' },
      bubble: tim('surprised', 'They block with Goliath, from their hand.', undefined, goliath),
      actions: [{ type: 'block', character: goliath }],
    },
    {
      id: 't5-block-lahmi',
      kind: 'opponent',
      route: { branch: 't3-pick', id: 'stones' },
      bubble: tim('surprised', 'They block with Lahmi, from their hand.', undefined, lahmi),
      actions: [{ type: 'block', character: lahmi }],
    },
    {
      // Marked "Prevented" like Raiders and Archelaus. The note goes when the
      // Staff sends him back to their hand.
      id: 't5-lahmi',
      kind: 'opponent',
      route: { branch: 't3-pick', id: 'stones' },
      abilityEffect: true,
      bubble: tim('happy', 'Lahmi takes a weapon from their deck. Your Ark prevented that.', atCard(lahmi)),
      actions: [{ type: 'setNote', card: lahmi, text: PREVENTED }],
    },
    {
      // The blocker is in and can't be swapped: the Ark has done its work.
      id: 't5-kept-back',
      kind: 'say',
      bubbles: [
        tim('happy', "They kept Ishbibenob back. With your Ark up, his ability would've been prevented.", undefined, ishbibenob),
        tim('happy', "Their blocker's in, and they can't change it. Your Ark has done its job.", atCard(ark)),
      ],
    },
    {
      // Losing, so the initiative is the learner's. The card is 1 / 1: still
      // losing after it, so the card from the Reserve can follow. Removing
      // the blocker first would leave the learner winning, with no initiative
      // to play another enhancement.
      id: 't5-dedicated',
      kind: 'do',
      bubble: tim('question', "Play Dedicated to the Lord on your Hero now, while you're losing. Once you're winning, you can't play an enhancement.", atCard(dedicated)),
      allow: { moves: [played(dedicated)] },
      expect: [inBattle(dedicated)],
      notThatOne: [
        'Play Dedicated to the Lord on your Hero: put it into battle with him.',
        'Dedicated to the Lord is in your hand. Put it into battle with your Hero.',
      ],
      notThisCard: [
        dedicatedFirst(staff),
        dedicatedFirst(stones),
        { card: joab, line: SECOND_HERO },
        { card: asahel, line: SECOND_HERO },
        { card: hushai, line: SECOND_HERO },
        ...NO_USE_TURN_5,
        FINISH_SON,
        FINISH_NEW_JERUSALEM,
      ],
    },
    {
      id: 't5-fleece-up',
      kind: 'do',
      bubble: { ...tim('question', 'Dedicated to the Lord says: Activate an Artifact. Turn Wool Fleece face up.', atCard(fleece)), hint: 'card-menu' },
      allow: { menu: [{ card: fleece, from: myTerritory, item: 'flip' }] },
      expect: [{ type: 'faceDown', card: fleece, down: false }],
      notThatOne: [
        'Turn Wool Fleece face up, from its menu.',
        'Wool Fleece is face down in your territory. Open its menu and turn it face up.',
      ],
      notThisCard: [
        fleeceFirst(staff),
        fleeceFirst(stones),
        { card: ark, line: 'Turn Wool Fleece face up, and your Ark goes face down by itself.', preview: ark },
        FINISH_SON,
        FINISH_NEW_JERUSALEM,
      ],
    },
    {
      // An Artifact already active there is deactivated first (REG p. 25).
      id: 't5-ark-down',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Only one Artifact is active at a time, so the Ark went face down.', atCard(ark)),
      actions: [{ type: 'flip', card: ark, faceDown: true }],
    },
    {
      // The Fleece, carried out: a soul from their deck to their Land of Bondage.
      id: 't5-fleece-soul',
      kind: 'opponent',
      abilityEffect: true,
      bubble: tim('happy', 'Wool Fleece says: Play a Lost Soul from a deck. One comes out of their deck, into their Land of Bondage.', atCard(fleece)),
      actions: [{ type: 'soulFromDeck', card: fleeceSoul }],
    },
    {
      id: 't5-three',
      kind: 'say',
      bubbles: [tim('happy', 'Three souls over there: one for this battle, one for Son of God, one for New Jerusalem.', atZone('land-of-bondage', OPPONENT), sonOfGod)],
    },
    // The card from the Reserve removes their blocker. It is their last
    // character, so they get Special Initiative first, and hold nothing to play.
    ...staffPlayed('t5', { branch: 't5-pick', id: 'staff' }, "Now remove him with the card from your Reserve. Play David's Staff on your Hero.", [
      ...NO_USE_TURN_5,
      FINISH_SON,
      FINISH_NEW_JERUSALEM,
    ]),
    {
      id: 't5-staff-special',
      kind: 'opponent',
      route: { branch: 't5-pick', id: 'staff' },
      banner: THEIR_ONE_CHANCE,
      bubble: tim('happy', "David's Staff would take their last character out of battle, so they get Special Initiative. They've nothing to play.", atBanner, staff),
      actions: [],
    },
    {
      // The Staff sends back whoever blocked: Goliath, or Lahmi after turn 3's Stones.
      id: 't5-bounce',
      kind: 'branch',
      route: { branch: 't5-pick', id: 'staff' },
      routes: [
        { id: 'goliath', when: { type: 'cardInBattle', card: goliath, side: OPPONENT } },
        { id: 'lahmi', when: { type: 'cardInBattle', card: lahmi, side: OPPONENT } },
      ],
    },
    {
      id: 't5-bounce-goliath',
      kind: 'opponent',
      route: { branch: 't5-bounce', id: 'goliath' },
      abilityEffect: true,
      leavesBattleByAbility: [goliath],
      bubble: tim('happy', "Goliath goes back to their hand, and nothing's blocking you now.", atCard(goliath)),
      actions: [{ type: 'moveCard', card: goliath, to: theirHand }],
    },
    {
      id: 't5-bounce-lahmi',
      kind: 'opponent',
      route: { branch: 't5-bounce', id: 'lahmi' },
      abilityEffect: true,
      leavesBattleByAbility: [lahmi],
      bubble: tim('happy', "Lahmi goes back to their hand, and nothing's blocking you now.", atCard(lahmi)),
      actions: [{ type: 'moveCard', card: lahmi, to: theirHand }],
    },
    // The Stones are in the Reserve on turn 5 only after turn 3's Staff, so the blocker is Goliath.
    stonesPlayed('t5', { branch: 't5-pick', id: 'stones' }, 'Now remove him with the card from your Reserve. Play Five Smooth Stones on your Hero.', [
      ...NO_USE_TURN_5,
      FINISH_SON,
      FINISH_NEW_JERUSALEM,
    ]),
    ...stonesCarried('t5', { branch: 't5-pick', id: 'stones' }),
    {
      id: 't5-stones-special',
      kind: 'opponent',
      route: { branch: 't5-pick', id: 'stones' },
      banner: THEIR_ONE_CHANCE,
      bubble: tim('happy', "Five Smooth Stones would discard their last character, so they get Special Initiative. They've nothing to play.", atBanner, stones),
      actions: [],
    },
    goliathDiscarded('t5', { branch: 't5-pick', id: 'stones' }, [FINISH_SON, FINISH_NEW_JERUSALEM]),
    {
      // Son of God played with the battle still open is refused: New
      // Jerusalem copies a Dominant played in the same phase.
      id: 't5-win',
      kind: 'do',
      bubble: tim('question', "Nothing's blocking your Hero now. Choose Win Battle.", atControl('win-battle')),
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Not that one. Choose Win Battle, next to the battle zone.', "Nobody's blocking, so the battle's yours. Choose Win Battle."],
      notThisCard: [FINISH_SON, FINISH_NEW_JERUSALEM],
    },
    {
      id: 't5-soul',
      kind: 'opponent',
      bubble: tim('happy', 'They give up a Lost Soul. Three rescued, two to go!', atZone('land-of-redemption', LEARNER)),
      actions: [
        { type: 'chooseSoul', soul: widow },
        ...MY_ROWS,
      ],
    },
    {
      // The soul given up moved the table on to Discard: both Dominants are played in that one phase.
      id: 't5-son-of-god',
      kind: 'do',
      bubble: tim('question', 'Now for Son of God: Negate and rescue a Lost Soul. Play it: put it in your territory.', atCard(sonOfGod)),
      allow: { moves: [{ card: sonOfGod, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: sonOfGod, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Play Son of God by putting it in your territory.',
        'Son of God is in your hand. Put it in your territory.',
      ],
      notThisCard: [{ card: newJerusalem, line: "New Jerusalem copies a Dominant you've already played. Son of God goes first.", preview: newJerusalem }],
    },
    {
      // Either of the two left: New Jerusalem takes the other.
      id: 't5-rescue',
      kind: 'do',
      bubble: { ...tim('question', 'Rescue either of their Lost Souls, from its menu or by moving it.', atCards(shutDoor, fleeceSoul)), hint: 'card-menu' },
      allow: {
        moves: [shutDoor, fleeceSoul].map((card) => ({ card, from: theirBondage, to: myRedemption })),
        menu: [shutDoor, fleeceSoul].map((card) => ({ card, from: theirBondage, item: 'rescue' as const })),
      },
      expect: [{ type: 'souls', seat: LEARNER, count: 4 }],
      notThatOne: [
        'Rescue one of their Lost Souls from its menu, or move it to your Land of Redemption.',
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
      id: 't5-new-jerusalem',
      kind: 'do',
      bubble: tim('question', 'New Jerusalem says: Copy the last good Dominant played during this phase. Play it: put it in your territory.', atCard(newJerusalem)),
      allow: { moves: [{ card: newJerusalem, from: myHand, to: myTerritory }] },
      expect: [{ type: 'cardInZone', card: newJerusalem, zone: 'territory', seat: LEARNER }],
      notThatOne: [
        'Play New Jerusalem by putting it in your territory.',
        'New Jerusalem is in your hand. Put it in your territory.',
      ],
    },
    {
      id: 't5-rescue-last',
      kind: 'do',
      bubble: {
        ...tim('question', 'New Jerusalem copies Son of God, so rescue their last Lost Soul. Use its menu, or move it.', atZone('land-of-bondage', OPPONENT), newJerusalem),
        hint: 'card-menu',
      },
      allow: {
        moves: [shutDoor, fleeceSoul].map((card) => ({ card, from: theirBondage, to: myRedemption })),
        menu: [shutDoor, fleeceSoul].map((card) => ({ card, from: theirBondage, item: 'rescue' as const })),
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
        tim('happy', "That's the game, to five this time! A Fortress, two Artifacts and your Reserve did the work.", atZone('land-of-redemption', LEARNER)),
        tim('happy', 'Next lesson: Picking your fight. Good game!'),
      ],
    },

    // --- End ----------------------------------------------------------------
    {
      id: 'done',
      kind: 'complete',
      bubble: tim('happy', 'Five Lost Souls rescued. You won again!'),
      learned: ['The Reserve', 'Fortresses', 'Artifacts', 'One active Artifact', 'Hand advantage'],
      note: 'In a real game, nobody may take a card from a Reserve until everyone has had a turn.',
    },
  ],
};
