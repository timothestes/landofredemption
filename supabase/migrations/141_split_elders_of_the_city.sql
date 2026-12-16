-- Elders of the City: the Patriarchs printing and J have different art, so they
-- are different cards (Deck Building Rules 2.0, "Same Card"; see migration 133).
-- J shares its painting with RR2 and is already grouped with it (migration 140).
-- The old group keeps Pi alone, so Pi's exact name is still found first.

DELETE FROM duplicate_card_group_members
WHERE card_name = 'Elders of the City (J)'
  AND group_id = (SELECT id FROM duplicate_card_groups WHERE canonical_name = 'Elders of the City' AND source = 'manual');

UPDATE duplicate_card_groups
SET notes = 'Patriarchs only. J and RR2 share other art and are a different card: see "Elders of the City [RR2]".',
    updated_at = now()
WHERE canonical_name = 'Elders of the City' AND source = 'manual';
