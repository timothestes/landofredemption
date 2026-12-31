"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import BugReportForm from "./BugReportForm";
import type { ReportDetails } from "./open";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea, iframe';

/** The form over whatever page is open, which stays as it was. Fills the screen of a phone. */
export default function BugReportDialog({ details, onClose }: { details: ReportDetails; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // No key reaches the page below: the play table and the deck builder have
  // keys of their own. What a key does in a field is not affected.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("textarea")?.focus();
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.type !== "keydown") return;
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab" || !box.current) return;
      const stops = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const leaving = at === -1 || at === (e.shiftKey ? 0 : stops.length - 1);
      if (!leaving) return;
      e.preventDefault();
      stops[e.shiftKey ? stops.length - 1 : 0]?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      document.body.style.overflow = overflow;
      if (before?.isConnected) before.focus();
    };
  }, []);

  // Back closes the form instead of leaving the page, which would lose unsaved
  // deck edits or end a waiting game. The same way as ModalWithClose, with the
  // same wait for StrictMode's second run.
  const pendingPop = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (pendingPop.current) {
      clearTimeout(pendingPop.current);
      pendingPop.current = null;
    } else {
      window.history.pushState(window.history.state, "", window.location.href);
    }
    let popped = false;
    // Only this form: a card window below it closes on Back too.
    const onPop = (e: PopStateEvent) => {
      e.stopImmediatePropagation();
      popped = true;
      close.current();
    };
    window.addEventListener("popstate", onPop, true);
    return () => {
      window.removeEventListener("popstate", onPop, true);
      if (popped) return;
      pendingPop.current = setTimeout(() => {
        pendingPop.current = null;
        window.addEventListener("popstate", (e) => e.stopImmediatePropagation(), { capture: true, once: true });
        window.history.back();
      }, 0);
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[3000] flex bg-black/60 sm:items-center sm:justify-center sm:p-4 sm:pl-[calc(var(--board-left,0px)+1rem)] sm:pr-[calc(var(--board-right,0px)+1rem)]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bug-report-title"
        className="flex h-full w-full flex-col bg-background text-foreground sm:h-auto sm:max-h-full sm:max-w-lg sm:rounded-lg sm:border sm:border-border sm:shadow-xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border/60 py-2 pl-4 pr-2 sm:pl-6">
          <h2 id="bug-report-title" className="text-lg font-semibold">Report a bug</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          <BugReportForm details={details} onClose={onClose} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
