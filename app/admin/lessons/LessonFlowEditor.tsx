"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { checkLine, fromEditableText, toEditableText } from "@/app/learn/lessons/lineEdits";
import { LINE_ICONS } from "@/app/learn/lessons/types";
import type { FlowLine, FlowRow, LessonFlow } from "./lib/lessonFlow";
import { revertLessonLine, saveLessonLine } from "./actions";

export interface SavedEdit {
  original: string;
  text: string;
  updatedAt: string;
}

interface Props {
  lessons: Array<{ id: string; number: number; title: string }>;
  lessonId: string;
  flow: LessonFlow;
  saved: SavedEdit[];
  loadError: string | null;
}

const ICONS = Object.values(LINE_ICONS);

/** A line as BaboonyTim's bubble shows it: inline icons drawn, not as their characters. */
function LineText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let run = "";
  for (const ch of text) {
    const icon = ICONS.find((i) => i.char === ch);
    if (!icon) {
      run += ch;
      continue;
    }
    if (run) parts.push(run);
    run = "";
    // eslint-disable-next-line @next/next/no-img-element
    parts.push(<img key={parts.length} src={icon.src} alt={icon.alt} className="inline h-4 w-4 align-text-bottom" />);
  }
  if (run) parts.push(run);
  return <>{parts}</>;
}

export default function LessonFlowEditor(props: Props) {
  // A new lesson starts with its own saved edits.
  return <Editor key={props.lessonId} {...props} />;
}

function Editor({ lessons, lessonId, flow, saved, loadError }: Props) {
  const [edits, setEdits] = useState<Record<string, SavedEdit>>(() =>
    Object.fromEntries(saved.map((e) => [e.original, e])),
  );
  /**
   * The line being edited and its draft. A place is the line's position in
   * the whole lesson (its row and its index there, never a position in the
   * filtered list), so a search can't move the editor onto another line.
   */
  const [open, setOpen] = useState<{ place: string; draft: string } | null>(null);
  const [query, setQuery] = useState("");

  const orphans = Object.values(edits).filter((e) => !(e.original in flow.uses));
  const editedCount = Object.keys(edits).length - orphans.length;
  /** What every line of the lesson says now, edits included. */
  const sayingNow = new Set(Object.keys(flow.uses).map((t) => edits[t]?.text ?? t));

  const q = query.trim().toLowerCase();
  const matches = (l: FlowLine) =>
    l.text.toLowerCase().includes(q) || (edits[l.text]?.text.toLowerCase().includes(q) ?? false);
  const rows = flow.rows
    .map((row, at) => ({ row, at }))
    .filter(({ row }) => !q || (row.kind === "step" && (row.stepId.toLowerCase().includes(q) || row.lines.some(matches))));
  const wide = flow.lessonWide.map((l, at) => ({ l, at })).filter(({ l }) => !q || matches(l));

  const line = (l: FlowLine, place: string) => (
    <EditableLine
      key={place}
      line={l}
      edit={edits[l.text]}
      uses={flow.uses[l.text] ?? 1}
      draft={open?.place === place ? open.draft : null}
      onOpen={(draft) => setOpen({ place, draft })}
      onDraft={(draft) => setOpen({ place, draft })}
      onClose={() => setOpen(null)}
      saysAnother={(stored) => stored !== (edits[l.text]?.text ?? l.text) && sayingNow.has(stored)}
      onSave={async (text) => {
        const r = await saveLessonLine(lessonId, l.text, text);
        if (r.ok === false) return r.error;
        const stored = fromEditableText(text).trim();
        setEdits((prev) => {
          const next = { ...prev };
          if (stored === l.text) delete next[l.text];
          else next[l.text] = { original: l.text, text: stored, updatedAt: new Date().toISOString() };
          return next;
        });
        // Close this editor only: another line may have been opened while it saved.
        setOpen((o) => (o?.place === place ? null : o));
        return null;
      }}
      onRevert={async () => {
        const r = await revertLessonLine(lessonId, l.text);
        if (r.ok === false) return r.error;
        setEdits((prev) => {
          const next = { ...prev };
          delete next[l.text];
          return next;
        });
        setOpen((o) => (o?.place === place ? null : o));
        return null;
      }}
    />
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Lesson lines</h1>
        <p className="text-sm text-muted-foreground">
          Every line BaboonyTim says, in the order a learner meets it. A saved line is live for learners straight away.
          To change what happens in a lesson (cards, steps, order), ask Claude and give the step&apos;s name, shown
          beside each step.
        </p>
        <Link href="/admin/permissions" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
          Permissions
        </Link>
      </header>

      <nav aria-label="Lessons" className="flex flex-wrap gap-2">
        {lessons.map((l) => (
          <Link
            key={l.id}
            href={`/admin/lessons?lesson=${l.id}`}
            aria-current={l.id === lessonId ? "page" : undefined}
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm transition-colors",
              l.id === lessonId
                ? "border-foreground/40 bg-muted font-medium text-foreground"
                : "border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground",
            )}
          >
            {l.number}. {l.title}
          </Link>
        ))}
      </nav>

      {loadError && (
        <div className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          Couldn&apos;t read the saved edits ({loadError}). The lines below are the script&apos;s own.
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a line or a step"
          className="sm:max-w-xs"
          aria-label="Find a line or a step"
        />
        <p className="text-sm text-muted-foreground">
          {editedCount === 0 ? "No lines edited" : `${editedCount} ${editedCount === 1 ? "line" : "lines"} edited`}
          {" · "}
          {Object.keys(flow.uses).length} lines in all
        </p>
      </div>

      {orphans.length > 0 && !q && (
        <section className="space-y-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/30">
          <h2 className="text-sm font-medium">Edits that no longer match a line</h2>
          <p className="text-xs text-muted-foreground">
            The lesson was changed in code after these were saved, so the lesson no longer says the words they replace.
            Learners hear the new script. Remove them, or ask Claude to bring your wording back.
          </p>
          {orphans.map((o) => (
            <OrphanEdit key={o.original} edit={o} onRemove={() => revertLessonLine(lessonId, o.original)} onRemoved={() =>
              setEdits((prev) => {
                const next = { ...prev };
                delete next[o.original];
                return next;
              })
            } />
          ))}
        </section>
      )}

      {wide.length > 0 && (
        <section className="space-y-1 rounded-md border border-border px-3 py-3">
          <h2 className="px-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Any time in the lesson</h2>
          {wide.map(({ l, at }) => line(l, `wide:${at}`))}
        </section>
      )}

      <section className="space-y-2">
        {!q && (
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {flow.firstTurn === "learner" ? "The learner goes first" : "The opponent goes first"}
          </p>
        )}
        {q && rows.length === 0 && <p className="text-sm text-muted-foreground">Nothing matches.</p>}
        {rows.map(({ row, at }) => (
          <Row key={at} row={row} renderLine={(l, j) => line(l, `${at}:${j}`)} />
        ))}
      </section>
    </div>
  );
}

