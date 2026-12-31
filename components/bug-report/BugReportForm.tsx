"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { prepareImage } from "@/app/collection/scan/lib/prepareImage";
import { Turnstile } from "@/components/turnstile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LONGEST_NOTE, MOST_SCREENSHOTS } from "@/lib/bugReports/report";
import { placeName, safePage } from "@/lib/bugReports/page";
import { createClient } from "@/utils/supabase/client";
import { getUserSafe } from "@/utils/supabase/getUserSafe";
import type { ReportDetails } from "./open";

/** Vercel turns away a request over 4.5 MB. */
const MOST_BYTES = 4 * 1024 * 1024;
const DRAFT = "bug-report-draft";
const DISCORD = "https://discord.com/invite/jREJdTysPp";

const PROBLEMS: Record<number, string> = {
  403: "The bot check did not go through. Try again.",
  413: "The screenshots are too big. Remove one and try again.",
  422: "That email address does not look right.",
  429: "Too many reports have come in. Try again in an hour.",
};
const NOT_SENT = "It could not be sent. What you wrote is still here, so try again in a minute.";

interface Screenshot { blob: Blob; url: string }

/** The page the report is about: the one below the form, or on the form's own page the one that led to it. */
function aboutPage() {
  if (window.location.pathname !== "/tracker/bug") {
    const page = safePage(window.location.href);
    return { page, place: placeName(document.title, page) };
  }
  const from = document.referrer.startsWith(`${window.location.origin}/`) ? safePage(document.referrer) : "";
  return from && from !== "/tracker/bug" ? { page: from, place: placeName("", from) } : { page: "", place: "" };
}

