import { notFound } from "next/navigation";
import TopNav from "@/components/top-nav";
import { requireSuperuser } from "@/app/admin/permissions/lib/auth";
import { lessonLineCounts } from "@/app/learn/lessons/lineEdits";
import { LESSONS, LESSON_LIST } from "@/app/learn/lessons/registry";
import { lessonFlow } from "./lib/lessonFlow";
import LessonFlowEditor, { type OtherLesson, type SavedEdit } from "./LessonFlowEditor";

export const metadata = { title: "Lesson lines", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Every Learn to Play lesson in play order, with BaboonyTim's lines editable. Superuser only. */
export default async function LessonLinesPage(props: { searchParams: Promise<{ lesson?: string }> }) {
  const ctx = await requireSuperuser();
  if (!ctx) notFound(); // invisible to everyone else, like /admin/permissions

  const { lesson: wanted } = await props.searchParams;
  const entry = LESSONS.find((e) => e.lesson.id === wanted) ?? LESSONS[0];
  const flow = lessonFlow(entry.lesson);

  // This lesson's edits on their own (at most its few hundred lines); every
  // lesson's, for the lesson buttons' counts and the "said in other lessons
  // too" boxes, a page at a time (the API answers 1000 rows at most).
  const [own, all] = await Promise.all([
    ctx.supabase.from("lesson_line_edits").select("original, text, updated_at").eq("lesson_id", entry.lesson.id),
    allEdits(ctx.supabase),
  ]);
  const saved: SavedEdit[] = (own.data ?? []).map((r) => ({ original: r.original, text: r.text, updatedAt: r.updated_at }));
  const rows = all.rows ?? [];

  const linesOf = new Map(LESSONS.map((e) => [e.lesson.id, lessonLineCounts(e.lesson)]));
  const numberOf = new Map(LESSON_LIST.map((l) => [l.id, l.number]));
  const editsIn = (id: string) => rows.filter((r) => r.lesson_id === id && linesOf.get(id)?.has(r.original));

  // For each line of this lesson, the other lessons that say the very same
  // words, and what they say now. Without their edits there is no telling
  // what they say, so no box offers to change them.
  const elsewhere: Record<string, OtherLesson[]> = {};
  for (const original of all.rows ? Object.keys(flow.uses) : []) {
    const others = LESSONS.filter((e) => e.lesson.id !== entry.lesson.id && linesOf.get(e.lesson.id)?.has(original)).map((e) => ({
      id: e.lesson.id,
      number: numberOf.get(e.lesson.id) ?? 0,
      says: rows.find((r) => r.lesson_id === e.lesson.id && r.original === original)?.text ?? original,
    }));
    if (others.length > 0) elsewhere[original] = others;
  }

  return (
    <>
      <TopNav />
      <LessonFlowEditor
        lessons={LESSON_LIST.map((l) => ({ id: l.id, number: l.number, title: l.title, edited: editsIn(l.id).length }))}
        lessonId={entry.lesson.id}
        flow={flow}
        saved={saved}
        elsewhere={elsewhere}
        loadError={
          own.error
            ? `Couldn't read this lesson's saved edits (${own.error.message}). The lines below are the script's own.`
            : all.error
              ? `Couldn't read the other lessons' edits (${all.error}), so their counts are missing and nothing here changes them.`
              : null
        }
      />
    </>
  );
}

type EditRow = { lesson_id: string; original: string; text: string };

/** Every lesson's edits, a page of 1000 at a time; null rows when a page fails. */
async function allEdits(supabase: NonNullable<Awaited<ReturnType<typeof requireSuperuser>>>["supabase"]) {
  const rows: EditRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("lesson_line_edits")
      .select("lesson_id, original, text")
      .order("lesson_id")
      .order("original")
      .range(from, from + 999);
    if (error) return { rows: null, error: error.message };
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return { rows, error: null };
  }
}
