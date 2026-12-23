-- A deck can hold a foil and a regular copy of one card in the same zone. A foil row has
-- "#foil" on the end of card_img_file (lib/cards/foil.ts). Everything else stays one row
-- per card and zone, as before.
--
-- Apply BEFORE deploying the deck builder's foil cards: under the old key, saving a deck
-- with both copies in one zone fails. The code already live works under either key.

begin;

create unique index if not exists deck_cards_one_row_per_copy
  on public.deck_cards (deck_id, card_name, card_set, zone, (coalesce(card_img_file, '') like '%#foil'));

alter table public.deck_cards
  drop constraint if exists deck_cards_deck_id_card_name_card_set_zone_key;

commit;
