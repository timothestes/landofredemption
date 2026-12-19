-- Three Roots 2 characters that reprint an I/J starter card in the same art,
-- so they are the same card (Deck Building Rules 2.0, "Same Card"). Their older
-- printings are stored with set suffixes, so "[RR2]" stripped to a name no
-- member has, and a deck could hold both. Art compared by eye.

INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT g.id, v.card_name, true
FROM (VALUES
  ('Emperor Tiberius', 'Emperor Tiberius [RR2]'),
  ('Foul Spirit', 'Foul Spirit [RR2]')
) AS v(canonical_name, card_name)
JOIN duplicate_card_groups g ON g.canonical_name = v.canonical_name AND g.source = 'manual';

-- Elders of the City: J and RR2 share one painting. The group "Elders of the
-- City" also holds the Patriarchs printing, which has different art, so RR2
-- joins J in a group of its own instead.
WITH g AS (
  INSERT INTO duplicate_card_groups (canonical_name, source, card_type, notes)
  VALUES ('Elders of the City [RR2]', 'manual', 'hero',
          'J and RR2 share one painting. Elders of the City (Pi) has different art and is a different card.')
  RETURNING id
)
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT g.id, v.card_name, true
FROM g, (VALUES ('Elders of the City (J)'), ('Elders of the City [RR2]')) AS v(card_name);
