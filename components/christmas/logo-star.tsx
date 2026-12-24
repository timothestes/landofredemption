"use client";

import { useEffect, useRef, useState } from "react";
import { CHRISTMAS } from "@/lib/christmas";
import { cn } from "@/lib/utils";
import StarGlyph from "./star-glyph";

const loadScene = () => import("./star-scene");

/**
 * The Christmas star in the gap of the wordmark, over "TION" (see
 * lib/christmas.ts). It glints now and then, and a press sends it up into a
 * night sky over Bethlehem (StarScene). Put it beside the logo's link, in a
 * `relative` box the size of the logo: inside the link it could not be a button.
 */
export default function LogoStar({ className }: { className?: string }) {
  const button = useRef<HTMLButtonElement | null>(null);
  const glint = useRef<HTMLSpanElement | null>(null);
  /** The scene, while it is open. */
  const [Scene, setScene] = useState<Awaited<ReturnType<typeof loadScene>>["default"] | null>(null);
  const open = Scene !== null;

  // Still while the star is away: it comes back to a place that does not move.
  useEffect(() => {
    if (open) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = glint.current?.animate(
      [
        { transform: "scale(1)", offset: 0 },
        { transform: "scale(1)", offset: 0.88 },
        { transform: "scale(1.22)", offset: 0.94, easing: "ease-in-out" },
        { transform: "scale(1)", offset: 1 },
      ],
      { duration: 7000, iterations: Infinity, easing: "ease-in-out" },
    );
    return () => move?.cancel();
  }, [open]);

  if (!CHRISTMAS) return null;

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label="The star of Bethlehem"
        onClick={() => void loadScene().then((scene) => setScene(() => scene.default))}
        onPointerEnter={loadScene}
        onFocus={loadScene}
        className={cn(
          "absolute bottom-1/2 left-[69%] right-0 flex h-8 items-end justify-center rounded-md text-[#FFD25E] transition-transform duration-300 hover:scale-110 focus-visible:outline-2 focus-visible:outline-ring dark:text-[#FFF1C4]",
          className,
        )}
      >
        <span ref={glint} className="block h-[90%]">
          {/* The cream of the star in the night sky. A white page would swallow it: there it is a deeper gold, with an edge. */}
          <StarGlyph className="h-full w-auto overflow-visible stroke-[#B5790A] dark:stroke-none" />
        </span>
      </button>
      {Scene && <Scene logoStar={() => button.current!.querySelector("svg")!} onClosed={() => setScene(null)} />}
    </>
  );
}
