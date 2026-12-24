import { getCardImageUrl } from '@/app/shared/utils/cardImageUrl';
import type { CardKey } from './game';

/** The real cards caught on the way: Five Smooth Stones (Roots), Angel of the Lord (E), Shield of Faith (Wa) and The Magi (GoC). `says` is the part of the card's own text that the game plays. */
export const CARDS: Record<CardKey, { name: string; says: string; src: string }> = {
  stones: { name: 'Five Smooth Stones', says: 'Negate an evil Enhancement or discard an Evil Character.', src: getCardImageUrl('102-Five-Smooth-Stones') },
  angel: { name: 'Angel of the Lord', says: 'Discard any Evil Character in play.', src: getCardImageUrl('Angel_of_the_Lord_(E)') },
  shield: { name: 'Shield of Faith', says: 'Hero is immune to Bows, Arrows, Spears, Javelins, and Darts.', src: getCardImageUrl('Shield_of_Faith_(Wa)') },
  magi: { name: 'The Magi', says: 'May band to a nativity Hero.', src: getCardImageUrl('149-The-Magi') },
};
