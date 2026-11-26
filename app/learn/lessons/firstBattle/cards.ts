// The teaching cards for the first-battle lesson. They exist only for
// lessons: not in the card catalog, the deck builder or search. The cast is
// the site owner's: a gold "Judges" offence with a black Philistine defence
// for the learner, and a purple "Mighty Men" offence with a pale green
// Egyptian defence for the opponent.
//
// The card data (names, brigades, numbers, references, image files) is read
// from `../beginnings.generated.json`, which is generated from the cards as
// they are edited in the Forge. Nothing about a card is typed in here: this
// file only picks cards out of that file by name, so an edit there reaches the
// lesson by itself. A name that is not in the file fails loudly on import.
//
// A name may match a printed card's name. Two things key on a card's name on
// the play table, and the tests cover both: no teaching card name has
// right-click abilities registered, and `cardSet` is 'Lesson'.

import generated from '../beginnings.generated.json';
import type { LessonCard, LessonCardType, LessonDeckCard } from '../types';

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

// --- The learner's deck: "Judges" -------------------------------------------

export const OTHNIEL = card('Othniel');
export const STRENGTH = card('Strength');
export const PHILISTINE_SHIELD_BEARER = card('Philistine Shield Bearer');
export const SON_OF_GOD = card('Son of God');

// The game server recognises a Lost Soul by "lost soul" in its name, so every
// Lost Soul's name must contain it.
export const LOST_SOUL_PRISONER = card('Lost Soul "Prisoner" [Isaiah 42:7]');
export const LOST_SOUL_SHUT_DOOR = card('Lost Soul "Shut Door" [Luke 13:25]');
export const LOST_SOUL_CAPTIVE = card('Lost Soul "Captive" [II Timothy 2:26]');

// Fillers: plain cards behind the cast so the three-card draws never run the
// deck out. The script never plays them.
export const SAMUEL = card('Samuel');
export const GIDEON = card('Gideon');
export const SAMSON = card('Samson');
export const DEDICATION_OF_SAMUEL = card('Dedication of Samuel');
export const GOLIATH = card('Goliath');
export const GOLIATHS_SPEAR = card("Goliath's Spear");

// --- The opponent's deck: "Mighty Men" --------------------------------------

export const ASAHEL = card('Asahel');
export const ABISHAI = card('Abishai');
export const PHARAOH = card('Pharaoh');

export const LOST_SOUL_WIDOW = card('Lost Soul "Widow" [I Kings 17:12]');
export const LOST_SOUL_LOST_BOY = card('Lost Soul "Lost Boy" [Ezekiel 34:12]');
// The opponent's third Lost Soul is LOST_SOUL_PRISONER again. Names only need
// to be unique within one seat's deck.

// Fillers.
export const JOAB = card('Joab');
export const JONATHAN = card('Jonathan');
export const BRAVERY_OF_DAVID = card('Bravery of David');
export const LOYALTY_OF_JONATHAN = card('Loyalty of Jonathan');
export const TASKMASTER = card('Taskmaster');
export const LANCE = card('Lance');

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
