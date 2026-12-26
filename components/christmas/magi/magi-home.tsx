"use client";

import { useEffect, useRef, useState } from "react";
import { IoClose } from "react-icons/io5";
import { earnedOnWayHome } from "./achievements";
import { drawHome } from "./draw-home";
import { HEAPS, WALLS, drawBack, letGo, newHome, stepHome, type Home } from "./home";
import { MAIN, Panel, QUIET, Settled, SoundButton, StoneButton } from "./panel";
import { homeSounds, play, setMood } from "./sound";
import { EarnedLine, EarnedNotice, useEarned } from "./use-earned";
import { useGameCanvas } from "./use-game-canvas";

const LEFT_KEYS = ["ArrowLeft", "a", "A"];
const RIGHT_KEYS = ["ArrowRight", "d", "D"];
const THROW_KEYS = [" ", "Enter", "ArrowUp"];

/** What to tell the player just now: only what the keys do, and how to hide and to find stones. */
function hintFor(h: Home, touch: boolean): string | null {
  if (h.phase !== "walking") return null;
  if (h.dist < 60) return touch ? "Hold the right side to walk" : "Hold the right arrow to walk";
  if (!h.hid) return "Get behind the wall so the guard can't see you";
  if (h.wall === 0) return "Wait until he turns around, then go to the next hiding place";
  if (!h.threw && h.stones === 0) return h.dist > HEAPS[0] - 330 ? "Pick up some stones from the pile" : null;
  if (!h.threw && h.dist > WALLS[2].from) return `This guard won't move. ${touch ? "Hold the stone" : "Hold the up arrow or space"} to aim, then let go`;
  if (h.threw && h.stones === 0 && !h.flying) return "Hide and wait to find more stones";
  return null;
}

