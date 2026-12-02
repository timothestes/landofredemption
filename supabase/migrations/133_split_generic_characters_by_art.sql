-- Generic characters with the same name but different art are different cards.
--
-- Deck Building Rules 2.0, "Same Card": cards are the same card for deck
-- building if they "have the same name and same card art", and "generic
-- characters with special abilities that have the same name but different
-- card art are different cards."
--
-- Reported: a deck with Servant Angel [EoT] and Servant Angel (RoJ AB) was
-- flagged "max 1 per 50 cards". The EoT printing has new art (Cahaba
-- Productions); the original, RoJ and RoJ AB share Bleu Turrell's.
--
-- How it happened: card lookups first try a card's exact name, then strip the
-- set suffix and try again. "Servant Angel [EoT]" is not a member of any group,
-- so it stripped to "Servant Angel", the original printing's name, and joined
-- that printing's group. The same thing, and some manual groups built by name
-- without checking art, put these printings together too. Every pair below was
-- compared by eye against the card images; the artist credits agree.
--
-- A printing that must stay apart from a group its stripped name would reach
-- gets a group of its own, so the exact-name lookup finds it first. Canonical
-- names are kept off other cards' bare names, because lib/duplicateCards.ts
-- also matches a card to a group by the group's canonical name.
--
-- Covers the deck check, the deck builder's same-card siblings, budget pricing
-- and the YTG cart, which all read these tables.

-- Servant Angel: [EoT] is its own card. Group "Servant Angel" (original, RoJ,
-- RoJ AB) is right and stays as it is.
WITH g AS (
  INSERT INTO duplicate_card_groups (canonical_name, source, card_type, notes)
  VALUES ('Servant Angel [EoT]', 'manual', 'hero',
          'New art (Cahaba Productions); a different card from Servant Angel (original/RoJ/RoJ AB, Bleu Turrell). Own group so the set-suffix fallback cannot join it to that one.')
  RETURNING id
)
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT id, 'Servant Angel [EoT]', true FROM g;

-- Syrian Archer: Ki (artist unknown) is its own card; LoC and RR2 share
-- Charles-Philippe Larivière's art. The group keeps LoC, gains RR2, loses Ki.
DELETE FROM duplicate_card_group_members
WHERE card_name = 'Syrian Archer'
  AND group_id = (SELECT id FROM duplicate_card_groups WHERE canonical_name = 'Syrian Archer');
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT id, 'Syrian Archer [RR2]', true FROM duplicate_card_groups WHERE canonical_name = 'Syrian Archer';
UPDATE duplicate_card_groups
SET canonical_name = 'Syrian Archer (LoC)',
    notes = 'LoC and RR2 share Larivière art. Syrian Archer (Ki) has different art and is a different card.',
    updated_at = now()
WHERE canonical_name = 'Syrian Archer';

-- Seeker of the Lost: the promo and RR2 share the Salvation Army art; PC
-- (Alford Soord) is its own card. The group keeps the promo, gains RR2, and PC
-- moves to a group of its own (its stripped name is the promo's name).
DELETE FROM duplicate_card_group_members
WHERE card_name = 'Seeker of the Lost (PC)'
  AND group_id = (SELECT id FROM duplicate_card_groups WHERE canonical_name = 'Seeker of the Lost');
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT id, 'Seeker of the Lost [RR2]', true FROM duplicate_card_groups WHERE canonical_name = 'Seeker of the Lost';
UPDATE duplicate_card_groups
SET notes = 'Promo and RR2 share the Salvation Army art. Seeker of the Lost (PC) has different art and is a different card.',
    updated_at = now()
WHERE canonical_name = 'Seeker of the Lost';
WITH g AS (
  INSERT INTO duplicate_card_groups (canonical_name, source, card_type, notes)
  VALUES ('Seeker of the Lost (PC)', 'manual', 'hero',
          'Alford Soord art; a different card from Seeker of the Lost (promo/RR2). Own group so the set-suffix fallback cannot join it to that one.')
  RETURNING id
)
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT id, 'Seeker of the Lost (PC)', true FROM g;

-- Women of Israel: two cards. 10A and RR2 share one painting (artist
-- unknown); L 1st print and L share Tissot's. The group keeps 10A, gains RR2,
-- and the two L printings move to a group of their own.
DELETE FROM duplicate_card_group_members
WHERE card_name IN ('Women of Israel (1st Print - L)', 'Women of Israel [L]')
  AND group_id = (SELECT id FROM duplicate_card_groups WHERE canonical_name = 'Women of Israel');
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT id, 'Women of Israel [RR2]', true FROM duplicate_card_groups WHERE canonical_name = 'Women of Israel';
UPDATE duplicate_card_groups
SET notes = '10A and RR2 share one painting. The L printings (Tissot) are a different card.',
    updated_at = now()
WHERE canonical_name = 'Women of Israel';
WITH g AS (
  INSERT INTO duplicate_card_groups (canonical_name, source, card_type, notes)
  VALUES ('Women of Israel [L]', 'manual', 'hero',
          'L 1st print and L share Tissot art; a different card from Women of Israel (10A/RR2).')
  RETURNING id
)
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT g.id, v.card_name, true
FROM g, (VALUES ('Women of Israel (1st Print - L)'), ('Women of Israel [L]')) AS v(card_name);

-- Persian Presidents: RoA (artist unknown) is its own card; T2C and T2C AB
-- share Ludwig Deutsch's art. The group keeps T2C, gains T2C AB, loses RoA.
DELETE FROM duplicate_card_group_members
WHERE card_name = 'Persian Presidents'
  AND group_id = (SELECT id FROM duplicate_card_groups WHERE canonical_name = 'Persian Presidents');
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT id, 'Persian Presidents [T2C AB]', true FROM duplicate_card_groups WHERE canonical_name = 'Persian Presidents';
UPDATE duplicate_card_groups
SET canonical_name = 'Persian Presidents [T2C]',
    notes = 'T2C and T2C AB share Ludwig Deutsch art. Persian Presidents (RoA) has different art and is a different card.',
    updated_at = now()
WHERE canonical_name = 'Persian Presidents';

-- Bear (CoW): the generic animal of I Samuel 17:34 (Audubon art). Its stripped
-- name joined the ORDIR "Bear" / "The Bear" group, which is the Daniel 7:5
-- beast. A manual group of its own keeps both CoW printings together and out
-- of that one; the ORDIR sync only rebuilds source = 'ordir' groups.
WITH g AS (
  INSERT INTO duplicate_card_groups (canonical_name, source, card_type, notes)
  VALUES ('Bear (CoW)', 'manual', 'evil character',
          'CoW and CoW AB share Audubon art (I Samuel 17:34). A different card from Bear / The Bear (Daniel 7:5).')
  RETURNING id
)
INSERT INTO duplicate_card_group_members (group_id, card_name, matched)
SELECT g.id, v.card_name, true
FROM g, (VALUES ('Bear (CoW)'), ('Bear (CoW AB)')) AS v(card_name);
