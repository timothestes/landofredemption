// The teaching cards, for every lesson. They exist only for lessons: not in
// the card catalog, the deck builder or search. The cast is the site owner's:
// no red and no evil gold. The learner plays gold Judges and blocks with pale
// green Egyptians; the opponent plays purple mighty men and blocks with black
// Philistines, so that Samson can meet Goliath.
//
// The card data (names, brigades, numbers, references, abilities, image files)
// is read from `./beginnings.generated.json`, which is generated from the
// cards as they are edited in the Forge. Nothing about a card is typed in
// here: this file only picks cards out of that file by the names in
// `./cardNames`, so an edit there reaches the lessons by itself. A name that
// is not in the file fails loudly on import.
//
// A lesson's own cards are the ones in its two decks; its tests are about
// those. What is true of every card here (lessons/__tests__/cards.test.ts):
// no teaching card name has right-click abilities registered, though a name
// may match a printed card's, and `cardSet` is 'Lesson'. Both matter because
// the play table keys on a card's name.

import generated from './beginnings.generated.json';
import type { LessonCard, LessonCardType, LessonDeckCard } from './types';
import { CARD_NAMES as N } from './cardNames';
import { PINNED_PRINTINGS } from './pinnedPrintings';

const BY_KEY = new Map<string, LessonCard>(
  generated.map((row) => [
    row.key,
    {
      key: row.key,
      name: row.name,
      type: row.type as LessonCardType,
      brigade: row.brigade,
      strength: row.strength,
      toughness: row.toughness,
      alignment: row.alignment as LessonCard['alignment'],
      reference: row.reference,
      ability: row.specialAbility,
      identifier: row.identifier,
      cardSet: row.set,
      cardImgFile: row.imgFile,
    },
  ]),
);

/** A card by its name. A name printed more than once is asked for by key (`printing`). */
function card(name: string): LessonCard {
  if (PINNED_PRINTINGS.some((p) => p.title === name)) throw new Error(`"${name}" is printed more than once: ask for it by key`);
  const found = [...BY_KEY.values()].find((c) => c.name === name);
  if (!found) throw new Error(`Lesson card "${name}" is not in beginnings.generated.json`);
  return found;
}

/** One printing of a name the set prints more than once (see pinnedPrintings.ts). */
function printing(key: string): LessonCard {
  const found = BY_KEY.get(key);
  if (!found) throw new Error(`Lesson card "${key}" is not in beginnings.generated.json`);
  return found;
}

// --- The learner's side: Judges, with Egyptians to block ---------------------

// The cards the first lesson's script plays.
export const SAMSON = card(N.SAMSON);
export const STRENGTH = card(N.STRENGTH);
export const HONEY_FROM_A_LION = card(N.HONEY_FROM_A_LION);
export const EHUDS_DAGGER = card(N.EHUDS_DAGGER);
export const EGYPTIAN_CHARIOTEERS = card(N.EGYPTIAN_CHARIOTEERS);
export const PHARAOHS_HORSEMEN = card(N.PHARAOHS_HORSEMEN);
export const TALL_EGYPTIAN = card(N.TALL_EGYPTIAN);
export const PHARAOHS_BUTLER = card(N.PHARAOHS_BUTLER);
export const PALE_GREEN_ENHANCEMENT = card(N.PALE_GREEN_ENHANCEMENT);
// "Rescue a Lost Soul.": lessons 1 to 4. "Negate and rescue a Lost Soul.": lesson 5 on.
export const SON_OF_GOD = printing('son-of-god');
export const SON_OF_GOD_NEGATE = printing('son-of-god-negate');

