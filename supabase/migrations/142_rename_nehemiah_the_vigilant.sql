-- The catalog misspelled "Nehemiah, the Vigilant (Promo)" as "Viligant" (it
-- came from Lackey's card data). The catalog now has the right spelling; this
-- moves the rows that store the card's name or key.
--
-- Apply AFTER the deploy that renames the card: the code before it knows only
-- the old spelling. The code after it knows both (lib/cards/renamedCards.ts),
-- so the order of the two never breaks a saved deck.
--
-- Prod at writing: 41 deck_cards, 6 collection_cards, 1 card_prices,
-- 1 card_price_mappings; no row held the new spelling, and none of these
-- tables has a trigger. Three published articles quote the old spelling in a
-- decklist; their text is the author's and is left alone.

UPDATE deck_cards
SET card_name = 'Nehemiah, the Vigilant (Promo)'
WHERE card_name = 'Nehemiah, the Viligant (Promo)';

UPDATE collection_cards
SET card_name = 'Nehemiah, the Vigilant (Promo)'
WHERE card_name = 'Nehemiah, the Viligant (Promo)';

UPDATE card_prices
SET card_key = 'Nehemiah, the Vigilant (Promo)|Pmo-P2|Promo_Nehemiah-State'
WHERE card_key = 'Nehemiah, the Viligant (Promo)|Pmo-P2|Promo_Nehemiah-State';

UPDATE card_price_mappings
SET card_key = 'Nehemiah, the Vigilant (Promo)|Pmo-P2|Promo_Nehemiah-State',
    card_name = 'Nehemiah, the Vigilant (Promo)'
WHERE card_key = 'Nehemiah, the Viligant (Promo)|Pmo-P2|Promo_Nehemiah-State';
