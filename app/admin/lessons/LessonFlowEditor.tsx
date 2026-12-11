"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { BUBBLE_COMFORT, LINE_MAX, checkLine, storedLine, toEditableText } from "@/app/learn/lessons/lineEdits";
import { LINE_ICONS } from "@/app/learn/lessons/types";
import { SpeechBalloon, speechLine, speechText } from "@/app/learn/components/TutorBubble";
import type { FlowLine, FlowRow, LessonFlow } from "./lib/lessonFlow";
import { revertLessonLine, saveLessonLine } from "./actions";

export interface SavedEdit {
  original: string;
  text: string;
  updatedAt: string;
}

/** Another lesson that says the very same words as a line of this one, and what it says now. */
export interface OtherLesson {
  id: string;
  number: number;
  says: string;
}

interface Props {
  lessons: Array<{ id: string; number: number; title: string; edited: number }>;
  lessonId: string;
  flow: LessonFlow;
  saved: SavedEdit[];
  /** By a line's script words: the other lessons that say them too. */
  elsewhere: Record<string, OtherLesson[]>;
  loadError: string | null;
}

const ICONS = Object.values(LINE_ICONS);
const ICON_NAMES = Object.keys(LINE_ICONS) as Array<keyof typeof LINE_ICONS>;
const ICON_CHAR = new RegExp(`[${ICONS.map((i) => i.char).join("")}]`, "g");

/** A line's words as typed in a search: no icons, single spaces. */
const plainWords = (text: string) => text.replace(ICON_CHAR, " ").replace(/\s+/g, " ").trim();
const searchable = (text: string) => plainWords(text).toLowerCase();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "3", "2 and 5", "2, 3 and 5" */
const andList = (items: Array<string | number>) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const lessonsWord = (ns: number[]) => `${ns.length === 1 ? "lesson" : "lessons"} ${andList(ns)}`;
const clip = (text: string, n = 60) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

/** A line as BaboonyTim's bubble shows it: inline icons drawn, not as their characters, and the search's words marked. */
function LineText({ text, mark }: { text: string; mark?: string }) {
  const parts: ReactNode[] = [];
  const words = (run: string) => {
    if (!mark) return parts.push(run);
    run.split(new RegExp(`(${escapeRe(mark)})`, "i")).forEach((piece, i) =>
      parts.push(
        i % 2 === 1 ? (
          <mark key={parts.length} className="rounded-sm bg-amber-200 text-foreground dark:bg-amber-500/40">
            {piece}
          </mark>
        ) : (
          piece
        ),
      ),
    );
  };
  let run = "";
  for (const ch of text) {
    const icon = ICONS.find((i) => i.char === ch);
    if (!icon) {
      run += ch;
      continue;
    }
    if (run) words(run);
    run = "";
    // eslint-disable-next-line @next/next/no-img-element
    parts.push(<img key={parts.length} src={icon.src} alt={icon.alt} className="inline h-4 w-4 align-text-bottom" />);
  }
  if (run) words(run);
  return <>{parts}</>;
}

export default function LessonFlowEditor(props: Props) {
  // A new lesson starts with its own saved edits.
  return <Editor key={props.lessonId} {...props} />;
}

/** A row as listed, and which of its lines (all of them when not given). */
type Listed = { row: FlowRow; at: number; lines?: number[] };