const indent = (depth: number) => ({ marginLeft: `${depth * 1.25}rem` });

function Row({ row, renderLine }: { row: FlowRow; renderLine: (l: FlowLine, j: number) => ReactNode }) {
  if (row.kind === "turn") {
    return (
      <div style={indent(row.depth)} className="flex items-center gap-3 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {row.to === "learner" ? "The learner's turn" : "The opponent's turn"}
        <span className="h-px flex-1 bg-border" />
      </div>
    );
  }
  if (row.kind === "route") {
    return (
      <div style={indent(row.depth)} className="pt-2 text-sm font-medium text-foreground">
        If {row.when}
        <span className="ml-2 font-mono text-[11px] font-normal text-muted-foreground">
          {row.branch} → {row.route}
        </span>
      </div>
    );
  }
  return (
    <div
      style={indent(row.depth)}
      className={cn(
        "rounded-md border px-3 py-2",
        row.depth > 0 ? "border-dashed border-border" : "border-border",
        row.stepKind === "branch" || row.stepKind === "rewind" ? "bg-muted/40" : "bg-background",
      )}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{row.title}</span>
        <code className="font-mono text-[11px] text-muted-foreground">{row.stepId}</code>
        {row.phase && <span className="text-[11px] text-muted-foreground">· {row.phase} phase</span>}
      </div>
      {row.facts.length > 0 && (
        <ul className="mt-1 space-y-0.5 px-2 text-xs text-muted-foreground">
          {row.facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      {row.lines.length > 0 && <div className="mt-1 space-y-0.5">{row.lines.map(renderLine)}</div>}
    </div>
  );
}

interface EditableLineProps {
  line: FlowLine;
  edit: SavedEdit | undefined;
  uses: number;
  /** The text being typed (editor's form), or null while the line is not being edited. */
  draft: string | null;
  onOpen: (draft: string) => void;
  onDraft: (draft: string) => void;
  onClose: () => void;
  /** Whether another line of the lesson already says these words (stored form). */
  saysAnother: (stored: string) => boolean;
  /** Resolves to an error to show, or null when saved. */
  onSave: (text: string) => Promise<string | null>;
  onRevert: () => Promise<string | null>;
}

function EditableLine({ line, edit, uses, draft, onOpen, onDraft, onClose, saysAnother, onSave, onRevert }: EditableLineProps) {
  const current = edit?.text ?? line.text;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Focus the box when the pencil opens it, not when a search brings an open
  // line back into the list (that would take the focus off the search box).
  const box = useRef<HTMLTextAreaElement>(null);
  const focusNext = useRef(false);
  const isOpen = draft !== null;
  useEffect(() => {
    if (!isOpen || !focusNext.current || !box.current) return;
    focusNext.current = false;
    box.current.focus();
    box.current.setSelectionRange(box.current.value.length, box.current.value.length);
  }, [isOpen]);

  const start = () => {
    setError(null);
    focusNext.current = true;
    onOpen(toEditableText(current));
  };
  const stored = fromEditableText(draft ?? "").trim();
  const check = checkLine(line.text, stored);
  const unchanged = stored === current;

  const run = async (act: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    try {
      setError(await act());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Saving failed.");
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (draft !== null && !check.error && !unchanged && !busy) void run(() => onSave(draft));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      save();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  const meta = (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
      <span>{line.label}</span>
      {line.mood && <span className="rounded bg-muted px-1.5 py-px">{line.mood}</span>}
      {edit && <span className="rounded bg-primary/10 px-1.5 py-px font-medium text-foreground">Edited</span>}
      {uses > 1 && <span>said in {uses} places</span>}
    </div>
  );
  const context = (line.shows || line.pointsAt) && (
    <div className="text-[11px] text-muted-foreground">
      {line.shows && <>Shows {line.shows}</>}
      {line.shows && line.pointsAt && " · "}
      {line.pointsAt && <>Points at {line.pointsAt}</>}
    </div>
  );

  if (draft === null) {
    return (
      <div className="group flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50">
        <div className="min-w-0 flex-1 space-y-0.5">
          {meta}
          <p className="text-sm leading-snug text-foreground">
            <LineText text={current} />
          </p>
          {edit && (
            <p className="text-[11px] text-muted-foreground">
              Script: <LineText text={line.text} />
            </p>
          )}
          {context}
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={start} aria-label={`Edit: ${current}`}>
          <Pencil className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-md bg-muted/50 px-2 py-2">
      {meta}
      <textarea
        value={draft}
        ref={box}
        onChange={(e) => onDraft(e.target.value)}
        onKeyDown={onKeyDown}
        readOnly={busy}
        rows={3}
        className="w-full rounded-md border-2 border-input bg-background px-3 py-2 text-sm leading-snug placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none"
        aria-label={line.label}
      />
      <div className="space-y-0.5 text-xs">
        <p className="text-muted-foreground">{stored.length} characters</p>
        {check.error && <p className="text-red-600 dark:text-red-400">{check.error}</p>}
        {!check.error && check.warnings.map((w) => <p key={w} className="text-amber-700 dark:text-amber-400">{w}</p>)}
        {!check.error && saysAnother(stored) && (
          <p className="text-amber-700 dark:text-amber-400">
            Another line in this lesson already says exactly this. The lesson treats lines with the same words as one
            line, so only one of them shows when the learner looks back.
          </p>
        )}
        {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
        {uses > 1 && <p className="text-muted-foreground">Said in {uses} places in this lesson. Saving changes all of them.</p>}
        {line.note && <p className="text-muted-foreground">{line.note}</p>}
        {/\{[a-zA-Z]+\}/.test(toEditableText(line.text)) && (
          <p className="text-muted-foreground">Words in braces, like {"{hero}"}, are icons or names the lesson fills in.</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={save} disabled={busy || !!check.error || unchanged}>
          {busy ? "Saving…" : "Save"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        {edit && (
          <Button size="sm" variant="outline" onClick={() => void run(onRevert)} disabled={busy}>
            Back to the script&apos;s words
          </Button>
        )}
      </div>
    </div>
  );
}

function OrphanEdit({ edit, onRemove, onRemoved }: { edit: SavedEdit; onRemove: () => Promise<{ ok: boolean; error?: string }>; onRemoved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex items-start gap-2 rounded-md bg-background/60 px-2 py-1.5">
      <div className="min-w-0 flex-1 space-y-0.5 text-sm">
        <p className="text-foreground"><LineText text={edit.text} /></p>
        <p className="text-[11px] text-muted-foreground">Replaced: <LineText text={edit.original} /></p>
        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const r = await onRemove();
            if (r.ok) onRemoved();
            else setError(r.error ?? "Couldn't remove it.");
          } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't remove it.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Remove
      </Button>
    </div>
  );
}
