import { getCardImageUrl } from '@/app/shared/utils/cardImageUrl';
import { FOIL_MARK } from '@/lib/cards/foil';
import type { CardKey } from './game';

/** The real cards caught on the way: Five Smooth Stones (Roots), Angel of the Lord (E), Shield of Faith (Wa) and The Magi (GoC). */
export const CARDS: Record<CardKey, { name: string; src: string }> = {
  stones: { name: 'Five Smooth Stones', src: getCardImageUrl('102-Five-Smooth-Stones') },
  angel: { name: 'Angel of the Lord', src: getCardImageUrl('Angel_of_the_Lord_(E)') },
  shield: { name: 'Shield of Faith', src: getCardImageUrl('Shield_of_Faith_(Wa)') },
  magi: { name: 'The Magi', src: getCardImageUrl('149-The-Magi') },
};

/** The card that lies face down at the end of each level. The last is the 2026 nativity Son of God promo. */
export const PRIZES: { name: string; src: string }[] = [
  { name: 'Star of Bethlehem', src: getCardImageUrl('004-Star-of-Bethlehem') },
  { name: 'Shepherds of Bethlehem', src: getCardImageUrl('140-Shepherds-of-Bethlehem') },
  { name: 'Joseph, the Betrothed', src: getCardImageUrl('138-Joseph') },
  { name: 'Mary, Holy Virgin', src: getCardImageUrl('150-Mary-R') },
  { name: 'Gifts of the Magi', src: getCardImageUrl('012-Gifts-of-the-Magi') },
  { name: 'Son of God', src: getCardImageUrl(`Son-of-God-Nativity-1st-Place${FOIL_MARK}`) },
];
