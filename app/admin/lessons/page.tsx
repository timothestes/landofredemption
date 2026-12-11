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

  // Every lesson's edits: few rows, and the lesson buttons and the "said in
  // other lessons too" box need them all.
  const { data, error } = await ctx.supabase.from("lesson_line_edits").select("lesson_id, original, text, updated_at");
  const rows = data ?? [];
  const saved: SavedEdit[] = rows
    .filter((r) => r.lesson_id === entry.lesson.id)
    .map((r) => ({ original: r.original, text: r.text, updatedAt: r.updated_at }));

  const linesOf = new Map(LESSONS.map((e) => [e.lesson.id, lessonLineCounts(e.lesson)]));
  const numberOf = new Map(LESSON_LIST.map((l) => [l.id, l.number]));
  const editsIn = (id: string) => rows.filter((r) => r.lesson_id === id && linesOf.get(id)?.has(r.original));

  // For each line of this lesson, the other lessons that say the very same words, and what they say now.
  const elsewhere: Record<string, OtherLesson[]> = {};
  for (const original of Object.keys(flow.uses)) {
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
        loadError={error?.message ?? null}
      />
    </>
  );
}
