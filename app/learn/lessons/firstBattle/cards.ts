// The teaching cards for the first-battle lesson. They exist only for
// lessons: not in the card catalog, the deck builder or search. The cast is
// the site owner's: no red and no evil gold. The learner plays gold Judges and
// blocks with pale green Egyptians; the opponent plays purple mighty men and
// blocks with black Philistines, so that Samson can meet Goliath.
//
// The card data (names, brigades, numbers, references, image files) is read
// from `../beginnings.generated.json`, which is generated from the cards as
// they are edited in the Forge. Nothing about a card is typed in here: this
// file only picks cards out of that file by the names in `./cardNames`, so an
// edit there reaches the lesson by itself. A name that is not in the file
// fails loudly on import.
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

export const SAMSON = card(N.SAMSON);
export const STRENGTH = card(N.STRENGTH);
export const HONEY_FROM_A_LION = card(N.HONEY_FROM_A_LION);
export const EGYPTIAN_CHARIOTEERS = card(N.EGYPTIAN_CHARIOTEERS);
export const SON_OF_GOD = card(N.SON_OF_GOD);

// The game server recognises a Lost Soul by "lost soul" in its name, so every
// Lost Soul's name must contain it.
export const LOST_SOUL_PRISONER = card(N.LOST_SOUL_PRISONER);
export const LOST_SOUL_SHUT_DOOR = card(N.LOST_SOUL_SHUT_DOOR);
export const LOST_SOUL_CAPTIVE = card(N.LOST_SOUL_CAPTIVE);

// Fillers: plain cards behind the cast so the three-card draws never run the
// deck out. The script never plays them.
export const GIDEON = card(N.GIDEON);
export const JEPHTHAH = card(N.JEPHTHAH);
export const TALL_EGYPTIAN = card(N.TALL_EGYPTIAN);
export const PHARAOHS_HORSEMEN = card(N.PHARAOHS_HORSEMEN);
export const PHARAOHS_BUTLER = card(N.PHARAOHS_BUTLER);

// --- The opponent's deck: mighty men, with Philistines to block --------------

export const ASAHEL = card(N.ASAHEL);
export const ABISHAI = card(N.ABISHAI);
export const GOLIATH = card(N.GOLIATH);
export const COME_AND_FIGHT = card(N.COME_AND_FIGHT);

export const LOST_SOUL_WIDOW = card(N.LOST_SOUL_WIDOW);
export const LOST_SOUL_LOST_BOY = card(N.LOST_SOUL_LOST_BOY);
// The opponent's third Lost Soul is LOST_SOUL_PRISONER again. Names only need
// to be unique within one seat's deck.

// Fillers.
export const JOAB = card(N.JOAB);
export const HUSHAI = card(N.HUSHAI);
export const BENAIAH = card(N.BENAIAH);
export const ELEAZAR = card(N.ELEAZAR);
export const DAVID = card(N.DAVID);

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
