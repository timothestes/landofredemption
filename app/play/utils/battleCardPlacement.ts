import { isCharacterCard } from '@/lib/cards/cardAbilities';
import type { ZoneRect } from '../layout/multiplayerLayout';
import { battleSideOf } from '../lib/battleMath';
import { adjustAnchorForRotationChange, toScreenPos, type Owner } from './coordinateTransforms';

interface BattleRow {
  posX: string;
  posY: string;
  cardType: string;
}

/**
 * Which way a card in the battle band faces: 'my' upright, 'opponent' turned
 * around. A character faces the way of the side it fights for, so a Hero
 * banded in from the other player's cards faces the same way as the Heroes
 * beside it. Everything else faces its owner. `cardRelW` is the unscaled card
 * width as a fraction of the band's, the one `battleSideOf` is always given.
 */
export function battleFacing(row: BattleRow, owner: Owner, cardRelW: number): Owner {
  if (!row.posX || !isCharacterCard({ cardType: row.cardType })) return owner;
  const across = battleSideOf({
    ownerSeat: '0', dbX: parseFloat(row.posX), cardRelW,
    strength: '', toughness: '', brigade: '', cardType: row.cardType, specialAbility: '', isFlipped: false, cardName: '',
  }) !== '0';
  if (!across) return owner;
  return owner === 'my' ? 'opponent' : 'my';
}

/**
 * Where a card in the battle band is drawn: its Konva anchor and rotation. The
 * anchor is the card's top-left when it is upright and its bottom-right when
 * it is turned around, and the card covers the same spot either way. The card
 * is kept inside the band at the bottom (upright) or the top (turned around).
 */
export function placeBattleCard(
  row: BattleRow,
  owner: Owner,
  band: ZoneRect,
  card: { cardWidth: number; cardHeight: number },
  cardRelW: number,
): { x: number; y: number; rotation: 0 | 180 } {
  const { cardWidth, cardHeight } = card;
  const facing = battleFacing(row, owner, cardRelW);
  const stored = row.posX
    ? toScreenPos(parseFloat(row.posX), parseFloat(row.posY), band, owner)
    : owner === 'my'
    ? { x: band.x + 20, y: band.y + 24 }
    : toScreenPos(0, 0, band, 'opponent');
  const { x, y } = adjustAnchorForRotationChange(
    stored.x, stored.y, cardWidth, cardHeight, owner === 'opponent', facing === 'opponent',
  );
  return facing === 'my'
    ? { x, y: Math.min(y, band.y + band.height - cardHeight), rotation: 0 }
    : { x, y: Math.max(y, band.y + cardHeight), rotation: 180 };
}
