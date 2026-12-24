import { getCardImageUrl } from '@/app/shared/utils/cardImageUrl';
import type { CardKey } from './game';

/** The real cards caught on the way: Angel of the Lord (E), Shield of Faith (Wa), The Magi (GoC) and Star of Bethlehem (GoC). `says` is the part of the card's own text that the game plays. */
export const CARDS: Record<CardKey, { name: string; says: string; src: string }> = {
  angel: { name: 'Angel of the Lord', says: 'Discard any Evil Character in play.', src: getCardImageUrl('Angel_of_the_Lord_(E)') },
  shield: { name: 'Shield of Faith', says: 'Hero is immune to Bows, Arrows, Spears, Javelins, and Darts.', src: getCardImageUrl('Shield_of_Faith_(Wa)') },
  magi: { name: 'The Magi', says: 'May band to a nativity Hero.', src: getCardImageUrl('149-The-Magi') },
  star: { name: 'Star of Bethlehem', says: 'Draw up to X. X = # of your nativity Heroes.', src: getCardImageUrl('004-Star-of-Bethlehem') },
};
