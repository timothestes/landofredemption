"use client";

import { useEffect, useRef, useState } from "react";
import { IoClose } from "react-icons/io5";
import { drawHome } from "./draw-home";
import { newHome, stepHome } from "./home";
import { MAIN, Panel, QUIET } from "./panel";
import { useGameCanvas } from "./use-game-canvas";

const HIDE_KEYS = [" ", "ArrowDown", "s", "S"];

/** What comes after the prize: warned in a dream, the wise men go home by another road, hiding from the guards' lanterns. */
export default function MagiHome({ onExit }: { onExit: () => void }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const home = useRef(newHome());
  const [seen, setSeen] = useState(false);
  const [done, setDone] = useState(false);
  const [hidden, setHidden] = useState(false);

  useGameCanvas(
    canvas,
    (dt) => stepHome(home.current, dt),
    (ctx, view, still) => {
      setSeen(home.current.seen > 0);
      setDone(home.current.done);
      drawHome(ctx, home.current, view, still);
    },
  );

  const hide = () => {
    home.current.held = true;
    setHidden(true);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!HIDE_KEYS.includes(e.key) || home.current.done) return;
      e.preventDefault();
      hide();
    };
    const up = () => {
      home.current.held = false;
    };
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

  return (
    <div className="absolute inset-0 select-none bg-[#040817] [--ring:46_100%_88%] duration-700 animate-in fade-in" onClick={(e) => e.stopPropagation()}>
      <canvas ref={canvas} data-magi-home className="absolute inset-0 h-full w-full touch-none" onPointerDown={hide} />

      {!done && (
        <div
          className="pointer-events-none absolute inset-x-0 top-[22%] px-6 text-center [@media(max-height:500px)]:top-[12%]"
          style={{ textShadow: "0 1px 12px #040817" }}
        >
          {seen ? (
            <p role="status" className="font-cinzel text-2xl sm:text-3xl">
              You were seen!
            </p>
          ) : (
            <>
              <p className="magi-title font-cinzel text-2xl sm:text-3xl">Sneak back home</p>
              {!hidden && <p className="mt-3 text-base text-[#E8D9AE]">Hold to hide from the lanterns. Let go to keep walking.</p>}
            </>
          )}
        </div>
      )}

      {done && (
        <Panel>
          <blockquote className="max-w-xl text-balance font-cinzel text-lg leading-snug sm:text-2xl">
            And being warned of God in a dream that they should not return to Herod, they departed into their own country another way.
          </blockquote>
          <p className="mt-3 text-sm text-[#E8D9AE]">Matthew 2:12</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" autoFocus className={MAIN} onClick={onExit}>
              Done
            </button>
            <button
              type="button"
              className={QUIET}
              onClick={() => {
                home.current = newHome();
              }}
            >
              Play again
            </button>
          </div>
        </Panel>
      )}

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
