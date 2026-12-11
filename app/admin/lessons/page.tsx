import { notFound } from "next/navigation";
import TopNav from "@/components/top-nav";
import { requireSuperuser } from "@/app/admin/permissions/lib/auth";
import { LESSONS, LESSON_LIST } from "@/app/learn/lessons/registry";
import { lessonFlow } from "./lib/lessonFlow";
import LessonFlowEditor, { type SavedEdit } from "./LessonFlowEditor";

export const metadata = { title: "Lesson lines", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Every Learn to Play lesson in play order, with BaboonyTim's lines editable. Superuser only. */
export default async function LessonLinesPage(props: { searchParams: Promise<{ lesson?: string }> }) {
  const ctx = await requireSuperuser();
  if (!ctx) notFound(); // invisible to everyone else, like /admin/permissions

  const { lesson: wanted } = await props.searchParams;
  const entry = LESSONS.find((e) => e.lesson.id === wanted) ?? LESSONS[0];
  const flow = lessonFlow(entry.lesson);

  const { data, error } = await ctx.supabase
    .from("lesson_line_edits")
    .select("original, text, updated_at")
    .eq("lesson_id", entry.lesson.id);
  const saved: SavedEdit[] = (data ?? []).map((r) => ({ original: r.original, text: r.text, updatedAt: r.updated_at }));

  return (
    <>
      <TopNav />
      <LessonFlowEditor
        lessons={LESSON_LIST.map((l) => ({ id: l.id, number: l.number, title: l.title }))}
        lessonId={entry.lesson.id}
        flow={flow}
        saved={saved}
        loadError={error?.message ?? null}
      />
    </>
  );
}
