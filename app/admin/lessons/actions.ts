"use server";

import { revalidatePath } from "next/cache";
import { requireSuperuser } from "@/app/admin/permissions/lib/auth";
import { checkLine, fromEditableText, lessonLineCounts } from "@/app/learn/lessons/lineEdits";
import { LESSONS } from "@/app/learn/lessons/registry";

type Result = { ok: true } | { ok: false; error: string };

/**
 * Rewords a line of a lesson, live for learners at once. `text` is in the
 * editor's form (icons as `{hero}`). Saving the script's own words takes the
 * edit away.
 */
export async function saveLessonLine(lessonId: string, original: string, text: string): Promise<Result> {
  const ctx = await requireSuperuser();
  if (!ctx) return { ok: false, error: "Only the site owner can edit lesson lines." };
  const lesson = LESSONS.find((e) => e.lesson.id === lessonId)?.lesson;
  if (!lesson) return { ok: false, error: "There's no such lesson." };
  if (!lessonLineCounts(lesson).has(original)) {
    return { ok: false, error: "That line is no longer in the lesson. Reload the page." };
  }

  const stored = fromEditableText(text).trim();
  const check = checkLine(original, stored);
  if (check.error) return { ok: false, error: check.error };

  const { error } =
    stored === original
      ? await ctx.supabase.from("lesson_line_edits").delete().eq("lesson_id", lessonId).eq("original", original)
      : await ctx.supabase.from("lesson_line_edits").upsert(
          { lesson_id: lessonId, original, text: stored, updated_by: ctx.user.id, updated_at: new Date().toISOString() },
          { onConflict: "lesson_id,original" },
        );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin/lessons");
  return { ok: true };
}

/** Takes an edit away: the lesson says the script's words again. Works for an edit whose line has left the script too. */
export async function revertLessonLine(lessonId: string, original: string): Promise<Result> {
  const ctx = await requireSuperuser();
  if (!ctx) return { ok: false, error: "Only the site owner can edit lesson lines." };
  const { error } = await ctx.supabase.from("lesson_line_edits").delete().eq("lesson_id", lessonId).eq("original", original);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin/lessons");
  return { ok: true };
}
