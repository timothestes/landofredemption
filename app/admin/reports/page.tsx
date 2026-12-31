import { notFound } from "next/navigation";
import TopNav from "@/components/top-nav";
import { requireSuperuser } from "@/app/admin/permissions/lib/auth";
import type { ReportedGame } from "@/lib/bugReports/report";
import { screenshotBucket, screenshotPaths, TABLES } from "@/lib/bugReports/store";
import { createAdminClient } from "@/utils/supabase/admin";
import ReportList, { type ListedReport } from "./ReportList";

export const metadata = { title: "Bug Reports", robots: { index: false } };
export const dynamic = "force-dynamic";

/** The newest of each kind that one page shows. */
const MOST = 100;

/** Every bug report, from the form and from games against the computer. Superuser only. */
export default async function ReportsPage(props: { searchParams: Promise<{ view?: string }> }) {
  if (!(await requireSuperuser())) notFound(); // invisible to everyone else, like /admin/permissions
  const done = (await props.searchParams).view === "done";
  const db = createAdminClient();

  const read = (table: string, columns: string, isDone: boolean) => {
    const rows = db.from(table).select(columns, { count: "exact" });
    return (isDone ? rows.not("done_at", "is", null) : rows.is("done_at", null)).order("created_at", { ascending: false });
  };
  const [bugs, games, otherBugs, otherGames] = await Promise.all([
    read(TABLES.bug, "*", done).limit(MOST).returns<BugRow[]>(),
    read(TABLES.ai, "id, user_id, note, screen, deck, level, log, created_at", done).limit(MOST).returns<GameRow[]>(),
    read(TABLES.bug, "id", !done).limit(1),
    read(TABLES.ai, "id", !done).limit(1),
  ]);
  const error = bugs.error ?? games.error;
  const bugRows = bugs.data ?? [];
  const gameRows = games.data ?? [];

  // Who sent them. An address is looked up here, not kept with the report.
  const userIds = [...new Set([...bugRows, ...gameRows].flatMap((r) => r.user_id ?? []))];
  const paths = bugRows.flatMap((r) => screenshotPaths(r.id, r.screenshots));
  const [profiles, users, signed] = await Promise.all([
    userIds.length > 0 ? db.from("profiles").select("id, username").in("id", userIds) : { data: [] },
    Promise.all(userIds.map(async (id) => [id, (await db.auth.admin.getUserById(id)).data.user?.email ?? null] as const)),
    paths.length > 0 ? screenshotBucket(db).createSignedUrls(paths, 3600) : { data: [] },
  ]);
  const names = new Map((profiles.data ?? []).map((p) => [p.id as string, p.username as string | null]));
  const emails = new Map(users);
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
  const who = (id: string | null) => (id ? [names.get(id) || "Signed in, no username", emails.get(id)] : ["Signed out"]);

  const reports: ListedReport[] = [
    ...bugRows.map((r) => ({
      kind: "bug" as const, id: r.id, note: r.note, createdAt: r.created_at,
      facts: [
        r.place, r.page !== r.place && r.page, r.game && `Online game ${r.game.id}, turn ${r.game.turn}`, ...who(r.user_id),
        r.email && `${r.email} (not checked)`, [r.browser, r.screen.replace("x", " × ")].filter(Boolean).join(", "), r.error && `Error: ${r.error}`,
      ].filter((f): f is string => !!f),
      email: r.user_id ? emails.get(r.user_id) ?? null : r.email,
      screenshots: screenshotPaths(r.id, r.screenshots).flatMap((p) => urls.get(p) ?? []),
      log: null,
    })),
    ...gameRows.map((r) => ({
      kind: "ai" as const, id: r.id, note: r.note, createdAt: r.created_at,
      facts: [`Game against the computer, deck ${r.deck}, ${r.level}`, ...who(r.user_id), r.screen.replace("x", " × ")].filter((f): f is string => !!f),
      email: r.user_id ? emails.get(r.user_id) ?? null : null,
      screenshots: [],
      log: r.log?.slice(-12) ?? null,
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const here = (bugs.count ?? 0) + (games.count ?? 0);
  const there = (otherBugs.count ?? 0) + (otherGames.count ?? 0);
  return (
    <>
      <TopNav />
      <ReportList key={String(done)} reports={reports} done={done} counts={done ? { open: there, done: here } : { open: here, done: there }} error={error?.message ?? null} />
    </>
  );
}

interface BugRow {
  id: string; user_id: string | null; note: string; place: string; page: string; email: string | null; browser: string;
  screen: string; error: string | null; game: ReportedGame | null; screenshots: number; created_at: string;
}
interface GameRow {
  id: string; user_id: string | null; note: string; screen: string; deck: string; level: string; log: string[] | null; created_at: string;
}
