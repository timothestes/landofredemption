-- The catalog misspelled "Nehemiah, the Vigilant (Promo)" as "Viligant" (it
-- came from Lackey's card data). The catalog now has the right spelling; this
-- moves the rows that store the card's name or key.
--
-- Apply AFTER the deploy that renames the card: the code before it knows only
-- the old spelling. The code after it reads both (lib/cards/renamedCards.ts):
-- saved decks, deck pages, Play and Goldfish work either way, but collections
-- show the card as owned and its price matches only once this has run. So run
-- it soon after the deploy.
--
-- Safe whatever ran in between: the price sync (/api/cron/sync-prices, 06:00
-- and 18:00 UTC) writes this card's price and mapping under the new key, so an
-- old-key row is dropped when its new-key row already exists. A deck that
-- already holds the new spelling in the same slot gets the old row's quantity
-- added (the builder showed both as one card); a collection keeps the larger
-- count (until this runs the grid shows the card as not owned, so a user may
-- have re-entered it).
--
-- Prod at writing: 41 deck_cards, 6 collection_cards, 1 card_prices,
-- 1 card_price_mappings; no row held the new spelling, and none of these
-- tables has a trigger. Three published articles quote the old spelling in a
-- decklist; their text is the author's and is left alone.

-- Prices: the sync owns these rows, so a newer new-key row wins.
DELETE FROM card_prices o
WHERE o.card_key = 'Nehemiah, the Viligant (Promo)|Pmo-P2|Promo_Nehemiah-State'
  AND EXISTS (SELECT 1 FROM card_prices n WHERE n.card_key = 'Nehemiah, the Vigilant (Promo)|Pmo-P2|Promo_Nehemiah-State');
UPDATE card_prices
SET card_key = 'Nehemiah, the Vigilant (Promo)|Pmo-P2|Promo_Nehemiah-State'
WHERE card_key = 'Nehemiah, the Viligant (Promo)|Pmo-P2|Promo_Nehemiah-State';

DELETE FROM card_price_mappings o
WHERE o.card_key = 'Nehemiah, the Viligant (Promo)|Pmo-P2|Promo_Nehemiah-State'
  AND EXISTS (SELECT 1 FROM card_price_mappings n WHERE n.card_key = 'Nehemiah, the Vigilant (Promo)|Pmo-P2|Promo_Nehemiah-State');
UPDATE card_price_mappings
SET card_key = 'Nehemiah, the Vigilant (Promo)|Pmo-P2|Promo_Nehemiah-State',
    card_name = 'Nehemiah, the Vigilant (Promo)'
WHERE card_key = 'Nehemiah, the Viligant (Promo)|Pmo-P2|Promo_Nehemiah-State';

-- Decks: UNIQUE (deck_id, card_name, card_set, zone).
UPDATE deck_cards n
SET quantity = n.quantity + o.quantity
FROM deck_cards o
WHERE o.card_name = 'Nehemiah, the Viligant (Promo)'
  AND n.card_name = 'Nehemiah, the Vigilant (Promo)'
  AND n.deck_id = o.deck_id
  AND n.card_set = o.card_set
  AND n.zone IS NOT DISTINCT FROM o.zone;
DELETE FROM deck_cards o
WHERE o.card_name = 'Nehemiah, the Viligant (Promo)'
  AND EXISTS (
    SELECT 1 FROM deck_cards n
    WHERE n.card_name = 'Nehemiah, the Vigilant (Promo)'
      AND n.deck_id = o.deck_id
      AND n.card_set = o.card_set
      AND n.zone IS NOT DISTINCT FROM o.zone
  );
UPDATE deck_cards
SET card_name = 'Nehemiah, the Vigilant (Promo)'
WHERE card_name = 'Nehemiah, the Viligant (Promo)';

-- Collections: UNIQUE (user_id, card_name, card_set, card_img_file).
UPDATE collection_cards n
SET quantity = GREATEST(n.quantity, o.quantity)
FROM collection_cards o
WHERE o.card_name = 'Nehemiah, the Viligant (Promo)'
  AND n.card_name = 'Nehemiah, the Vigilant (Promo)'
  AND n.user_id = o.user_id
  AND n.card_set IS NOT DISTINCT FROM o.card_set
  AND n.card_img_file IS NOT DISTINCT FROM o.card_img_file;
DELETE FROM collection_cards o
WHERE o.card_name = 'Nehemiah, the Viligant (Promo)'
  AND EXISTS (
    SELECT 1 FROM collection_cards n
    WHERE n.card_name = 'Nehemiah, the Vigilant (Promo)'
      AND n.user_id = o.user_id
      AND n.card_set IS NOT DISTINCT FROM o.card_set
      AND n.card_img_file IS NOT DISTINCT FROM o.card_img_file
  );
UPDATE collection_cards
SET card_name = 'Nehemiah, the Vigilant (Promo)'
WHERE card_name = 'Nehemiah, the Viligant (Promo)';
