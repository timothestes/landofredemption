"use server";

import { revalidatePath } from "next/cache";
import { requireSuperuser } from "@/app/admin/permissions/lib/auth";
import { checkLine, lessonLineCounts, storedLine } from "@/app/learn/lessons/lineEdits";
import { LESSONS } from "@/app/learn/lessons/registry";

type Result = { ok: true } | { ok: false; error: string };

/**
 * Rewords a line in each of `lessonIds` (the lesson being edited, and others
 * that say the very same words when the editor asks to change them too). Live
 * for learners the next time they open a lesson. `text` is in the editor's
 * form (icons as `{hero}`). Saving the script's own words takes the edit away.
 */
export async function saveLessonLine(lessonIds: string[], original: string, text: string): Promise<Result> {
  const ctx = await requireSuperuser();
  if (!ctx) return { ok: false, error: "Only the site owner can edit lesson lines." };
  if (lessonIds.length === 0) return { ok: false, error: "No lesson to save it in." };
  for (const id of lessonIds) {
    const lesson = LESSONS.find((e) => e.lesson.id === id)?.lesson;
    if (!lesson) return { ok: false, error: "There's no such lesson." };
    if (!lessonLineCounts(lesson).has(original)) {
      return { ok: false, error: "That line is no longer in the lesson. Reload the page." };
    }
  }

  const stored = storedLine(text);
  const check = checkLine(original, stored);
  if (check.error) return { ok: false, error: check.error };

  const now = new Date().toISOString();
  const { error } =
    stored === original
      ? await ctx.supabase.from("lesson_line_edits").delete().eq("original", original).in("lesson_id", lessonIds)
      : await ctx.supabase.from("lesson_line_edits").upsert(
          lessonIds.map((id) => ({ lesson_id: id, original, text: stored, updated_by: ctx.user.id, updated_at: now })),
          { onConflict: "lesson_id,original" },
        );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin/lessons");
  return { ok: true };
}

/**
 * Takes an edit away in each of `lessonIds`: they say the script's words
 * again. Works for an edit whose line has left the script too.
 */
export async function revertLessonLine(lessonIds: string[], original: string): Promise<Result> {
  const ctx = await requireSuperuser();
  if (!ctx) return { ok: false, error: "Only the site owner can edit lesson lines." };
  const { error } = await ctx.supabase.from("lesson_line_edits").delete().eq("original", original).in("lesson_id", lessonIds);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin/lessons");
  return { ok: true };
}
