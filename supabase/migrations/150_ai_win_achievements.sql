-- 150: Lets a player's browser claim the two achievements for beating the
-- computer, ai-win and ai-wins-10. The rest of the policy is as in migration
-- 147. Run it before the code goes out: a save that holds a key not named here
-- is refused whole.
--
-- SCHEMA ONLY: no data.

alter policy "player_achievements_claim" on public.player_achievements
  with check (
    (select auth.uid()) = user_id
    and achievement in ('magi-crown', 'magi-unharmed', 'magi-unseen', 'magi-camel', 'magi-levels', 'ai-win', 'ai-wins-10')
  );
