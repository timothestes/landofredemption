import type { CardInstance } from '@/lib/spacetimedb/module_bindings/types';
import { resolveTokenCard } from '@/lib/cards/cardAbilities';
import { findCard } from '@/lib/cards/lookup';
import type { TableCard } from '../lib/tableCard';
import { cardInstanceToGameCard } from './cardAdapter';
import { forgeCardIdFromImgFile, type ForgeResolverMap } from './forgeResolver';

/** A card row as the readers of printed text (preventNext, xValue) want it. */
export function tableCardOf(row: CardInstance, forgeResolver?: ForgeResolverMap | null): TableCard {
  // Forge cards have blank text on the row; the viewer's grant fills it in.
  const card = cardInstanceToGameCard(row, [], 'player1', forgeResolver);
  const forgeId = forgeCardIdFromImgFile(row.cardImgFile);
  return {
    id: String(row.id),
    name: row.cardName,
    img: row.cardImgFile,
    ownerId: String(row.ownerId),
    zone: row.zone,
    type: card.type,
    alignment: card.alignment,
    // "Imitate" has the ability of the Lost Soul it copies.
    specialAbility: (row.imitatingName && findCard(row.imitatingName)?.specialAbility) || card.specialAbility,
    brigade: card.brigade,
    strength: card.strength,
    toughness: card.toughness,
    identifier: card.identifier,
    reference: card.reference || (row.isToken && resolveTokenCard(row.cardName)?.reference) || '',
    cardClass: card.cardClass,
    notes: row.notes,
    chosenSide: card.outlineColor,
    equippedTo: card.equippedTo,
    at: row.posX && row.posY ? { x: Number(row.posX), y: Number(row.posY) } : undefined,
    isMeek: row.isMeek,
    faceDown: row.isFlipped,
    borrowed: !!row.originalOwnerId && row.originalOwnerId !== row.ownerId,
    hidden: !!forgeId && !forgeResolver?.get(forgeId),
  };
}
