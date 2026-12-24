import { getCardImageUrl } from '@/app/shared/utils/cardImageUrl';
import type { CardKey } from './game';

/** The real cards caught on the way: Five Smooth Stones (Roots), Angel of the Lord (E), Shield of Faith (Wa) and The Magi (GoC). */
export const CARDS: Record<CardKey, { name: string; src: string }> = {
  stones: { name: 'Five Smooth Stones', src: getCardImageUrl('102-Five-Smooth-Stones') },
  angel: { name: 'Angel of the Lord', src: getCardImageUrl('Angel_of_the_Lord_(E)') },
  shield: { name: 'Shield of Faith', src: getCardImageUrl('Shield_of_Faith_(Wa)') },
  magi: { name: 'The Magi', src: getCardImageUrl('149-The-Magi') },
};
