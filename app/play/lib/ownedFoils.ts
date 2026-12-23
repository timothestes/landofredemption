import type { SupabaseClient } from '@supabase/supabase-js';
import { FOIL_MARK, stripFoil } from '@/lib/cards/foil';
import { sanitizeImgFile } from '@/app/shared/utils/cardImageUrl';
import type { GameCardData } from '../actions';

/** How many foil copies the player owns, by the regular printing's key. */
export type OwnedFoils = Map<string, number>;

/** One key per printing. Deck rows may keep an old ".jpg" that the catalog has dropped. */
function printingKey(name: string, set: string, imgFile: string): string {
  return `${name}|${set}|${sanitizeImgFile(imgFile)}`;
}

/** The player's foils, from their collection. A failed read means no foils, never a failed game. */
export async function loadOwnedFoils(supabase: SupabaseClient, userId: string): Promise<OwnedFoils> {
  const { data, error } = await supabase
    .from('collection_cards')
    .select('card_name, card_set, card_img_file, quantity')
    .eq('user_id', userId)
    .like('card_img_file', `%${FOIL_MARK}`);
  if (error) console.error('[play] loadOwnedFoils failed', error);
  return new Map(
    (data ?? []).map((r) => [printingKey(r.card_name, r.card_set, stripFoil(r.card_img_file)), r.quantity]),
  );
}

/**
 * Turns as many copies of each card into foils as the player owns, main deck before Reserve.
 * The mark rides on cardImgFile, so both players and spectators see it and the game server
 * needs no foil field.
 */
export function applyOwnedFoils(deckData: GameCardData[], foils: OwnedFoils): GameCardData[] {
  if (foils.size === 0) return deckData;
  const left = new Map(foils);
  const out = [...deckData];
  for (const reserve of [false, true]) {
    out.forEach((card, i) => {
      if (card.isReserve !== reserve) return;
      const key = printingKey(card.cardName, card.cardSet, card.cardImgFile);
      const n = left.get(key) ?? 0;
      if (n === 0) return;
      left.set(key, n - 1);
      out[i] = { ...card, cardImgFile: `${stripFoil(card.cardImgFile)}${FOIL_MARK}` };
    });
  }
  return out;
}