// The rest of a real hand: cards the learner holds and the first lesson never plays.
export const GIDEON = card(N.GIDEON);
export const JEPHTHAH = card(N.JEPHTHAH);
export const TOLA = card(N.TOLA);
export const BARAK = card(N.BARAK);
export const SHAMGAR = card(N.SHAMGAR);
export const DEBORAH = card(N.DEBORAH);
export const SAMUEL = card(N.SAMUEL);
export const EGYPTIAN_ARCHER = card(N.EGYPTIAN_ARCHER);
export const EGYPTIAN_HARVESTERS = card(N.EGYPTIAN_HARVESTERS);
export const EGYPTIAN_SOOTHSAYERS = card(N.EGYPTIAN_SOOTHSAYERS);
export const PHARAOH = card(N.PHARAOH);

// Added for the second lesson.
export const ELI = card(N.ELI);
export const HANNAH = card(N.HANNAH);
export const GIDEONS_300 = card(N.GIDEONS_300);
export const THE_SWORD_OF_GIDEON = card(N.THE_SWORD_OF_GIDEON);
export const SAMSONS_STRENGTH = card(N.SAMSONS_STRENGTH);

// Added for the third lesson.
export const PRAYER_AT_MIZPEH = card(N.PRAYER_AT_MIZPEH);
export const MAKE_BRICKS = card(N.MAKE_BRICKS);
export const CRUEL_TASKMASTER = card(N.CRUEL_TASKMASTER);
export const EGYPTIAN_CHARIOTS = card(N.EGYPTIAN_CHARIOTS);
export const EGYPTIAN_WISE_MEN = card(N.EGYPTIAN_WISE_MEN);
export const JAWBONE_OF_A_DONKEY = card(N.JAWBONE_OF_A_DONKEY);

// Added for the fourth lesson: Dominants, which either seat may play. Each
// seat has its own Pillar of Fire and Christian Martyr.
export const PILLAR_OF_FIRE = card(N.PILLAR_OF_FIRE);
export const CHRISTIAN_MARTYR = card(N.CHRISTIAN_MARTYR);
export const NEW_JERUSALEM = card(N.NEW_JERUSALEM);
export const BURIAL = card(N.BURIAL);

// Also added for the fourth lesson.
export const JACOB = card(N.JACOB);
export const ABRAHAM = card(N.ABRAHAM);
export const ISAAC = card(N.ISAAC);
export const JACOBS_LADDER = card(N.JACOBS_LADDER);
export const ESAU = card(N.ESAU);
export const LABAN = card(N.LABAN);
export const ESAUS_ANGER = card(N.ESAUS_ANGER);

// Added for the fifth lesson: Lost Souls.
export const HARVEST_TIME = card(N.HARVEST_TIME);
export const SOLD_INTO_EGYPT = card(N.SOLD_INTO_EGYPT);

// The game server recognises a Lost Soul by "lost soul" in its name, so every
// Lost Soul's name must contain it. Names only need to be unique within one
// seat's deck, so both decks use some of the same souls.
export const LOST_SOUL_PRISONER = card(N.LOST_SOUL_PRISONER);
export const LOST_SOUL_SHUT_DOOR = card(N.LOST_SOUL_SHUT_DOOR);
export const LOST_SOUL_CAPTIVE = card(N.LOST_SOUL_CAPTIVE);
export const LOST_SOUL_WIDOW = card(N.LOST_SOUL_WIDOW);
export const LOST_SOUL_LOST_BOY = card(N.LOST_SOUL_LOST_BOY);
export const LOST_SOUL_SHEPHERDS = card(N.LOST_SOUL_SHEPHERDS);
// Souls with abilities, for the fifth lesson.
export const LOST_SOUL_NOT_BY_MIGHT = card(N.LOST_SOUL_NOT_BY_MIGHT);
export const LOST_SOUL_HUNGRY = card(N.LOST_SOUL_HUNGRY);
export const LOST_SOUL_ALONE = card(N.LOST_SOUL_ALONE);
export const LOST_SOUL_HARDENED = card(N.LOST_SOUL_HARDENED);

// --- The opponent's side: mighty men, with Philistines to block --------------