/** `next` is the level that playing on goes to, if there is one. What comes after the prize: warned in a dream, the wise men sneak home past the guards, by way of things to hide behind and stones to throw. */
export default function MagiHome({ next, onExit, onAgain }: { next: number | null; onExit: () => void; onAgain: () => void }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const home = useRef(newHome());
  const [phase, setPhase] = useState<Home["phase"]>("walking");
  const [men, setMen] = useState(3);
  const [stones, setStones] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const touch = useRef(false);
  /** What is held down, by key or by finger, latest last, and the way each goes. */
  const held = useRef(new Map<string, -1 | 1>());

  /** The key or the finger that they draw back with for a throw. */
  const drawing = useRef<string | null>(null);

  /** Whether this walk began at the house. */
  const whole = useRef(true);
  const earned = useEarned();

  const heard = useRef<ReturnType<typeof homeSounds>["mark"] | null>(null);

  useEffect(() => {
    setMood("night");
    touch.current = window.matchMedia("(hover: none)").matches;
  }, []);

  useGameCanvas(
    canvas,
    (dt) => {
      home.current.way = [...held.current.values()].at(-1) ?? 0;
      // Held on to after a throw, they draw back again.
      if (drawing.current) drawBack(home.current);
      stepHome(home.current, dt);
    },
    (ctx, view, still) => {
      const h = home.current;
      const { mark, sounds } = homeSounds(h, heard.current);
      heard.current = mark;
      sounds.forEach(play);
      earned.tell(earnedOnWayHome(h, whole.current));
      setPhase(h.phase);
      setMen(h.men.length);
      setStones(h.stones);
      setHint(hintFor(h, touch.current));
      drawHome(ctx, h, view, still);
    },
  );

  const draw = (by: string) => {
    drawBack(home.current);
    drawing.current ??= by;
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const { phase } = home.current;
      if (phase === "home" || phase === "lost") return;
      const way = LEFT_KEYS.includes(e.key) ? -1 : RIGHT_KEYS.includes(e.key) ? 1 : null;
      if (way) held.current.set(e.key, way);
      else if (!THROW_KEYS.includes(e.key)) return;
      else if (!e.repeat) draw(e.key);
      e.preventDefault();
    };
    const end = (by: string) => {
      held.current.delete(by);
      if (drawing.current !== by) return;
      drawing.current = null;
      letGo(home.current);
    };
    const up = (e: KeyboardEvent) => end(e.key);
    const lifted = (e: PointerEvent) => end(`finger ${e.pointerId}`);
    /** Nothing is thrown if they are called away. */
    const away = () => {
      held.current.clear();
      drawing.current = null;
      home.current.drawn = null;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerup", lifted);
    window.addEventListener("pointercancel", lifted);
    window.addEventListener("blur", away);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerup", lifted);
      window.removeEventListener("pointercancel", lifted);
      window.removeEventListener("blur", away);
    };
  }, []);

  const retry = () => {
    whole.current = home.current.wall < 0;
    home.current = newHome(home.current.wall);
  };

  return (
    <div className="absolute inset-0 select-none bg-[#040817] [--ring:46_100%_88%] duration-700 animate-in fade-in" onClick={(e) => e.stopPropagation()}>
      <canvas
        ref={canvas}
        data-magi-home
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={(e) => held.current.set(`finger ${e.pointerId}`, e.clientX < window.innerWidth / 2 ? -1 : 1)}
      />
      <p className="sr-only" role="status">
        {men === 1 ? "1 wise man left" : `${men} wise men left`}
      </p>

      {(phase === "walking" || phase === "caught") && (
        <div
          className="pointer-events-none absolute inset-x-0 top-[22%] px-6 text-center [@media(max-height:500px)]:top-[12%]"
          style={{ textShadow: "0 1px 12px #040817" }}
        >
          {phase === "caught" ? (
            <>
              <p className="font-cinzel text-2xl sm:text-3xl">Caught!</p>
              {men > 0 && home.current.tied.length > 0 && <p className="mt-3 text-lg text-[#E8D9AE]">Go untie him up ahead</p>}
            </>
          ) : (
            <>
              <p className="magi-title font-cinzel text-2xl sm:text-3xl">Sneak back home</p>
              {hint && (
                <p key={hint} className="mt-3 text-balance text-lg text-[#E8D9AE] duration-500 animate-in fade-in">
                  {hint}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {phase === "walking" && stones > 0 && <StoneButton stones={stones} onThrow={(e) => draw(`finger ${e.pointerId}`)} />}

      {phase === "lost" && (
        <Panel>
          <h2 className="font-cinzel text-2xl sm:text-3xl">Game over</h2>
          <Settled className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" autoFocus className={MAIN} onClick={retry}>
              Try again
            </button>
            <button type="button" className={QUIET} onClick={onExit}>
              Quit
            </button>
          </Settled>
        </Panel>
      )}

      {phase === "home" && (
        <Panel>
          <h2 className="text-balance font-cinzel text-2xl sm:text-3xl">
            {men === 3 ? "All three wise men got home!" : men === 2 ? "Two wise men got home!" : "One wise man got home!"}
          </h2>
          <blockquote className="mt-4 max-w-xl [@media(max-height:500px)]:mt-2 text-balance font-cinzel text-lg leading-snug">
            And being warned of God in a dream that they should not return to Herod, they departed into their own country another way. Matthew 2:12
          </blockquote>
          <Settled>
            <div className="mt-6 flex flex-wrap justify-center gap-3 [@media(max-height:500px)]:mt-3">
              <button type="button" autoFocus className={MAIN} onClick={onAgain}>
                {next ? `Go to level ${next}` : "Play again"}
              </button>
              <button type="button" className={QUIET} onClick={onExit}>
                Done
              </button>
            </div>
            <EarnedLine {...earned} />
          </Settled>
        </Panel>
      )}

      <EarnedNotice {...earned} end={phase === "home"} panel={phase === "home"} />
      <SoundButton />
      <button
        type="button"
        aria-label="Quit"
        onClick={onExit}
        className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-md text-[#E8D9AE] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
      >
        <IoClose size={24} />
      </button>
      <style>{`
        .magi-title { animation: magi-title 4s ease-out both; }
        @keyframes magi-title { 0% { opacity: 0 } 15%, 70% { opacity: 1 } 100% { opacity: 0 } }
      `}</style>
    </div>
  );
}
