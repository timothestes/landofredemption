-- 147: Lets a player's browser claim one more achievement of the magi game,
-- magi-levels. The rest of the policy is as in migration 146. Run it before the
-- code goes out: a save that holds a key not named here is refused whole.
--
-- SCHEMA ONLY: no data.

alter policy "player_achievements_claim" on public.player_achievements
  with check (
    (select auth.uid()) = user_id
    and achievement in ('magi-crown', 'magi-unharmed', 'magi-unseen', 'magi-camel', 'magi-levels')
  );