function Editor({ lessons, lessonId, flow, saved, elsewhere, loadError }: Props) {
  const [edits, setEdits] = useState<Record<string, SavedEdit>>(() =>
    Object.fromEntries(saved.map((e) => [e.original, e])),
  );
  /**
   * The line being edited, its draft, and the words it opened with. A place
   * is the line's position in the whole lesson (its row and its index there,
   * never a position in the filtered list), so a search can't move the
   * editor onto another line.
   */
  const [open, setOpen] = useState<{ place: string; draft: string; start: string } | null>(null);
  const [query, setQuery] = useState("");
  const [onlyEdited, setOnlyEdited] = useState(false);

  const orphans = Object.values(edits).filter((e) => !(e.original in flow.uses));
  const editedCount = Object.keys(edits).length - orphans.length;
  /** What every line of the lesson says now, edits included. */
  const sayingNow = new Set(Object.keys(flow.uses).map((t) => edits[t]?.text ?? t));

  // A typed change isn't lost without a word: leaving the page, following a
  // link (another lesson, the nav), opening another line or Esc ask first.
  const dirty = open !== null && open.draft !== open.start;
  /** The line whose save is on its way: its change isn't about to be lost. */
  const saving = useRef<string | null>(null);
  const mayDiscard = () =>
    !dirty ||
    saving.current === open!.place ||
    window.confirm(`Your change to "${clip(plainWords(open!.start))}" isn't saved. Throw it away?`);
  const mayDiscardNow = useRef(mayDiscard);
  mayDiscardNow.current = mayDiscard;
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    // Before Next's own link handling, which never fires beforeunload.
    const onLink = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      if (mayDiscardNow.current()) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("beforeunload", onLeave);
    document.addEventListener("click", onLink, true);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      document.removeEventListener("click", onLink, true);
    };
  }, [dirty]);

  // What is listed: everything, or the lines the search or "only edited" keeps,
  // each with the turn and the route headings above it.
  // The line being edited stays listed whatever the filter, so its draft, its
  // boxes and a save on its way are never dropped by typing in the search.
  const q = searchable(query);
  const filtering = q !== "" || onlyEdited;
  const wordsHit = (l: FlowLine) => searchable(l.text).includes(q) || searchable(edits[l.text]?.text ?? "").includes(q);
  const kept = (l: FlowLine, place: string) =>
    open?.place === place || ((!onlyEdited || l.text in edits) && (q === "" || wordsHit(l)));
  const listed: Listed[] = [];
  if (!filtering) {
    flow.rows.forEach((row, at) => listed.push({ row, at }));
  } else {
    let turnAt = -1;
    const routeAt: number[] = [];
    const added = new Set<number>();
    flow.rows.forEach((row, at) => {
      if (row.kind === "turn") turnAt = at;
      if (row.kind === "route") {
        routeAt.length = row.depth;
        routeAt[row.depth] = at;
      }
      if (row.kind !== "step") return;
      const byName = q !== "" && row.stepId.toLowerCase().includes(q);
      const lines = row.lines
        .map((_, j) => j)
        .filter((j) => (byName && (!onlyEdited || row.lines[j].text in edits)) || kept(row.lines[j], `${at}:${j}`));
      if (lines.length === 0 && !(byName && !onlyEdited)) return;
      const above = [turnAt, ...routeAt.slice(0, row.depth)].filter((i) => i >= 0 && !added.has(i)).sort((a, b) => a - b);
      for (const i of above) {
        added.add(i);
        listed.push({ row: flow.rows[i], at: i });
      }
      listed.push({ row, at, lines });
    });
  }
  const wide = flow.lessonWide.map((l, at) => ({ l, at })).filter(({ l, at }) => !filtering || kept(l, `wide:${at}`));
  const linesListed =
    wide.length + listed.reduce((n, { row, lines }) => n + (row.kind === "step" ? (lines ?? row.lines).length : 0), 0);
  const mark = q ? plainWords(query) : undefined;

  const line = (l: FlowLine, place: string) => (
    <EditableLine
      key={place}
      line={l}
      edit={edits[l.text]}
      uses={flow.uses[l.text] ?? 1}
      others={elsewhere[l.text] ?? []}
      mark={mark}
      draft={open?.place === place ? open.draft : null}
      onOpen={(start) => {
        if (open?.place !== place && !mayDiscard()) return false;
        setOpen({ place, draft: start, start });
        return true;
      }}
      onDraft={(draft) => setOpen((o) => (o?.place === place ? { ...o, draft } : o))}
      onClose={(ask) => {
        if (ask && !mayDiscard()) return;
        setOpen(null);
      }}
      onFind={() => setQuery(plainWords(edits[l.text]?.text ?? l.text))}
      saysAnother={(stored) => stored !== (edits[l.text]?.text ?? l.text) && sayingNow.has(stored)}
      onSave={async (text, otherIds) => {
        saving.current = place;
        const r = await saveLessonLine([lessonId, ...otherIds], l.text, text).finally(() => {
          if (saving.current === place) saving.current = null;
        });
        if (r.ok === false) return r.error;
        const stored = storedLine(text);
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
      onRevert={async (otherIds) => {
        saving.current = place;
        const r = await revertLessonLine([lessonId, ...otherIds], l.text).finally(() => {
          if (saving.current === place) saving.current = null;
        });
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
          Every line BaboonyTim says, in the order a learner meets it. A saved line is live the next time a learner opens
          or reloads a lesson. To change what happens in a lesson (cards, steps, order), ask Claude and give the
          step&apos;s name, shown beside each step.
        </p>
        <Link href="/admin/permissions" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
          Permissions
        </Link>
      </header>

      <nav aria-label="Lessons" className="flex flex-wrap gap-2">
        {lessons.map((l) => {
          const n = l.id === lessonId ? editedCount : l.edited;
          return (
            <Link
              key={l.id}
              href={`/admin/lessons?lesson=${l.id}`}
              aria-current={l.id === lessonId ? "page" : undefined}
              className={cn(
                "flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm transition-colors",
                l.id === lessonId
                  ? "border-foreground/40 bg-muted font-medium text-foreground"
                  : "border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )}
            >
              {l.number}. {l.title}
              {n > 0 && (
                <span
                  className="rounded bg-primary/10 px-1.5 text-[11px] font-medium text-foreground"
                  title={`${n} ${n === 1 ? "line" : "lines"} edited`}
                >
                  {n} edited
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {loadError && (
        <div className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {loadError}
        </div>
      )}

      {/* Under the site's nav (h-16 and its border) while the long lesson scrolls. */}
      <div className="sticky top-[65px] z-30 -mx-4 flex flex-col gap-2 border-b border-border bg-background/95 px-4 py-2 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a line or a step"
          className="sm:max-w-xs"
          aria-label="Find a line or a step"
        />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {filtering ? (
            <span>
              {linesListed === 0 ? "No lines match" : `${linesListed} ${linesListed === 1 ? "line" : "lines"} shown`}
            </span>
          ) : (
            <span>{Object.keys(flow.uses).length} lines in all</span>
          )}
          {editedCount > 0 || onlyEdited ? (
            <button
              type="button"
              aria-pressed={onlyEdited}
              onClick={() => setOnlyEdited((v) => !v)}
              className={cn(
                "rounded-md border px-2 py-0.5 transition-colors",
                onlyEdited ? "border-foreground/40 bg-muted text-foreground" : "border-border hover:bg-muted/50 hover:text-foreground",
              )}
            >
              {onlyEdited ? "Showing only your edits · show all" : `${editedCount} ${editedCount === 1 ? "line" : "lines"} edited · show only these`}
            </button>
          ) : (
            <span>No lines edited</span>
          )}
        </div>
      </div>

      {orphans.length > 0 && !filtering && (
        <section className="space-y-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/30">
          <h2 className="text-sm font-medium">Edits that no longer match a line</h2>
          <p className="text-xs text-muted-foreground">
            The lesson was changed in code after these were saved, so the lesson no longer says the words they replace.
            Learners hear the new script. Remove them, or ask Claude to bring your wording back.
          </p>
          {orphans.map((o) => (
            <OrphanEdit
              key={o.original}
              edit={o}
              onRemove={() => revertLessonLine([lessonId], o.original)}
              onRemoved={() =>
                setEdits((prev) => {
                  const next = { ...prev };
                  delete next[o.original];
                  return next;
                })
              }
            />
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
        {filtering && listed.length === 0 && <p className="text-sm text-muted-foreground">Nothing matches.</p>}
        {listed.map(({ row, at, lines }) => (
          <Row key={at} row={row} lines={lines} renderLine={(l, j) => line(l, `${at}:${j}`)} />
        ))}
      </section>
    </div>
  );
}

const indent = (depth: number) => ({ marginLeft: `${depth * 1.25}rem` });

function Row({ row, lines, renderLine }: { row: FlowRow; lines?: number[]; renderLine: (l: FlowLine, j: number) => ReactNode }) {
  if (row.kind === "turn") {
    return (
      <div style={indent(row.depth)} className="flex items-center gap-3 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        Turn {row.number} · {row.to === "learner" ? "Your turn" : "Their turn"}
        <span className="h-px flex-1 bg-border" />
      </div>
    );
  }
  if (row.kind === "route") {
    return (
      <div style={indent(row.depth)} className="pt-2 text-sm font-medium text-foreground">
        If {row.when}
        <span className="ml-2 text-[11px] font-normal text-muted-foreground">
          {row.continued && "continued · "}picked at <code className="font-mono">{row.branch}</code>, route{" "}
          <code className="font-mono">{row.route}</code>
        </span>
      </div>
    );
  }
  const shown = lines ?? row.lines.map((_, j) => j);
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
      {shown.length > 0 && <div className="mt-1 space-y-0.5">{shown.map((j) => renderLine(row.lines[j], j))}</div>}
      {shown.length < row.lines.length && (
        <p className="mt-1 px-2 text-[11px] text-muted-foreground">
          {row.lines.length - shown.length} more {row.lines.length - shown.length === 1 ? "line" : "lines"} in this step
        </p>
      )}
    </div>
  );
}

/**
 * The line as the learner sees it: BaboonyTim's balloon, in its own font, at
 * its width on a computer and on a phone (where it also holds Back and Next).
 */
function BubblePreview({ text, hint }: { text: string; hint?: FlowLine["hint"] }) {
  // The phase refusal's {next} is a phase name when it is said.
  const said = text.replace("{next}", "Preparation");
  const under = (phone: boolean) =>
    hint === "card-menu"
      ? phone
        ? "Press and hold the card to open its menu."
        : "Right-click the card to open its menu."
      : hint === "game-actions" && phone
        ? "Tap ˄ at the bottom left to open the game buttons."
        : null;
  const words = (phone: boolean) => (
    <p style={{ ...speechText(phone), flex: phone ? 1 : undefined }}>
      {speechLine(said)}
      {under(phone) && (
        <span style={{ display: "block", marginTop: phone ? 2 : 4, fontSize: phone ? 13 : 14, lineHeight: 1.3, opacity: 0.7 }}>
          {under(phone)}
        </span>
      )}
    </p>
  );
  const chrome = { color: "var(--gf-bg)", fontSize: 13, flexShrink: 0 } as const;
  return (
    <div className="space-y-1">
      <p className="text-[11px] text-muted-foreground">As the learner sees it, on a computer and on a phone</p>
      {/* w-0 min-w-full: the computer's balloon scrolls here on a phone, not the whole page. */}
      <div className="flex w-0 min-w-full flex-wrap items-center gap-x-6 gap-y-3 overflow-x-auto rounded-md p-3" style={{ background: "var(--gf-bg-dark)" }}>
        {/* The balloon beside Tim in a 500px box: 362px. The tail needs room on its left. */}
        <div style={{ width: 362 + 40, paddingLeft: 40, flexShrink: 0 }}>
          <SpeechBalloon compact={false}>{words(false)}</SpeechBalloon>
        </div>
        {/* A 390px phone: the box is 366px, less his head: 290px at most. */}
        <div style={{ width: "max-content", maxWidth: 290 + 16, paddingLeft: 16 }}>
          <SpeechBalloon compact>
            <span aria-hidden style={{ ...chrome, opacity: 0.6, width: 24, textAlign: "center" }}>
              ‹
            </span>
            {words(true)}
            <span aria-hidden style={{ ...chrome, background: "var(--gf-bg)", color: "var(--gf-text-bright)", borderRadius: 8, padding: "6px 16px", marginRight: -4 }}>
              Next
            </span>
          </SpeechBalloon>
        </div>
      </div>
    </div>
  );
}

interface EditableLineProps {
  line: FlowLine;
  edit: SavedEdit | undefined;
  uses: number;
  /** Other lessons that say the very same words. */
  others: OtherLesson[];
  /** The search's words, to mark in the line. */
  mark?: string;
  /** The text being typed (editor's form), or null while the line is not being edited. */
  draft: string | null;
  /** Opens the editor with these words; false when the line open elsewhere keeps its unsaved change. */
  onOpen: (draft: string) => boolean;
  onDraft: (draft: string) => void;
  /** `ask`: if the change isn't saved, ask before throwing it away. */
  onClose: (ask: boolean) => void;
  /** Searches for this line's words, to list every place that says them. */
  onFind: () => void;
  /** Whether another line of the lesson already says these words (stored form). */
  saysAnother: (stored: string) => boolean;
  /** Resolve to an error to show, or null when done. `otherIds`: the other lessons to change too. */
  onSave: (text: string, otherIds: string[]) => Promise<string | null>;
  onRevert: (otherIds: string[]) => Promise<string | null>;
}

function EditableLine({ line, edit, uses, others, mark, draft, onOpen, onDraft, onClose, onFind, saysAnother, onSave, onRevert }: EditableLineProps) {
  const current = edit?.text ?? line.text;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Other lessons that say this line's words now change with it unless
  // unticked; ones that word it differently (a difference made on purpose,
  // or a lesson left out before) change only when ticked.
  const [alsoSame, setAlsoSame] = useState(true);
  const [alsoDiffering, setAlsoDiffering] = useState(false);

  const box = useRef<HTMLTextAreaElement>(null);
  const pencil = useRef<HTMLButtonElement>(null);
  // Focus the box when the line is opened here, not when a search brings an
  // open line back into the list (that would take the focus off the search
  // box); and when it closes from here, put the focus back on its pencil.
  const focusBox = useRef(false);
  const backToPencil = useRef(false);
  const caret = useRef<number | null>(null);
  const isOpen = draft !== null;
  useEffect(() => {
    if (isOpen) {
      if (!focusBox.current || !box.current) return;
      focusBox.current = false;
      box.current.focus();
      box.current.setSelectionRange(box.current.value.length, box.current.value.length);
    } else if (backToPencil.current) {
      backToPencil.current = false;
      // Not when another line's box has the focus by now.
      if (document.activeElement === document.body || document.activeElement === null) pencil.current?.focus({ preventScroll: true });
    }
  }, [isOpen]);

  // The box grows with the line, so all of it is in view, on a phone too.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 4}px`; // and its 2px border, top and bottom
    if (caret.current !== null) {
      el.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  }, [draft]);

  const start = () => {
    if (isOpen) return;
    setError(null);
    setAlsoSame(true);
    setAlsoDiffering(false);
    focusBox.current = onOpen(toEditableText(current));
  };
  const stored = storedLine(draft ?? "");
  const check = checkLine(line.text, stored);
  const same = others.filter((o) => o.says === current);
  const differing = others.filter((o) => o.says !== current);
  const otherIds = [...(alsoSame ? same : []), ...(alsoDiffering ? differing : [])].map((o) => o.id);
  // Unchanged words still have somewhere to go when a differing lesson is ticked.
  const nothingToSave = stored === current && !(alsoDiffering && differing.length > 0);

  const run = async (act: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    backToPencil.current = true;
    try {
      const err = await act();
      if (err) backToPencil.current = false;
      setError(err);
    } catch (e) {
      backToPencil.current = false;
      setError(e instanceof Error ? e.message : "Saving failed.");
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (draft !== null && !check.error && !nothingToSave && !busy) void run(() => onSave(draft, otherIds));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // A bubble has no line breaks: Enter saves.
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      save();
    } else if (e.key === "Escape") {
      e.preventDefault();
      backToPencil.current = true;
      onClose(true);
    }
  };
  const insertIcon = (name: string) => {
    const el = box.current;
    if (!el || draft === null) return;
    const token = `{${name}}`;
    const from = el.selectionStart ?? draft.length;
    const to = el.selectionEnd ?? draft.length;
    caret.current = from + token.length;
    onDraft(draft.slice(0, from) + token + draft.slice(to));
  };

  const otherNumbers = others.map((o) => o.number);
  const meta = (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
      <span>{line.label}</span>
      {line.mood && line.mood !== "happy" && <span className="rounded bg-muted px-1.5 py-px">{line.mood}</span>}
      {edit && <span className="rounded bg-primary/10 px-1.5 py-px font-medium text-foreground">Edited</span>}
      {uses > 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onFind();
          }}
          className="underline decoration-dotted underline-offset-2 hover:text-foreground"
          title="List every place in this lesson that says it"
        >
          said in {uses} places
        </button>
      )}
      {others.length > 0 && <span>also in {lessonsWord(otherNumbers)}</span>}
    </div>
  );
  const sameCard = line.shows !== undefined && line.shows === line.pointsAt;
  const context = (line.shows || line.pointsAt) && (
    <div className="text-[11px] text-muted-foreground">
      {sameCard ? (
        <>Points at and shows {line.shows}</>
      ) : (
        <>
          {line.shows && <>Shows {line.shows}</>}
          {line.shows && line.pointsAt && " · "}
          {line.pointsAt && <>Points at {line.pointsAt}</>}
        </>
      )}
    </div>
  );

  if (draft === null) {
    return (
      <div className="group flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50">
        {/* A click on the words opens it too; the pencil is there for the keyboard. Selecting words to copy doesn't. */}
        <div
          className="min-w-0 flex-1 cursor-pointer space-y-0.5"
          onClick={() => {
            if (!window.getSelection()?.toString()) start();
          }}
        >
          {meta}
          <p className="text-sm leading-snug text-foreground">
            <LineText text={current} mark={mark} />
          </p>
          {edit && (
            <p className="text-[11px] text-muted-foreground">
              Script: <LineText text={line.text} />
            </p>
          )}
          {context}
          {/* A save that failed after the line was closed (another line opened while it went). */}
          {error && <p className="text-xs text-red-600 dark:text-red-400">Your last change to this line wasn&apos;t saved: {error}</p>}
        </div>
        <Button
          ref={pencil}
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          onClick={start}
          aria-label={`Edit: ${current}`}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  const length = stored.length;
  return (
    <div className="space-y-2 rounded-md bg-muted/50 px-2 py-2">
      {meta}
      <textarea
        value={draft}
        ref={box}
        // A pasted line break would only show as a space.
        onChange={(e) => onDraft(e.target.value.replace(/[\r\n]+/g, " "))}
        onKeyDown={onKeyDown}
        readOnly={busy}
        rows={1}
        className="block w-full resize-none overflow-hidden rounded-md border-2 border-input bg-background px-3 py-2 text-sm leading-snug placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none"
        aria-label={line.label}
      />
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-[11px] text-muted-foreground">Put in an icon:</span>
        {ICON_NAMES.map((name) => (
          <button
            key={name}
            type="button"
            // Keeps the focus, and so the cursor, in the box.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insertIcon(name)}
            disabled={busy}
            title={`{${name}}`}
            aria-label={`Put in the ${LINE_ICONS[name].alt}, {${name}}`}
            className="rounded border border-border bg-background p-1 hover:bg-muted disabled:opacity-50 [@media(pointer:coarse)]:p-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={LINE_ICONS[name].src} alt="" className="h-4 w-4 object-contain" />
          </button>
        ))}
      </div>
      <div className="space-y-0.5 text-xs">
        <p
          className={cn(
            length > LINE_MAX ? "text-red-600 dark:text-red-400" : length > BUBBLE_COMFORT ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground",
          )}
        >
          {length} / {BUBBLE_COMFORT} characters
        </p>
        {check.error && <p className="text-red-600 dark:text-red-400">{check.error}</p>}
        {!check.error && check.warnings.map((w) => <p key={w} className="text-amber-700 dark:text-amber-400">{w}</p>)}
        {!check.error && saysAnother(stored) && (
          <p className="text-amber-700 dark:text-amber-400">
            Another line in this lesson already says exactly this. The lesson treats lines with the same words as one
            line, so only one of them shows when the learner looks back.
          </p>
        )}
        {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
        {edit && (
          <p className="text-muted-foreground">
            Script&apos;s words: <LineText text={line.text} />
          </p>
        )}
        {uses > 1 && <p className="text-muted-foreground">Said in {uses} places in this lesson. Saving changes all of them.</p>}
        {line.note && <p className="text-muted-foreground">{line.note}</p>}
        {line.text.includes("{next}") && <p className="text-muted-foreground">{"{next}"} is where the lesson puts the next phase&apos;s name.</p>}
      </div>
      {same.length > 0 && (
        <label className="flex items-start gap-2 text-xs text-foreground">
          <input
            type="checkbox"
            checked={alsoSame}
            onChange={(e) => setAlsoSame(e.target.checked)}
            disabled={busy}
            className="mt-0.5 h-3.5 w-3.5 rounded border-input accent-[hsl(var(--primary))]"
          />
          <span>
            Also change it in {lessonsWord(same.map((o) => o.number))}, which {same.length === 1 ? "says" : "say"} the same
            words now.
          </span>
        </label>
      )}
      {differing.length > 0 && (
        <label className="flex items-start gap-2 text-xs text-foreground">
          <input
            type="checkbox"
            checked={alsoDiffering}
            onChange={(e) => setAlsoDiffering(e.target.checked)}
            disabled={busy}
            className="mt-0.5 h-3.5 w-3.5 rounded border-input accent-[hsl(var(--primary))]"
          />
          <span className="space-y-0.5">
            <span className="block">
              Also change it in {lessonsWord(differing.map((o) => o.number))}, which {differing.length === 1 ? "words" : "word"}{" "}
              it differently now:
            </span>
            {differing.map((o) => (
              <span key={o.id} className="block text-muted-foreground">
                Lesson {o.number}: {o.says === line.text ? "the script's words" : <>&ldquo;<LineText text={clip(o.says, 90)} />&rdquo;</>}
              </span>
            ))}
          </span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={save} disabled={busy || !!check.error || nothingToSave}>
          {busy ? "Saving…" : "Save"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            backToPencil.current = true;
            onClose(false);
          }}
          disabled={busy}
        >
          Cancel
        </Button>
        {edit && (
          <Button size="sm" variant="outline" onClick={() => void run(() => onRevert(otherIds))} disabled={busy}>
            Back to the script&apos;s words
          </Button>
        )}
        <span className="text-[11px] text-muted-foreground">Enter saves · Esc cancels</span>
      </div>
      {!line.endScreen && <BubblePreview text={stored || " "} hint={line.hint} />}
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
