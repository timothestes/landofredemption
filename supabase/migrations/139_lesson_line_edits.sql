-- 139: Rewordings of Learn to Play lesson lines, edited on /admin/lessons.
-- Design: docs/superpowers/specs/2026-12-10-learn-lesson-line-editor-design.md
--
-- A row rewords every line of one lesson whose words in the script are exactly
-- `original` (app/learn/lessons/lineEdits.ts). When the script's line changes
-- in code, the row matches nothing and the page lists it as no longer in the
-- lesson. SCHEMA ONLY: no data.

create table if not exists public.lesson_line_edits (
  lesson_id   text not null check (char_length(lesson_id) between 1 and 40),
  original    text not null,
  text        text not null check (char_length(btrim(text)) between 1 and 400),
  updated_by  uuid references auth.users(id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (lesson_id, original)
);

alter table public.lesson_line_edits enable row level security;

-- Anyone playing a lesson reads its edits, signed in or not.
drop policy if exists "lesson_line_edits_read" on public.lesson_line_edits;
create policy "lesson_line_edits_read" on public.lesson_line_edits
  for select to anon, authenticated
  using (true);

-- Only the superuser writes them (SECURITY DEFINER helper, never an inline
-- subquery against admin_users: see 093).
drop policy if exists "lesson_line_edits_superuser_write" on public.lesson_line_edits;
create policy "lesson_line_edits_superuser_write" on public.lesson_line_edits
  for all to authenticated
  using (public.is_superuser())
  with check (public.is_superuser());

revoke all on public.lesson_line_edits from anon, authenticated;
grant select on public.lesson_line_edits to anon, authenticated;
grant insert, update, delete on public.lesson_line_edits to authenticated;
