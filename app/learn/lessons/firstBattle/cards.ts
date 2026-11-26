// The teaching cards for the first-battle lesson. They exist only here: not in
// the card catalog, the deck builder or search. The cast is the site owner's:
// a gold "Judges" offence with a black Philistine defence for the learner, and
// a purple "Mighty Men" offence with a pale green Egyptian defence for the
// opponent.
//
// A name here may match a printed card's name, but the brigade and numbers
// are the lesson's own. Two things key on a card's name on the play table,
// and the tests cover both: no teaching card name has right-click abilities
// registered, and `cardSet` is 'Lesson'.

import type { LessonCard, LessonCardType, LessonDeckCard } from '../types';

interface CardSpec {
  type: LessonCardType;
  brigade?: string;
  /** "strength/toughness", for example "4/4". Omit for cards with no numbers. */
  numbers?: string;
  alignment: LessonCard['alignment'];
  reference: string;
  ability?: string;
}

function card(key: string, name: string, spec: CardSpec): LessonCard {
  const [strength = '', toughness = ''] = spec.numbers ? spec.numbers.split('/') : [];
  return {
    key,
    name,
    type: spec.type,
    brigade: spec.brigade ?? '',
    strength,
    toughness,
    alignment: spec.alignment,
    reference: spec.reference,
    ability: spec.ability ?? '',
    cardSet: 'Lesson',
    cardImgFile: `/learn/cards/${key}.jpg`,
  };
}

const hero = (brigade: string, numbers: string, reference: string): CardSpec =>
  ({ type: 'Hero', brigade, numbers, alignment: 'Good', reference });
const evilCharacter = (brigade: string, numbers: string, reference: string): CardSpec =>
  ({ type: 'Evil Character', brigade, numbers, alignment: 'Evil', reference });
const goodEnhancement = (brigade: string, numbers: string, reference: string): CardSpec =>
  ({ type: 'GE', brigade, numbers, alignment: 'Good', reference });
const evilEnhancement = (brigade: string, numbers: string, reference: string): CardSpec =>
  ({ type: 'EE', brigade, numbers, alignment: 'Evil', reference });
// The game server recognises a Lost Soul by "lost soul" in its name, so every
// Lost Soul's name must contain it.
const lostSoul = (reference: string): CardSpec => ({ type: 'Lost Soul', alignment: 'Neutral', reference });

// --- The learner's deck: "Judges" -------------------------------------------

export const OTHNIEL = card('othniel', 'Othniel', hero('Gold', '4/4', 'Judges 3:9'));
export const STRENGTH = card('strength', 'Strength', goodEnhancement('Gold', '3/3', 'Isaiah 40:31'));
export const PHILISTINE_SHIELD_BEARER = card(
  'philistine-shield-bearer', 'Philistine Shield Bearer', evilCharacter('Black', '6/6', 'I Samuel 17:41'),
);
export const SON_OF_GOD = card('son-of-god', 'Son of God', {
  type: 'Dominant', alignment: 'Good', reference: 'Revelation 1:12-13', ability: 'Rescue any Lost Soul in play.',
});

export const LOST_SOUL_PRISONER = card('lost-soul-prisoner', 'Lost Soul "Prisoner" [Isaiah 42:7]', lostSoul('Isaiah 42:7'));
export const LOST_SOUL_SHUT_DOOR = card('lost-soul-shut-door', 'Lost Soul "Shut Door" [Luke 13:25]', lostSoul('Luke 13:25'));
export const LOST_SOUL_CAPTIVE = card('lost-soul-captive', 'Lost Soul "Captive" [II Timothy 2:26]', lostSoul('II Timothy 2:26'));

// Fillers: plain cards behind the cast so the three-card draws never run the
// deck out. The script never plays them.
export const SAMUEL = card('samuel', 'Samuel', hero('Gold', '4/4', 'I Samuel 7:15-16'));
export const GIDEON = card('gideon', 'Gideon', hero('Gold', '6/6', 'Judges 7:5'));
export const SAMSON = card('samson', 'Samson', hero('Gold', '6/6', 'Judges 14:5-6'));
export const DEDICATION_OF_SAMUEL = card(
  'dedication-of-samuel', 'Dedication of Samuel', goodEnhancement('Gold', '2/2', 'I Samuel 3:19-20'),
);
export const GOLIATH = card('goliath', 'Goliath', evilCharacter('Black', '10/10', 'I Samuel 17:44'));
export const GOLIATHS_SPEAR = card('goliaths-spear', "Goliath's Spear", evilEnhancement('Black', '2/1', 'I Samuel 17:7'));

// --- The opponent's deck: "Mighty Men" --------------------------------------

export const ASAHEL = card('asahel', 'Asahel', hero('Purple', '4/4', 'II Samuel 2:18'));
export const ABISHAI = card('abishai', 'Abishai', hero('Purple', '8/8', 'I Chronicles 11:20'));
export const PHARAOH = card('pharaoh', 'Pharaoh', evilCharacter('Pale Green', '6/6', 'Exodus 5:23'));

export const LOST_SOUL_WIDOW = card('lost-soul-widow', 'Lost Soul "Widow" [I Kings 17:12]', lostSoul('I Kings 17:12'));
export const LOST_SOUL_LOST_BOY = card('lost-soul-lost-boy', 'Lost Soul "Lost Boy" [Ezekiel 34:12]', lostSoul('Ezekiel 34:12'));
// The opponent's third Lost Soul is LOST_SOUL_PRISONER again. Names only need
// to be unique within one seat's deck.

// Fillers.
export const JOAB = card('joab', 'Joab', hero('Purple', '6/6', 'I Chronicles 11:6'));
export const JONATHAN = card('jonathan', 'Jonathan', hero('Purple', '6/6', 'II Samuel 21:20-21'));
export const BRAVERY_OF_DAVID = card(
  'bravery-of-david', 'Bravery of David', goodEnhancement('Purple', '2/2', 'I Samuel 17:45-46'),
);
export const LOYALTY_OF_JONATHAN = card(
  'loyalty-of-jonathan', 'Loyalty of Jonathan', goodEnhancement('Purple', '2/2', 'I Samuel 19:4'),
);
export const TASKMASTER = card('taskmaster', 'Taskmaster', evilCharacter('Pale Green', '6/6', 'Exodus 1:11'));
export const LANCE = card('lance', 'Lance', evilEnhancement('Pale Green', '2/2', 'Jeremiah 50:42'));

/** Every teaching card, once each. One image per entry. */
export const FIRST_BATTLE_CARDS: LessonCard[] = [
  OTHNIEL, STRENGTH, PHILISTINE_SHIELD_BEARER, SON_OF_GOD,
  LOST_SOUL_PRISONER, LOST_SOUL_SHUT_DOOR, LOST_SOUL_CAPTIVE,
  SAMUEL, GIDEON, SAMSON, DEDICATION_OF_SAMUEL, GOLIATH, GOLIATHS_SPEAR,
  ASAHEL, ABISHAI, PHARAOH,
  LOST_SOUL_WIDOW, LOST_SOUL_LOST_BOY,
  JOAB, JONATHAN, BRAVERY_OF_DAVID, LOYALTY_OF_JONATHAN, TASKMASTER, LANCE,
];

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
    identifier: '',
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
