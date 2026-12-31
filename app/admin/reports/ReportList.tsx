"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { cn } from "@/lib/utils";
import { markReports, removeReports, type Picked } from "./actions";

export interface ListedReport extends Picked {
  note: string;
  createdAt: string;
  facts: string[];
  email: string | null;
  screenshots: string[];
  /** The end of a computer game's log. */
  log: string[] | null;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function replyHref({ email, note }: ListedReport) {
  const quote = note.slice(0, 1000).split("\n").map((line) => `> ${line}`).join("\n");
  return `mailto:${encodeURIComponent(email ?? "")}?subject=${encodeURIComponent("Your bug report on Land of Redemption")}&body=${encodeURIComponent(`\n\n${quote}`)}`;
}

export default function ReportList({ reports, done, counts, error }: {
  reports: ListedReport[];
  done: boolean;
  counts: { open: number; done: number };
  error: string | null;
}) {
  /** Ids, or null while not selecting. */
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [deleting, setDeleting] = useState<ListedReport[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const run = (work: Promise<string | null>) => start(async () => {
    setProblem(await work.catch(() => "That did not work. Try again."));
    setSelected(null);
  });
  const ids = (list: ListedReport[]): Picked[] => list.map(({ kind, id }) => ({ kind, id }));
  const mark = (list: ListedReport[]) => run(markReports(ids(list), !done));
  const picked = reports.filter((r) => selected?.has(r.id));
  const markLabel = done ? "Reopen" : "Done";
  const chip = (active: boolean) => cn("inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm tabular-nums", active && "bg-foreground text-background");

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-10">
      <h1 className="font-cinzel text-3xl font-bold tracking-tight sm:text-4xl">Bug Reports</h1>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Link href="/admin/reports" className={chip(!done)}>Open {counts.open}</Link>
        <Link href="/admin/reports?view=done" className={chip(done)}>Done {counts.done}</Link>
        {reports.length > 1 && (
          <button type="button" className={cn(chip(false), "ml-auto")} onClick={() => setSelected(selected ? null : new Set())}>
            {selected ? "Cancel" : "Select"}
          </button>
        )}
      </div>

      {selected && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="outline" className="min-h-11" onClick={() => setSelected(new Set(reports.map((r) => r.id)))}>Select all</Button>
          <Button variant="outline" className="min-h-11" disabled={busy || picked.length === 0} onClick={() => mark(picked)}>{markLabel}</Button>
          <Button variant="outline" className="min-h-11" disabled={busy || picked.length === 0} onClick={() => setDeleting(picked)}>Delete</Button>
          <span className="text-sm tabular-nums text-muted-foreground">{picked.length} selected</span>
        </div>
      )}
      {(problem ?? error) && <p role="alert" className="mt-4 text-sm text-destructive">{problem ?? error}</p>}

      <ul className="mt-4 divide-y divide-border/60 border-t border-border/60">
        {reports.map((r) => (
          <li key={r.id} className="flex flex-col gap-x-6 gap-y-3 py-4 sm:flex-row">
            <div className="flex shrink-0 items-start gap-3 sm:w-20">
              {selected && (
                <input
                  type="checkbox"
                  aria-label="Select this report"
                  className="mt-0.5 h-5 w-5 accent-primary"
                  checked={selected.has(r.id)}
                  onChange={(e) => {
                    const next = new Set(selected);
                    if (e.target.checked) next.add(r.id);
                    else next.delete(r.id);
                    setSelected(next);
                  }}
                />
              )}
              <span className="text-sm tabular-nums text-muted-foreground" suppressHydrationWarning>{day(r.createdAt)}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap break-words">{r.note}</p>
              <p className="mt-1 break-words text-sm text-muted-foreground">{r.facts.join(" · ")}</p>
              {r.screenshots.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-3">
                  {r.screenshots.map((url, i) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                      <img src={url} alt={`Screenshot ${i + 1}`} loading="lazy" className="h-24 w-36 rounded-sm border border-border object-cover" />
                    </a>
                  ))}
                </div>
              )}
              {r.log && (
                <details className="mt-2 text-sm text-muted-foreground">
                  <summary className="cursor-pointer">The last of the log</summary>
                  <p className="mt-1 whitespace-pre-wrap">{r.log.join("\n")}</p>
                </details>
              )}
            </div>
            {!selected && (
              <div className="flex shrink-0 flex-wrap items-start gap-2">
                {r.email && <Button asChild variant="outline" className="min-h-11"><a href={replyHref(r)}>Reply by email</a></Button>}
                <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => mark([r])}>{markLabel}</Button>
                <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => setDeleting([r])}>Delete</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {reports.length === 0 && !error && <p className="mt-4 text-muted-foreground">{done ? "Nothing here yet." : "No open reports."}</p>}

      <ConfirmationDialog
        open={deleting !== null}
        onOpenChange={(open) => { if (!open) setDeleting(null); }}
        onConfirm={() => {
          if (deleting) run(removeReports(ids(deleting)));
          setDeleting(null);
        }}
        title={deleting?.length === 1 ? "Delete this report?" : `Delete ${deleting?.length ?? 0} reports?`}
        description="Screenshots go with it. This can't be undone."
        confirmLabel="Delete"
      />
    </main>
  );
}
