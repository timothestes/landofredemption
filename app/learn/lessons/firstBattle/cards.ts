// The teaching cards for the first-battle lesson. They exist only for
// lessons: not in the card catalog, the deck builder or search. The cast is
// the site owner's: no red and no evil gold. The learner plays gold Judges and
// blocks with pale green Egyptians; the opponent plays purple mighty men and
// blocks with black Philistines, so that Samson can meet Goliath.
//
// The card data (names, brigades, numbers, references, abilities, image files)
// is read from `../beginnings.generated.json`, which is generated from the
// cards as they are edited in the Forge. Nothing about a card is typed in
// here: this file only picks cards out of that file by the names in
// `./cardNames`, so an edit there reaches the lesson by itself. A name that is
// not in the file fails loudly on import.
//
// A name may match a printed card's name. Two things key on a card's name on
// the play table, and the tests cover both: no teaching card name has
// right-click abilities registered, and `cardSet` is 'Lesson'.

import generated from '../beginnings.generated.json';
import type { LessonCard, LessonCardType, LessonDeckCard } from '../types';
import { CARD_NAMES as N } from './cardNames';

const BY_NAME = new Map<string, LessonCard>(
  generated.map((row) => [
    row.name,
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

function card(name: string): LessonCard {
  const found = BY_NAME.get(name);
  if (!found) throw new Error(`Lesson card "${name}" is not in beginnings.generated.json`);
  return found;
}

// --- The learner's deck: Judges, with Egyptians to block ---------------------

// The cards the script plays.
export const SAMSON = card(N.SAMSON);
export const STRENGTH = card(N.STRENGTH);
export const HONEY_FROM_A_LION = card(N.HONEY_FROM_A_LION);
export const EHUDS_DAGGER = card(N.EHUDS_DAGGER);
export const EGYPTIAN_CHARIOTEERS = card(N.EGYPTIAN_CHARIOTEERS);
export const PHARAOHS_HORSEMEN = card(N.PHARAOHS_HORSEMEN);
export const TALL_EGYPTIAN = card(N.TALL_EGYPTIAN);
export const PHARAOHS_BUTLER = card(N.PHARAOHS_BUTLER);
export const PALE_GREEN_ENHANCEMENT = card(N.PALE_GREEN_ENHANCEMENT);
export const SON_OF_GOD = card(N.SON_OF_GOD);

// The rest of a real hand: cards the learner holds and the script never plays.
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

// The game server recognises a Lost Soul by "lost soul" in its name, so every
// Lost Soul's name must contain it. Names only need to be unique within one
// seat's deck, so both decks use some of the same souls.
export const LOST_SOUL_PRISONER = card(N.LOST_SOUL_PRISONER);
export const LOST_SOUL_SHUT_DOOR = card(N.LOST_SOUL_SHUT_DOOR);
export const LOST_SOUL_CAPTIVE = card(N.LOST_SOUL_CAPTIVE);
export const LOST_SOUL_WIDOW = card(N.LOST_SOUL_WIDOW);
export const LOST_SOUL_LOST_BOY = card(N.LOST_SOUL_LOST_BOY);
export const LOST_SOUL_SHEPHERDS = card(N.LOST_SOUL_SHEPHERDS);

// --- The opponent's deck: mighty men, with Philistines to block --------------

// The cards the script plays.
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

// The rest of its hand. The learner never sees these.
export const BENAIAH = card(N.BENAIAH);
export const ELEAZAR = card(N.ELEAZAR);
export const DAVID = card(N.DAVID);
export const JONATHAN = card(N.JONATHAN);
export const ELHANAN = card(N.ELHANAN);
export const SERVANTS_OF_ACHISH = card(N.SERVANTS_OF_ACHISH);
export const PHILISTINE_ARCHER = card(N.PHILISTINE_ARCHER);
export const LAHMI = card(N.LAHMI);
export const ISHBIBENOB = card(N.ISHBIBENOB);

/** Every teaching card in the generated file, once each. One image per entry. */
export const FIRST_BATTLE_CARDS: LessonCard[] = [...BY_NAME.values()];

/** One teaching card as an entry of the deck JSON the game server deals from. */
export function toDeckCard(c: LessonCard): LessonDeckCard {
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
    isReserve: false,
  };
}

/**
 * A seat's deck as the JSON string `create_lesson_game` takes. The array
 * order is the dealt order: the first element is the top of the deck.
 */
export function toDeckData(deck: LessonCard[]): string {
  return JSON.stringify(deck.map(toDeckCard));
}
