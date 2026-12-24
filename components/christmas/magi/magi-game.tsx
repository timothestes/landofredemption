"use client";

import { useEffect, useRef, useState } from "react";
import { IoClose } from "react-icons/io5";
import { CARD_IMAGE_ASPECT_RATIO, getCardImageUrl } from "@/app/shared/utils/cardImageUrl";
import { FOIL_MARK } from "@/lib/cards/foil";
import { cn } from "@/lib/utils";
import { draw, fit } from "./draw";
import { LEGS, STEP, legAt, newGame, press, release, step, type Game } from "./game";

/** The 2026 nativity Son of God promo. */
const PRIZE = getCardImageUrl(`Son-of-God-Nativity-1st-Place${FOIL_MARK}`);
/** How far along they are told of the boost: before the first roofs, with the first jumps behind them. */
const TEACH_BOOST = 1500;
const JUMP_KEYS = [" ", "ArrowUp", "w", "W"];

const PANEL_BUTTON =
  "min-h-11 rounded-md px-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8D9AE]";
const MAIN = cn(PANEL_BUTTON, "bg-[#FFF1C4] text-[#0A1230] hover:bg-white");
const QUIET = cn(PANEL_BUTTON, "border border-[#E8D9AE]/50 bg-[#0A1230]/70 text-[#FFF1C4] hover:bg-[#1A2657]");

/**
 * The three magi follow the star to Bethlehem: one press jumps, another in the
 * air boosts the front man off a companion, and each hit leaves a wise man
 * behind, to be met again on a roof further on. At the house a card lies face down, to be turned
 * over. Fills the dialog it is in (StarScene).
 */
