-- Spoilers made from a Forge card remember which card, so the admin picker can grey out
-- cards already spoiled and a card can't be spoiled twice. Hand-uploaded spoilers leave it
-- null. Deleting the Forge card keeps the spoiler.

alter table public.spoilers
  add column if not exists forge_card_id uuid references public.forge_cards(id) on delete set null;

create unique index if not exists spoilers_forge_card_id_key
  on public.spoilers (forge_card_id)
  where forge_card_id is not null;
