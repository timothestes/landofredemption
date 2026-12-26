import { useEffect, useRef, type RefObject } from "react";
import { fit, type Ctx, type View } from "./draw";
import { STEP } from "./game";

/** Runs a game on a canvas: `step` moves it on by real time, STEP at most at a go, then `frame` draws it in game units. */
export function useGameCanvas(canvas: RefObject<HTMLCanvasElement | null>, step: (dt: number) => void, frame: (ctx: Ctx, view: View, still: boolean) => void) {
  const latest = useRef({ step, frame });
  latest.current = { step, frame };

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d", { alpha: false });
    if (!el || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let last = performance.now();
    let owed = 0;
    let next = 0;
    // Or an iPhone takes a double tap or a long hold as the start of a selection. The pointer events still come.
    const mine = (e: TouchEvent) => e.preventDefault();
    el.addEventListener("touchstart", mine, { passive: false });
    const tick = (now: number) => {
      // The canvas has been taken away while its component stays, as when the walk home takes over.
      if (!el.isConnected) return;
      // A tab that was away does not come back to a pile of missed time.
      owed += Math.min((now - last) / 1000, 0.1);
      last = now;
      for (; owed >= STEP; owed -= STEP) latest.current.step(STEP);
      // The rest of a step too, so that every picture is as far on as its time, whatever the screen's rate.
      if (owed > 0) latest.current.step(owed);
      owed = 0;

      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const { clientWidth, clientHeight } = el;
      if (el.width !== Math.round(clientWidth * ratio) || el.height !== Math.round(clientHeight * ratio)) {
        el.width = Math.round(clientWidth * ratio);
        el.height = Math.round(clientHeight * ratio);
      }
      const view = fit(clientWidth, clientHeight);
      ctx.setTransform(ratio * view.scale, 0, 0, ratio * view.scale, 0, 0);
      latest.current.frame(ctx, view, still);
      next = requestAnimationFrame(tick);
    };
    next = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(next);
      el.removeEventListener("touchstart", mine);
    };
  }, [canvas]);
}
