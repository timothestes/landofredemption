-- End of Times duplicate characters (RedemptionAggie's list, Dec 2026), plus
-- three same-name reprints of unique characters the lookup couldn't reach
-- (found by scripts/same-card-audit.ts): Emperor Domitian [EoT], The False
-- Prophet [EoT] and The Depraved [Gray - EoT] / [Pale Green - EoT]. Their
-- older printings are all stored with set suffixes, so "[EoT]" stripped to a
-- name no member has. A title starting with "The" makes a character unique
-- (REG, Unique), so every Depraved is one card, as the T2C group already says.
-- (Golden Censer and Image of the Beast [EoT] are the same case; as
-- non-characters they're now matched by name, see cardGroups.ts.)
--
-- Groups with source = 'ordir' are rebuilt by scripts/sync-duplicate-cards.ts,
-- which re-adds its EXTRA_MEMBERS list; every ORDIR-group addition here is in
-- that list too, so a re-sync keeps it.
--
-- Cards that stand for several others go in one group per counterpart, so the
-- counterparts stay apart from each other: The Four Living Creatures is the
-- same card as each Creature, but The First Creature is not The Second; each
-- RoJ Seal dual is the same card as its GE Seal (migration 134) and as its
-- rider, but The First Seal is not Conquer, the White Rider.

-- Same-name or duplicate additions to manual groups ------------------------

INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT g.id, v.card_name, true
FROM (VALUES
  ('Antipas', 'Antipas, the Witness'),
  ('Silas', 'Silas, Faithful Brother'),
  ('Emperor Domitian', 'Emperor Domitian [EoT]'),
  ('The False Prophet', 'The False Prophet [EoT]'),
  ('The Depraved', 'The Depraved [Gray - EoT]'),
  ('The Depraved', 'The Depraved [Pale Green - EoT]')
) AS v(canonical_name, card_name)
JOIN duplicate_card_groups g ON g.canonical_name = v.canonical_name AND g.source = 'manual';

-- Additions to ORDIR groups (mirrored in EXTRA_MEMBERS) ----------------------
-- ORDIR: "Death & Hades (Wa) or Death (RJ)". "Death (RJ)" is the Fourth Seal's
-- character side; the sync now maps it there instead of to Death & Hades.

INSERT INTO duplicate_card_group_members (group_id, card_name, ordir_sets, matched)
SELECT g.id, v.card_name, v.ordir_sets, true
FROM (VALUES
  ('John', 'John, the Exiled', ''),
  ('Peter', 'Peter, Son of Jonah', ''),
  ('Saul', 'Paul, Church Planter', ''),
  ('Whore of Babylon', 'The Harlot', ''),
  ('Death & Hades', 'Fourth Seal, Death (RoJ)', 'RJ'),
  ('Death & Hades', 'Fourth Seal (Death) (RoJ AB)', ''),
  ('Death & Hades', 'Death, the Ashen Rider', '')
) AS v(canonical_name, card_name, ordir_sets)
JOIN duplicate_card_groups g ON g.canonical_name = v.canonical_name AND g.source = 'ordir';

-- One group per counterpart --------------------------------------------------

WITH spokes(canonical_name, card_type, members) AS (
  VALUES
    ('Conquer, the White Rider', 'evil character',
     ARRAY['First Seal, Conquer (RoJ)', 'First Seal (Conquer) (RoJ AB)', 'Conquer, the White Rider']),
    ('War, the Red Rider', 'evil character',
     ARRAY['Second Seal, War (RoJ)', 'Second Seal (War) (RoJ AB)', 'War, the Red Rider']),
    ('Famine, the Black Rider', 'evil character',
     ARRAY['Third Seal, Famine (RoJ)', 'Third Seal (Famine) (RoJ AB)', 'Famine, the Black Rider']),
    ('The First Creature', 'hero',
     ARRAY['The Four Living Creatures (RoJ)', 'The Four Living Creatures (RoJ AB)', 'The First Creature']),
    ('The Second Creature', 'hero',
     ARRAY['The Four Living Creatures (RoJ)', 'The Four Living Creatures (RoJ AB)', 'The Second Creature']),
    ('The Third Creature', 'hero',
     ARRAY['The Four Living Creatures (RoJ)', 'The Four Living Creatures (RoJ AB)', 'The Third Creature']),
    ('The Fire Speaker', 'hero',
     ARRAY['The Two Witnesses (RoJ)', 'The Two Witnesses (RoJ AB)', 'The Fire Speaker']),
    ('The Sky Shutter', 'hero',
     ARRAY['The Two Witnesses (RoJ)', 'The Two Witnesses (RoJ AB)', 'The Sky Shutter'])
),
g AS (
  INSERT INTO duplicate_card_groups (canonical_name, source, card_type, notes)
  SELECT canonical_name, 'manual', card_type,
         'EoT duplicate (RedemptionAggie, Dec 2026). The first members also belong to other groups; one group per counterpart keeps the counterparts apart.'
  FROM spokes
  RETURNING id, canonical_name
)
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT g.id, m.card_name, true
FROM g
JOIN spokes s ON s.canonical_name = g.canonical_name
CROSS JOIN LATERAL unnest(s.members) AS m(card_name);
