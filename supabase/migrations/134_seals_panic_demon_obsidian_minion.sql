-- Deck check fixes from RedemptionAggie's report (Dec 2026).
--
-- 1. The Seals. "The First Seal" (GE) and the RoJ dual "First Seal, Conquer"
--    (GE/Evil Character) are one card: the REG's Name rule drops the article,
--    and they share the GE icon. The catalog stores the RoJ duals under both
--    identities' names ("First Seal, Conquer"), so no name match can find
--    them; they need a group. Each group also takes the RoJ AB printing.
--    The Seventh Seal (3E, GE) and Seventh Seal (RoJ, Covenant) stay apart:
--    different icon and different art.
--
-- 2. Panic Demon and Obsidian Minion. Generic characters; every printing has
--    its own art, so each is a different card (Deck Building Rules 2.0, Same
--    Card). The manual groups that merged them go, and the base names join
--    dismissed_duplicate_suggestions so /admin/cards stops proposing them
--    (same pattern as 021 and 105).

-- 1. Seals -----------------------------------------------------------------

INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT g.id, v.card_name, true
FROM duplicate_card_groups g,
     (VALUES ('Second Seal, War (RoJ)'), ('Second Seal (War) (RoJ AB)')) AS v(card_name)
WHERE g.canonical_name = 'The Second Seal';

WITH seals(canonical_name, members) AS (
  VALUES
    ('The First Seal',  ARRAY['The First Seal',  'First Seal, Conquer (RoJ)',        'First Seal (Conquer) (RoJ AB)']),
    ('The Third Seal',  ARRAY['The Third Seal',  'Third Seal, Famine (RoJ)',         'Third Seal (Famine) (RoJ AB)']),
    ('The Fourth Seal', ARRAY['The Fourth Seal', 'Fourth Seal, Death (RoJ)',         'Fourth Seal (Death) (RoJ AB)']),
    ('The Fifth Seal',  ARRAY['The Fifth Seal',  'Fifth Seal, Justice Seekers (RoJ)', 'Fifth Seal (Justice Seekers) (RoJ AB)']),
    ('The Sixth Seal',  ARRAY['The Sixth Seal',  'Sixth Seal, Terror (RoJ)',         'Sixth Seal (Terror) (RoJ AB)'])
),
g AS (
  INSERT INTO duplicate_card_groups (canonical_name, source, card_type, notes)
  SELECT canonical_name, 'manual', 'ge',
         'GE and the RoJ GE/character dual share the name (REG: articles) and the GE icon.'
  FROM seals
  RETURNING id, canonical_name
)
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT g.id, m.card_name, true
FROM g
JOIN seals s ON s.canonical_name = g.canonical_name
CROSS JOIN LATERAL unnest(s.members) AS m(card_name);

-- 2. Panic Demon, Obsidian Minion -------------------------------------------

DELETE FROM duplicate_card_group_members
WHERE group_id IN (
  SELECT id FROM duplicate_card_groups
  WHERE canonical_name IN ('Panic Demon', 'Obsidian Minion') AND source = 'manual'
);
DELETE FROM duplicate_card_groups
WHERE canonical_name IN ('Panic Demon', 'Obsidian Minion') AND source = 'manual';

INSERT INTO dismissed_duplicate_suggestions (base_name, card_type) VALUES
  ('Panic Demon', 'evil character'),
  ('Obsidian Minion', 'evil character')
ON CONFLICT (base_name) DO NOTHING;
