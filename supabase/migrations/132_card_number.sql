-- 132_card_number.sql
-- Cards carry their printed card number ("1", "148", "L1" for a Legacy reprint),
-- so a set's print order comes from data instead of hand-written sort rules
-- (lib/cards/defaultSort.ts).
--
-- 1. A Forge card's number lives in its snapshot (DesignCard.number), so it
--    joins the field-anchored suggestion allowlist, which mirrors the
--    DesignCard keys. Otherwise 067's list, verbatim.
-- 2. The release manifest gains a number column, and forge_promote_set fills
--    it from the frozen APPROVED version, the way 129 fills artist.
-- 3. End of Times, released before cards had numbers, is backfilled by hand
--    from the print files ("001-Alpha-and-Omega-UR.png" … "148-…", "L1-…" …
--    "L4-…"), keyed by release + name. The mapping agreed with the set's
--    hand-written comparator on all 148 numbered cards; the five names the
--    files can't tell apart (Vultures A/B/C, The Depraved Roman/Magician) and
--    L1-L4 were read off the printed card images.
--
-- forge_promote_set is otherwise byte-for-byte 129's body. Same signature, so
-- create or replace keeps it a single overload; EXECUTE grants are restated.
--
-- Needs 129 (the artist column) applied first; the guard below refuses to run
-- without it, since this body inserts into that column.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public'
       and table_name = 'forge_public_release_cards'
       and column_name = 'artist'
  ) then
    raise exception 'apply 129_forge_release_artist.sql before 132_card_number.sql';
  end if;
end $$;

-- 1. Suggestion allowlist ----------------------------------------------------

create or replace function public._forge_is_card_field(p_field text)
returns boolean language sql immutable security definer set search_path = '' as $$
  select p_field = any (array[
    'name','cardType','alignment','brigades','strength','toughness',
    'class','icons','identifiers',
    'specialAbility','reference','legality','rarity','scripture','artistCredit','cardFrame',
    'number'
  ]);
$$;

-- 2. Release manifest + promote ----------------------------------------------

alter table public.forge_public_release_cards
  add column if not exists number text not null default '';