export default function MagiGame({ onExit }: { onExit: () => void }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const game = useRef<Game>(newGame());
  const [phase, setPhase] = useState<Game["phase"]>("walking");
  const [leg, setLeg] = useState(0);
  const [men, setMen] = useState(3);
  const [jumped, setJumped] = useState(false);
  const [boosted, setBoosted] = useState(false);
  const [climbing, setClimbing] = useState(false);
  const [uncovered, setUncovered] = useState(false);

  useEffect(() => {
    new Image().src = PRIZE;
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let last = performance.now();
    let owed = 0;
    let frame = 0;
    const tick = (now: number) => {
      const g = game.current;
      // A tab that was away does not come back to a pile of missed time.
      owed += Math.min((now - last) / 1000, 0.1);
      last = now;
      for (; owed >= STEP; owed -= STEP) step(g, STEP);
      setPhase(g.phase);
      setLeg(legAt(g.dist));
      setMen(g.men.length);
      setClimbing(g.dist > TEACH_BOOST && g.dist < LEGS[2].at);
      if (g.push) setBoosted(true);

      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const { clientWidth, clientHeight } = el;
      if (el.width !== Math.round(clientWidth * ratio) || el.height !== Math.round(clientHeight * ratio)) {
        el.width = Math.round(clientWidth * ratio);
        el.height = Math.round(clientHeight * ratio);
      }
      const view = fit(clientWidth, clientHeight);
      ctx.setTransform(ratio * view.scale, 0, 0, ratio * view.scale, 0, 0);
      draw(ctx, g, view, still);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const jump = () => {
    if (game.current.phase !== "walking") return;
    press(game.current);
    setJumped(true);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!JUMP_KEYS.includes(e.key) || game.current.phase !== "walking") return;
      e.preventDefault();
      if (!e.repeat) jump();
    };
    const up = () => release(game.current);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  const start = (from: number) => {
    game.current = newGame(from);
    setPhase("walking");
    setUncovered(false);
  };

  return (
    <div className="absolute inset-0 select-none bg-[#040817] duration-500 animate-in fade-in" onClick={(e) => e.stopPropagation()}>
      <canvas ref={canvas} data-magi className="absolute inset-0 h-full w-full touch-none" onPointerDown={jump} />
      <p className="sr-only" role="status">
        {men === 1 ? "1 wise man left" : `${men} wise men left`}
      </p>

      {phase === "walking" && (
        <div className="pointer-events-none absolute inset-x-0 top-[44%] px-6 [@media(max-height:500px)]:top-[12%] text-center" style={{ textShadow: "0 1px 12px #040817" }}>
          <p key={leg} className="magi-title font-cinzel text-2xl sm:text-3xl">
            {LEGS[leg].name}
          </p>
          {!jumped && <p className="mt-3 text-base text-[#E8D9AE]">Tap or press space to jump</p>}
          {climbing && !boosted && men > 1 && (
            <p className="mt-3 text-base text-[#E8D9AE] duration-500 animate-in fade-in">Tap again in the air for a boost from a friend</p>
          )}
        </div>
      )}

      {phase === "lost" && (
        <Panel>
          <h2 className="font-cinzel text-2xl sm:text-3xl">The star is still shining</h2>
          <p className="mt-2 text-base text-[#E8D9AE]">All three wise men fell behind.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" autoFocus className={MAIN} onClick={() => start(leg)}>
              Try again
            </button>
            <button type="button" className={QUIET} onClick={onExit}>
              Stop here
            </button>
          </div>
        </Panel>
      )}

      {phase === "arrived" && (
        <Panel dark={uncovered}>
          <div className="flex flex-col items-center gap-5 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:gap-8">
            <button
              type="button"
              autoFocus
              disabled={uncovered}
              aria-label={uncovered ? "Son of God, 2026 nativity promo" : "Uncover the card"}
              onClick={() => setUncovered(true)}
              className={cn(
                "relative h-[min(50dvh,400px)] shrink-0 rounded-[4.5%] [perspective:1200px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFF1C4] [@media(max-height:500px)]:h-[78dvh]",
                !uncovered && "magi-waiting",
              )}
              style={{ aspectRatio: CARD_IMAGE_ASPECT_RATIO }}
            >
              <span
                aria-hidden
                className="absolute -inset-[45%] rounded-full transition-opacity duration-1000"
                style={{ opacity: uncovered ? 1 : 0.45, background: "radial-gradient(closest-side, rgb(255 236 180 / 0.85), rgb(255 214 150 / 0.3) 55%, transparent)" }}
              />
              <span
                className="absolute inset-0 transition-transform duration-1000 [transform-style:preserve-3d] motion-reduce:transition-none"
                style={{ transform: uncovered ? "rotateY(180deg)" : "none" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/gameplay/cardback.webp" alt="" draggable={false} className="absolute inset-0 h-full w-full rounded-[4.5%] [backface-visibility:hidden]" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={PRIZE}
                  alt=""
                  draggable={false}
                  className="absolute inset-0 h-full w-full rounded-[4.5%] [backface-visibility:hidden] [transform:rotateY(180deg)]"
                />
              </span>
            </button>
            {uncovered ? (
              <div className="max-w-md delay-700 duration-1000 animate-in fade-in fill-mode-both">
                <blockquote className="text-balance font-cinzel text-base leading-snug sm:text-lg">
                  When they had opened their treasures, they presented unto him gifts; gold, and frankincense, and myrrh.
                </blockquote>
                <p className="mt-2 text-sm text-[#E8D9AE]">Matthew 2:11</p>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  <button type="button" className={MAIN} onClick={onExit}>
                    Done
                  </button>
                  <button type="button" className={QUIET} onClick={() => start(0)}>
                    Play again
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <h2 className="font-cinzel text-xl sm:text-2xl">
                  {men === 3 ? "All three wise men made it" : men === 2 ? "Two wise men made it" : "One wise man made it"}
                </h2>
                <p className="mt-2 text-base text-[#E8D9AE]">Tap the card to uncover it</p>
              </div>
            )}
          </div>
        </Panel>
      )}

      <button
        type="button"
        aria-label="Leave the game"
        onClick={onExit}
        className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-md text-[#E8D9AE] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
      >
        <IoClose size={24} />
      </button>

      <style>{`
        .magi-title { animation: magi-title 3.4s ease-out both; }
        @keyframes magi-title { 0% { opacity: 0 } 15%, 70% { opacity: 1 } 100% { opacity: 0 } }
        @media (prefers-reduced-motion: no-preference) {
          .magi-waiting { animation: magi-waiting 2.4s ease-in-out infinite; }
          @keyframes magi-waiting { 0%, 70%, 100% { transform: rotate(0) } 76%, 88% { transform: rotate(-1.6deg) } 82%, 94% { transform: rotate(1.6deg) } }
        }
      `}</style>
    </div>
  );
}

/** Words over the game once the walk is over. */
function Panel({ dark = false, children }: { dark?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "absolute inset-0 flex flex-col items-center justify-center px-6 text-center transition-colors duration-700 animate-in fade-in",
        dark ? "bg-[#040817]/85" : "bg-[#040817]/65",
      )}
      style={{ textShadow: "0 1px 12px #040817" }}
    >
      {children}
    </div>
  );
}