// The cards the first lesson's script plays.
export const ASAHEL = card(N.ASAHEL);
export const ABISHAI = card(N.ABISHAI);
export const JOAB = card(N.JOAB);
export const HUSHAI = card(N.HUSHAI);
export const GOLIATH = card(N.GOLIATH);
export const PHILISTINE_GOVERNORS = card(N.PHILISTINE_GOVERNORS);
export const TWELVE_FINGERED_GIANT = card(N.TWELVE_FINGERED_GIANT);
export const COME_AND_FIGHT = card(N.COME_AND_FIGHT);
export const NO_BLACKSMITHS = card(N.NO_BLACKSMITHS);
export const ISHBIBENOBS_SPEAR = card(N.ISHBIBENOBS_SPEAR);
export const ROYAL_PARADE = card(N.ROYAL_PARADE);

// The rest of its hand. In the first lesson the learner never sees these.
export const BENAIAH = card(N.BENAIAH);
export const ELEAZAR = card(N.ELEAZAR);
export const DAVID = card(N.DAVID);
export const JONATHAN = card(N.JONATHAN);
export const ELHANAN = card(N.ELHANAN);
export const SERVANTS_OF_ACHISH = card(N.SERVANTS_OF_ACHISH);
export const PHILISTINE_ARCHER = card(N.PHILISTINE_ARCHER);
export const LAHMI = card(N.LAHMI);
export const ISHBIBENOB = card(N.ISHBIBENOB);

// Added for the second lesson.
export const PHILISTINE_CHARIOTEERS = card(N.PHILISTINE_CHARIOTEERS);
export const SWORD = card(N.SWORD);
export const ANGEL_OF_THE_LORD = card(N.ANGEL_OF_THE_LORD);

// Added for the third lesson.
export const JASHOBEAMS_SPEAR = card(N.JASHOBEAMS_SPEAR);
export const PHILISTINE_CHARIOTS = card(N.PHILISTINE_CHARIOTS);
export const FIVE_SMOOTH_STONES = card(N.FIVE_SMOOTH_STONES);
export const DISPLEASED_PHILISTINES = card(N.DISPLEASED_PHILISTINES);
export const SHIELDS_OF_GOLD = card(N.SHIELDS_OF_GOLD);
export const PHILISTINE_RAIDERS = card(N.PHILISTINE_RAIDERS);
export const SIBBECHAI = card(N.SIBBECHAI);

// White Heroes of the Exodus: the opponent in the fourth and fifth lessons.
export const CALEB = card(N.CALEB);
export const JOSHUA = card(N.JOSHUA);
export const HANDS_HELD_UP = card(N.HANDS_HELD_UP);
export const AARON = card(N.AARON);
export const MIRIAM = card(N.MIRIAM);
export const SEVENTY_ELDERS = card(N.SEVENTY_ELDERS);
export const BEZALEL = card(N.BEZALEL);
export const MOSES = card(N.MOSES);
export const JETHRO = card(N.JETHRO);
export const AHOLIAB = card(N.AHOLIAB);
export const JOCHEBED = card(N.JOCHEBED);
export const ZIPPORAH = card(N.ZIPPORAH);

// --- Added for the sixth lesson: protect --------------------------------------

// The learner plays the mighty men and blocks with gray Herods and their men.
export const HEROD_ARCHELAUS = card(N.HEROD_ARCHELAUS);
export const HEROD_AGRIPPA = card(N.HEROD_AGRIPPA);
// Named by their part in the lesson: the 6/12 blocker and the 5/5 one.
export const GRAY_BLOCKER_BIG = card(N.GRAY_BLOCKER_BIG);
export const GRAY_BLOCKER_SMALL = card(N.GRAY_BLOCKER_SMALL);
export const LOYALTY_OF_JONATHAN = card(N.LOYALTY_OF_JONATHAN);
export const BRAVERY_OF_DAVID = card(N.BRAVERY_OF_DAVID);
// The opponent's: a black weapon.
export const ISHBIBENOBS_SWORD = card(N.ISHBIBENOBS_SWORD);
// Turn 5's negate war: their black negate-and-discard, and our purple negate.
export const THE_ARK_IS_TAKEN = card(N.THE_ARK_IS_TAKEN);
export const JONATHANS_ARROWS = card(N.JONATHANS_ARROWS);
export const SLING = card(N.SLING);

