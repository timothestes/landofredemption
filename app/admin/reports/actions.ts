"use server";

import { revalidatePath } from "next/cache";
import { requireSuperuser } from "@/app/admin/permissions/lib/auth";
import { deleteReports, TABLES, type ReportKind } from "@/lib/bugReports/store";
import { createAdminClient } from "@/utils/supabase/admin";

export interface Picked { kind: ReportKind; id: string }

/** Runs `work` once for each kind of report. Says what went wrong, or null. */
async function forEachKind(picked: Picked[], work: (kind: ReportKind, ids: string[]) => Promise<void>): Promise<string | null> {
  if (!(await requireSuperuser())) return "Not allowed.";
  try {
    for (const kind of Object.keys(TABLES) as ReportKind[]) {
      const ids = picked.filter((p) => p.kind === kind).map((p) => p.id);
      if (ids.length > 0) await work(kind, ids);
    }
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
  revalidatePath("/admin/reports");
  return null;
}

export async function markReports(picked: Picked[], done: boolean) {
  return forEachKind(picked, async (kind, ids) => {
    const { error } = await createAdminClient().from(TABLES[kind]).update({ done_at: done ? new Date().toISOString() : null }).in("id", ids);
    if (error) throw new Error(error.message);
  });
}

export async function removeReports(picked: Picked[]) {
  return forEachKind(picked, (kind, ids) => deleteReports(createAdminClient(), kind, ids));
}