create or replace function public.forge_promote_set(
  p_set_id uuid, p_set_code text, p_official_set text, p_rows jsonb,
  p_close_set boolean default true
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_release_id uuid;
  v_row jsonb;
  v_card public.forge_cards%rowtype;
  v_card_id uuid; v_version_id uuid; v_name text; v_img text;
  v_artist text;
  v_number text;
  v_count int;
  v_remaining int;
begin
  if not public.is_forge_superadmin() then
    raise exception 'only a forge superadmin may promote a set';
  end if;
  if btrim(coalesce(p_set_code, '')) = '' then raise exception 'set code required'; end if;
  if length(p_set_code) > 16 then raise exception 'set code too long'; end if;
  if p_set_code ~ '\(AB\)' then
    raise exception 'set code must not match the alternate-art (AB) pattern';
  end if;
  if btrim(coalesce(p_official_set, '')) = '' then raise exception 'official set name required'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'rows must be an array';
  end if;
  v_count := jsonb_array_length(p_rows);
  if v_count < 1 or v_count > 500 then raise exception 'row count out of range'; end if;

  perform 1 from public.forge_sets where id = p_set_id for update;
  if not found then raise exception 'set not found'; end if;

  -- A set code belongs to exactly one forge set across all releases (waves reuse it).
  if exists (
    select 1 from public.forge_public_releases r
    where r.set_code = p_set_code and r.set_id <> p_set_id
  ) then
    raise exception 'set code % is already used by another released set', p_set_code;
  end if;
  -- 092: waves of one set code must never fork the catalog display name.
  if exists (
    select 1 from public.forge_public_releases r
    where r.set_code = btrim(p_set_code)
      and r.official_set <> btrim(p_official_set)
  ) then
    raise exception 'set code % was already released as a different official set name', p_set_code;
  end if;
  -- One release in flight per set; waves start only after the previous release
  -- fully lands (or is aborted, which deletes its manifest).
  if exists (
    select 1 from public.forge_public_releases r
    where r.set_id = p_set_id and r.status <> 'decks_migrated'
  ) then
    raise exception 'a release is already in progress for this set';
  end if;

  insert into public.forge_public_releases (set_id, set_code, official_set, card_count, created_by)
  values (p_set_id, btrim(p_set_code), btrim(p_official_set), v_count, auth.uid())
  returning id into v_release_id;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_card_id    := (v_row->>'card_id')::uuid;
    v_version_id := (v_row->>'version_id')::uuid;
    v_name       := btrim(coalesce(v_row->>'name', ''));
    v_img        := btrim(coalesce(v_row->>'img_file', ''));
    if v_name = '' then raise exception 'a row is missing its card name'; end if;
    if v_img  = '' then raise exception 'row % is missing its image file', v_name; end if;

    select * into v_card from public.forge_cards where id = v_card_id for update;
    if not found then raise exception 'card % not found', v_name; end if;
    if v_card.set_id is distinct from p_set_id then
      raise exception 'card % is not in this set', v_name;
    end if;
    if v_card.status <> 'approved' then
      raise exception 'card % is not approved', v_name;
    end if;
    if v_card.approved_version_id is distinct from v_version_id then
      raise exception 'card % approved version changed — re-run preflight', v_name;
    end if;
    if exists (select 1 from public.forge_public_release_cards c where c.card_id = v_card_id) then
      raise exception 'card % is already part of a release', v_name;
    end if;
    -- Global (set_code, name) uniqueness across all prior releases (waves included).
    if exists (
      select 1 from public.forge_public_release_cards c
      where c.set_code = btrim(p_set_code) and c.name = v_name
    ) then
      raise exception 'a card named % was already released under set code %', v_name, p_set_code;
    end if;

    -- 129: the credit printed on the card, from the frozen approved version.
    -- 132: and its printed card number, the same way.
    select btrim(coalesce(v.data->>'artistCredit', '')), btrim(coalesce(v.data->>'number', ''))
      into v_artist, v_number
      from public.card_versions v where v.id = v_version_id;

    insert into public.forge_public_release_cards (
      release_id, card_id, version_id, name, set_code, img_file, official_set,
      type, brigade, strength, toughness, class, identifier, special_ability,
      rarity, reference, alignment, legality, artist, number
    ) values (
      v_release_id, v_card_id, v_version_id, v_name, btrim(p_set_code), v_img, btrim(p_official_set),
      coalesce(v_row->>'type',''), coalesce(v_row->>'brigade',''),
      coalesce(v_row->>'strength',''), coalesce(v_row->>'toughness',''),
      coalesce(v_row->>'class',''), coalesce(v_row->>'identifier',''),
      coalesce(v_row->>'special_ability',''), coalesce(v_row->>'rarity',''),
      coalesce(v_row->>'reference',''), coalesce(v_row->>'alignment',''),
      coalesce(v_row->>'legality',''), coalesce(v_artist, ''), coalesce(v_number, '')
    );

    update public.forge_cards set status = 'promoted', updated_at = now()
     where id = v_card_id;
  end loop;

  -- 092: closing is explicit. A close must cover every remaining releasable
  -- card (selected cards were flipped 'promoted' above, so they no longer
  -- count as remaining). A partial release leaves forge_sets.status alone —
  -- the set keeps taking new cards and future waves.
  if p_close_set then
    select count(*) into v_remaining
      from public.forge_cards c
     where c.set_id = p_set_id and c.status not in ('archived', 'promoted');
    if v_remaining > 0 then
      raise exception 'cannot close the set: % card(s) remain unreleased', v_remaining;
    end if;
    update public.forge_sets set status = 'released', updated_at = now() where id = p_set_id;
  end if;

  insert into public.forge_audit (actor, action, target)
  values (auth.uid(), 'set_promoted', p_set_id::text);

  return v_release_id;
end; $$;

revoke execute on function public.forge_promote_set(uuid, text, text, jsonb, boolean) from public, anon;
grant execute on function public.forge_promote_set(uuid, text, text, jsonb, boolean) to authenticated;

-- 3. End of Times backfill ----------------------------------------------------
-- Release f6931620… is the set (151 cards); a9f60f7f… is the second wave that
-- added card 148, the alternate-art Alpha and Omega.

update public.forge_public_release_cards rc
   set number = m.number
  from (values
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Alpha and Omega', '1'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Word of the Lord', '2'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Armageddon', '3'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Deceiving the Nations', '4'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Beast''s Mark', '5'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Letters to Thessalonica', '6'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Seven Lamps of Fire [EoT]', '7'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Stumbling Block', '8'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Book of Life [EoT]', '9'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Golden Altar [EoT]', '10'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Unrighteous Reward', '11'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Tree of Life', '12'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Covenant of Prayer [EoT]', '13'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Saved by Faith', '14'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'No More Pain', '15'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Last Curse', '16'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Killed by Animals', '17'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Evil Authority', '18'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'From the Abyss', '19'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Sinful Semiosis', '20'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Prohibit Progress', '21'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Church of Thessalonica', '22'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Field of Corpses', '23'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Hades', '24'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Heavenly Temple [EoT]', '25'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Tartaros [EoT]', '26'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Lost Soul "Grieve" [I Thessalonians 4:13]', '27'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Lost Soul "Mockers" [II Peter 3:3]', '28'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Lost Soul "Meek" [Revelation 3:17]', '29'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Lost Soul "Tormented" [Revelation 9:5]', '30'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Lost Soul "Again" [Revelation 10:11]', '31'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Sheep & Goats', '32'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'War in Heaven [EoT]', '33'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Days of Noah', '34'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Paul, Church Planter', '35'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Marveling Members', '36'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Taught Thessalonians', '37'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Silas, Faithful Brother', '38'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Devoted Brothers', '39'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Blameless Believers', '40'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Virtuous Votary', '41'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Steady Sisters', '42'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Worthy Walkers', '43'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Relieved Sufferers', '44'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Faithful Followers', '45'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Retribution for Rebellion', '46'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Awakening Sleepers', '47'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Holy Hearts', '48'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Stand Firm [EoT]', '49'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Risen by Christ', '50'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Overflowing Love', '51'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Work With Your Hands [EoT]', '52'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Man on a Journey', '53'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Patient Peers', '54'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Prudent Five', '55'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Sower [EoT]', '56'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Burning the Weeds', '57'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Summer is Near', '58'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Peter, Son of Jonah', '59'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'John, the Exiled', '60'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Beware of Abominations', '61'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Gospel Preached', '62'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Gate Guardians', '63'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Warner of Wrath', '64'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Preaching Presence', '65'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Michael''s Warriors', '66'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Seven Trumpet Sounders [EoT]', '67'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Third Creature', '68'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Second Creature', '69'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The First Creature', '70'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Servant Angel [EoT]', '71'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Myriads of Worshipers', '72'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Seventh Trumpet [EoT]', '73'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Fifth Trumpet [EoT]', '74'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Fourth Trumpet [EoT]', '75'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Third Trumpet [EoT]', '76'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Second Trumpet [EoT]', '77'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The First Trumpet [EoT]', '78'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Sky Shutter', '79'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Fire Speaker', '80'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Avenged Servants', '81'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Antipas, the Witness', '82'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Resting Laborers', '83'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Blessed Martyrs', '84'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Justice Seekers', '85'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Faithful Witness [EoT]', '86'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Martyred Prophets', '87'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Martyred for His Glory', '88'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Awaiting Retribution', '89'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Seal of the Martyrs', '90'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Blood of the Lamb [EoT]', '91'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Maintained Testimony', '92'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'True Judgment', '93'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Resurrection of Martyrs [EoT]', '94'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The False Prophet [EoT]', '95'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Out of the Mouths', '96'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Crushing Carnivores', '97'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Returning Dog', '98'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Flesh Feeders', '99'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Hateful Birds', '100'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Reaping Ravagers', '101'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Vultures [3 Birds]', '102'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Wild Dogs [EoT]', '103'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Vultures [4 Birds]', '104'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Unreasoning Animals', '105'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Vultures [1 Bird]', '106'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Destruction of Creatures', '107'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Vultures Will Gather', '108'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Returning to Vomit', '109'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Given Authority', '110'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Great Feast', '111'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Filled with Flesh', '112'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Emperor Titus', '113'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Emperor Domitian [EoT]', '114'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Depraved [Gray - EoT]', '115'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Exiled', '116'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Accuser', '117'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Loosed Leaders', '118'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Fallen Keyholder', '119'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Scarlet Beast', '120'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Depraved Spirit', '121'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Warring Beast', '122'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Locust from the Pit [EoT]', '123'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Fixated Fiends', '124'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Spirit of False Wisdom', '125'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Dwelling Spirit', '126'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Sting from a Scorpion', '127'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Fire from the Sky', '128'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Warring with Saints', '129'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Dragon''s Power', '130'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Conquer, the White Rider', '131'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'War, the Red Rider', '132'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Famine, the Black Rider', '133'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Death, the Ashen Rider', '134'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Unmerciful Mage', '135'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Voodooist of Death', '136'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Harlot', '137'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Meddling Mage', '138'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Lawless One', '139'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'The Depraved [Pale Green - EoT]', '140'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'False Signs', '141'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Deceiving Witchcraft', '142'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Depraved Minds', '143'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Four Horsemen [EoT]', '144'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Butchered for Believing', '145'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Sword, Famine & Plague', '146'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Refuse to Repent', '147'),
  ('a9f60f7f-2e31-4f7e-a128-504824fdd868', 'Alpha and Omega [148]', '148'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Golden Censer [EoT]', 'L1'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Image of the Beast [EoT]', 'L2'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Lost Soul "Forsaken" [Hebrews 10:25 - EoT]', 'L3'),
  ('f6931620-29c2-44f9-9ff0-53e07307fd8c', 'Lost Soul "Humble" [James 4:6 (Proverbs 3:34) - EoT]', 'L4')
  ) as m(release_id, name, number)
 where rc.release_id = m.release_id::uuid
   and rc.name = m.name;

-- Every End of Times card must have come out of that with a number: a renamed
-- card would otherwise be skipped without a word.
do $$
declare
  v_missing text;
begin
  select string_agg(name, ', ' order by name) into v_missing
    from public.forge_public_release_cards
   where set_code = 'EoT' and number = '';
  if v_missing is not null then
    raise exception 'End of Times cards left without a number: %', v_missing;
  end if;
end $$;