export default function BugReportForm({ details = {}, onClose }: { details?: ReportDetails; onClose?: () => void }) {
  const [note, setNote] = useState("");
  const [place, setPlace] = useState("");
  const [email, setEmail] = useState("");
  const [page, setPage] = useState("");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [screenshots, setScreenshots] = useState<Screenshot[]>([]);
  /** Pictures still being made smaller. Sending waits for them. */
  const [reading, setReading] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const [check, setCheck] = useState(0);
  const [checkFailed, setCheckFailed] = useState(false);
  const [state, setState] = useState<"writing" | "sending" | "sent">("writing");
  const [problem, setProblem] = useState("");
  const [missing, setMissing] = useState(0);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const about = aboutPage();
    setPage(about.page);
    setPlace(about.place);
    // A phone may reload the tab after a trip to the photos.
    try {
      const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? "{}");
      setNote(typeof draft.note === "string" ? draft.note : "");
      setEmail(typeof draft.email === "string" ? draft.email : "");
    } catch { /* No draft to bring back. */ }
    getUserSafe(createClient()).then((user) => setSignedIn(!!user), () => setSignedIn(false));
  }, []);

  const write = (next: { note?: string; email?: string }) => {
    const draft = { note, email, ...next };
    setNote(draft.note);
    setEmail(draft.email);
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify(draft));
    } catch { /* It stays in the field. */ }
  };

  const shots = useRef<Screenshot[]>([]);
  const show = useCallback((next: Screenshot[]) => {
    shots.current = next;
    setScreenshots(next);
  }, []);
  useEffect(() => () => shots.current.forEach((s) => URL.revokeObjectURL(s.url)), []);

  const add = useCallback(async (files: File[]) => {
    setProblem("");
    setReading((n) => n + 1);
    for (const file of files) {
      if (shots.current.length >= MOST_SCREENSHOTS) break;
      const blob = await prepareImage(file).then((p) => p.blob, () => null);
      const size = shots.current.reduce((sum, s) => sum + s.blob.size, blob?.size ?? 0);
      if (!blob) setProblem("That picture could not be read. Try another one.");
      else if (size > MOST_BYTES) setProblem("That screenshot is too big to go with the others.");
      else if (shots.current.length < MOST_SCREENSHOTS) show([...shots.current, { blob, url: URL.createObjectURL(blob) }]);
    }
    setReading((n) => n - 1);
  }, [show]);

  // Pictures pasted or dropped anywhere belong to the form. The deck reader and
  // others below it listen on the whole page.
  useEffect(() => {
    if (state !== "writing") return;
    const take = (e: Event, data: DataTransfer | null) => {
      const files = [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (files.length === 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      add(files);
    };
    const onPaste = (e: ClipboardEvent) => take(e, e.clipboardData);
    const onDrop = (e: DragEvent) => take(e, e.dataTransfer);
    const onDrag = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("paste", onPaste, true);
    window.addEventListener("drop", onDrop, true);
    window.addEventListener("dragover", onDrag, true);
    return () => {
      window.removeEventListener("paste", onPaste, true);
      window.removeEventListener("drop", onDrop, true);
      window.removeEventListener("dragover", onDrag, true);
    };
  }, [add, state]);

  const ready = note.trim() !== "" && token !== null && reading === 0 && state === "writing";
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setState("sending");
    setProblem("");
    const form = new FormData();
    const fields = {
      note, place, page, token,
      screen: `${window.innerWidth}x${window.innerHeight}`,
      email: signedIn ? "" : email,
      error: details.error ?? "",
      game: details.game ? JSON.stringify(details.game) : "",
    };
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    for (const s of screenshots) form.append("screenshot", s.blob, "screenshot.jpg");
    const answer = await fetch("/api/bug-reports", { method: "POST", body: form }).catch(() => null);
    if (answer?.ok) {
      setMissing((await answer.json().catch(() => null))?.missing ?? 0);
      try {
        sessionStorage.removeItem(DRAFT);
      } catch { /* Nothing was kept. */ }
      setState("sent");
      return;
    }
    // The check is good for one try.
    setToken(null);
    setCheck((n) => n + 1);
    setProblem(PROBLEMS[answer?.status ?? 0] ?? NOT_SENT);
    setState("writing");
  };

  const again = () => {
    setNote("");
    show([]);
    setToken(null);
    setCheck((n) => n + 1);
    setMissing(0);
    setState("writing");
  };

  if (state === "sent") {
    return (
      <div>
        <p role="status">Thank you. Your report was sent{missing > 0 ? ", but without the screenshots that could not be saved" : ""}.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          {onClose && <Button type="button" autoFocus className="min-h-11" onClick={onClose}>Close</Button>}
          <Button type="button" variant="outline" className="min-h-11" onClick={again}>Report something else</Button>
        </div>
      </div>
    );
  }

  const optional = <span className="font-normal text-muted-foreground">(optional)</span>;
  const label = "mb-1.5 block text-sm font-medium";
  // 16px keeps a phone from zooming in.
  const field = "h-11 text-base";
  return (
    <form onSubmit={send} noValidate className="space-y-5">
      <div>
        <label htmlFor="bug-note" className={label}>What went wrong?</label>
        <textarea
          id="bug-note"
          rows={4}
          maxLength={LONGEST_NOTE}
          value={note}
          onChange={(e) => write({ note: e.target.value })}
          placeholder="What did you do, and what happened?"
          className="block w-full resize-y rounded-md border-2 border-input bg-background px-3 py-2 text-base placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none [.custom_&]:bg-muted"
        />
      </div>

      <div>
        <p className={label}>Screenshots {optional}</p>
        <div className="flex flex-wrap items-center gap-3">
          {screenshots.map((s, i) => (
            <div key={s.url} className="relative">
              <img src={s.url} alt={`Screenshot ${i + 1}`} className="h-16 w-24 rounded-sm border border-border object-cover" />
              <button
                type="button"
                aria-label={`Remove screenshot ${i + 1}`}
                onClick={() => {
                  URL.revokeObjectURL(s.url);
                  show(screenshots.filter((other) => other !== s));
                }}
                className="absolute -right-4 -top-4 flex h-11 w-11 items-center justify-center"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background"><X className="h-3.5 w-3.5" aria-hidden /></span>
              </button>
            </div>
          ))}
          {screenshots.length < MOST_SCREENSHOTS && (
            <Button type="button" variant="outline" className="min-h-11" onClick={() => picker.current?.click()}>
              {screenshots.length === 0 ? "Add a screenshot" : "Add another"}
            </Button>
          )}
          {screenshots.length < MOST_SCREENSHOTS && <span className="hidden text-sm text-muted-foreground sm:inline">or paste one</span>}
          <input
            ref={picker}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              add([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      <div>
        <label htmlFor="bug-place" className={label}>Where did it happen?</label>
        <Input id="bug-place" maxLength={200} value={place} onChange={(e) => setPlace(e.target.value)} className={field} />
      </div>

      {signedIn === false && (
        <div>
          <label htmlFor="bug-email" className={label}>Your email <span className="font-normal text-muted-foreground">(optional, if you want an answer)</span></label>
          <Input id="bug-email" type="email" autoComplete="email" maxLength={255} value={email} onChange={(e) => write({ email: e.target.value })} className={field} />
        </div>
      )}

      <div className="flex justify-start">
        <Turnstile key={check} onToken={setToken} onUnavailable={() => setCheckFailed(true)} />
      </div>
      {checkFailed && !token && (
        <p role="alert" className="text-sm">
          The bot check could not load, so this form can&apos;t be sent. An ad blocker may be stopping it. You can also tell us on{" "}
          <a href={DISCORD} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Discord</a>.
        </p>
      )}
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}

      <div>
        <Button type="submit" disabled={!ready} className="min-h-11 w-full px-8 sm:w-auto">
          {state === "sending" ? "Sending" : reading > 0 ? "Adding the screenshot" : "Send"}
        </Button>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {signedIn && "Your username, your email, "}{signedIn ? "the" : "The"} page address, your browser and screen size are sent too.{" "}
          {details.game && "So is which game this is. "}
          <a href="/privacy#bug-reports" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">Privacy</a>
        </p>
      </div>
    </form>
  );
}