// --- Added for the seventh lesson: Fortresses, Artifacts and the Reserve ------

// The learner's Fortress and two Artifacts.
export const STOREHOUSE = card(N.STOREHOUSE);
export const ARK_OF_THE_COVENANT = card(N.ARK_OF_THE_COVENANT);
export const WOOL_FLEECE = card(N.WOOL_FLEECE);
// The learner's Reserve: the Staff bounces and goes back to the Reserve; Five
// Smooth Stones (above) discards for good. Both are Warrior class, not Weapon.
export const DAVIDS_STAFF = card(N.DAVIDS_STAFF);
// The opponent's Fortress and Artifact.
export const PHILISTINE_OUTPOST = card(N.PHILISTINE_OUTPOST);
export const ALTAR_OF_DAGON = card(N.ALTAR_OF_DAGON);
// Two new purple enhancements: draws 1 if the opponent has hand advantage
// (3/3); activates an Artifact (1/1). Neither has the Weapon class.
export const HAND_ADVANTAGE_ENHANCEMENT = card(N.HAND_ADVANTAGE_ENHANCEMENT);
export const ACTIVATE_ARTIFACT_ENHANCEMENT = card(N.ACTIVATE_ARTIFACT_ENHANCEMENT);

// --- Added for the eighth lesson: picking your fight --------------------------

// The learner's: a Hero of two brigades, a Judge who chooses his blocker, and
// two pale green enhancements that send Heroes out of a battle.
export const BOAZ = card(N.BOAZ);
export const EHUD = card(N.EHUD);
export const EGYPTIAN_SPEARS = card(N.EGYPTIAN_SPEARS);
export const NO_STRAW = card(N.NO_STRAW);
// The opponent's: the trap among the blockers to choose from.
export const EGYPTIAN_GUARDS = card(N.EGYPTIAN_GUARDS);

// --- Added for the ninth lesson: first strike and paralyze --------------------

// A gold weapon: "Hero has first strike."
export const SHAMGARS_OXGOAD = card(N.SHAMGARS_OXGOAD);

// --- Added for the tenth lesson: mass banding ---------------------------------

// A gold enhancement: "Hero may band to up to 3 Judges."
export const AS_ONE_MAN = card(N.AS_ONE_MAN);
// The opponent's: a Judge who bands to another. His card has a STAR line too, for lesson 11.
export const JAIR = card(N.JAIR);
// The learner's blocker: "Withdraw all but one hero in battle."
export const KING_ACHISH = card(N.KING_ACHISH);

/** Every teaching card in the generated file, whichever lessons use it, once each. One image per entry. */
export const ALL_LESSON_CARDS: LessonCard[] = [...BY_KEY.values()];

/** One teaching card as an entry of the deck JSON the game server deals from. */
export function toDeckCard(c: LessonCard, isReserve = false): LessonDeckCard {
  return {
    cardName: c.name,
    cardSet: c.cardSet,
    cardImgFile: c.cardImgFile,
    cardType: c.type,
    brigade: c.brigade,
    strength: c.strength,
    toughness: c.toughness,
    alignment: c.alignment,
    identifier: c.identifier,
    reference: c.reference,
    specialAbility: c.ability,
    isReserve,
  };
}

/**
 * A seat's deck as the JSON string `create_lesson_game` takes. The array
 * order is the dealt order: the first element is the top of the deck. The
 * Reserve cards follow the deck, marked `isReserve`.
 */
export function toDeckData(deck: LessonCard[], reserve: LessonCard[] = []): string {
  return JSON.stringify([...deck.map((c) => toDeckCard(c)), ...reserve.map((c) => toDeckCard(c, true))]);
}
