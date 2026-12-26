import { useEffect, useState } from "react";
import { IoLockClosed, IoVolumeHigh, IoVolumeMute } from "react-icons/io5";
import { cn } from "@/lib/utils";
import { LEVELS } from "./road";
import { isMuted, setMuted } from "./sound";

const PANEL_BUTTON =
  "min-h-11 rounded-md px-3 text-base sm:px-5 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8D9AE]";
export const MAIN = cn(PANEL_BUTTON, "bg-[#FFF1C4] text-[#0A1230] hover:bg-white");
export const QUIET = cn(PANEL_BUTTON, "border border-[#E8D9AE]/50 bg-[#0A1230]/70 text-[#FFF1C4] hover:bg-[#1A2657]");

/** Words over the game once the walk is over. */
export function Panel({ dark = false, onPointerDown, children }: { dark?: boolean; onPointerDown?: React.PointerEventHandler; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "absolute inset-0 flex flex-col items-center justify-center px-4 pb-2 pt-14 text-center transition-colors [@media(max-height:500px)]:pt-2 duration-700 animate-in fade-in",
        dark ? "bg-[#040817]/75" : "bg-[#040817]/65",
      )}
      style={{ textShadow: "0 1px 12px #040817" }}
      onPointerDown={onPointerDown}
    >
      {children}
    </div>
  );
}

/** Holds what can be pressed. For the first `after` milliseconds nothing in it can be: a tap that was meant as a jump would press it. */
export function Settled({ after = 600, className, children }: { after?: number; className?: string; children: React.ReactNode }) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), after);
    return () => clearTimeout(timer);
  }, [after]);
  return <div className={cn(className, !settled && "pointer-events-none")}>{children}</div>;
}

/** All the levels by number and name, to go to any up to `reached`. The rest are still to be opened. */
export function LevelPicker({ level, reached, onPick, onClose }: { level: number; reached: number; onPick: (level: number) => void; onClose: () => void }) {
  return (
    <Panel dark>
      <h2 className="font-cinzel text-2xl sm:text-3xl">Levels</h2>
      <ol className="mt-5 grid w-full max-w-md gap-2 [@media(max-height:500px)]:mt-3 [@media(max-height:500px)]:max-w-2xl [@media(max-height:500px)]:grid-cols-2">
        {LEVELS.map((name, i) => (
          <li key={name}>
            <button
              type="button"
              disabled={i + 1 > reached}
              aria-current={i + 1 === level || undefined}
              onClick={() => onPick(i + 1)}
              className={cn(i + 1 === level ? MAIN : QUIET, "flex w-full items-center gap-4 text-left disabled:border-[#E8D9AE]/20 disabled:bg-transparent disabled:text-[#E8D9AE]/60")}
            >
              <span className="w-4 font-semibold tabular-nums">{i + 1}</span>
              <span className="grow">{name}</span>
              {i + 1 > reached && <IoLockClosed role="img" aria-label="Locked" />}
            </button>
          </li>
        ))}
      </ol>
      {/* A press that was meant as a jump goes back to the game. */}
      <button type="button" autoFocus className={cn(QUIET, "mt-5 [@media(max-height:500px)]:mt-3")} onClick={onClose}>
        Back
      </button>
    </Panel>
  );
}

/** Throws a stone, and shows how many are left. Below the road, clear of the people on it. */
export function StoneButton({ stones, onThrow }: { stones: number; onThrow: React.PointerEventHandler }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={`Throw a stone, ${stones} left`}
      onPointerDown={onThrow}
      className="absolute bottom-[min(5rem,calc(20dvh-4.5rem))] right-3 flex h-16 w-16 touch-none items-center justify-center rounded-full border border-[#FFE9B8]/70 bg-[#1E1440]/80 active:scale-95 [@media(max-height:500px)]:bottom-2"
    >
      <span aria-hidden className="h-6 w-7 rounded-[50%_50%_46%_54%/58%_52%_48%_42%] bg-[#FFF1C4] shadow-[inset_-5px_-5px_0_#C79A8A]" />
      <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#FFF1C4] text-base font-semibold text-[#0A1230]">{stones}</span>
    </button>
  );
}

/** Turns the sound off and on, as the M key does. Beside the button that quits. */
export function SoundButton() {
  const [muted, setMutedHere] = useState(isMuted);
  const toggle = () => {
    setMuted(!isMuted());
    setMutedHere(isMuted());
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "m" && !e.repeat && !e.metaKey && !e.ctrlKey) toggle();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);
  return (
    <button
      type="button"
      aria-label={muted ? "Turn sound on" : "Turn sound off"}
      title={muted ? "Turn sound on (M)" : "Turn sound off (M)"}
      onClick={(e) => {
        toggle();
        // So that the space bar goes back to the game.
        e.currentTarget.blur();
      }}
      className="absolute right-14 top-3 flex h-11 w-11 items-center justify-center rounded-md text-[#E8D9AE] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
    >
      {muted ? <IoVolumeMute size={22} /> : <IoVolumeHigh size={22} />}
    </button>
  );
}
