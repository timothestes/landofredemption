"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { IoClose } from "react-icons/io5";
import StarGlyph from "./star-glyph";

const loadGame = () => import("./magi/magi-game");
const MagiGame = dynamic(loadGame, { ssr: false });

/** The star's middle, as a share of its own height (see StarGlyph) and of the window's. */
const GLYPH_MIDDLE = 4 / 9;
const STAR_Y = 0.23;
/** The strip of land at the bottom, as a share of the window's height. */
const LAND = "34dvh";
const CLOSE_MS = 900;

/** The same sky every time: a small seeded random (mulberry32). */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = seeded(25);
const SKY = Array.from({ length: 170 }, (_, i) => ({
  x: random() * 100,
  y: random() ** 1.3 * 80,
  r: 0.45 + random() ** 3 * 1.2,
  opacity: 0.25 + random() * 0.6,
  twinkles: i % 9 === 0,
}));

/** Flat-roofed houses, back row then front: left, top, width, and whether its window is lit. They stand on the hill in front of them. */
const BACK_HOUSES = [
  [392, 168, 46, 0], [452, 158, 38, 1], [506, 150, 52, 0], [574, 142, 40, 1], [630, 148, 44, 0],
  [926, 146, 48, 1], [990, 140, 38, 0], [1040, 150, 54, 1], [1108, 156, 40, 0], [1166, 168, 48, 0],
];
const FRONT_HOUSES = [
  [350, 192, 50, 1], [420, 184, 56, 0], [484, 176, 44, 1], [546, 172, 58, 1], [612, 178, 46, 0], [664, 186, 40, 1],
  [896, 184, 44, 0], [948, 174, 56, 1], [1012, 170, 46, 0], [1070, 178, 60, 1], [1138, 188, 44, 0], [1196, 194, 54, 1],
];

function Houses({ rows, fill, glow }: { rows: number[][]; fill: string; glow: number }) {
  return rows.map(([x, y, w, lit]) => (
    <g key={x}>
      <path d={`M ${x} 260 V ${y} H ${x + w} V 260 Z M ${x - 2} ${y - 4} H ${x + w + 2} V ${y + 2} H ${x - 2} Z`} fill={fill} />
      {lit === 1 && <rect x={x + w * 0.58} y={y + 12} width={5} height={8} rx={2.5} fill="#FFCB73" opacity={glow} />}
    </g>
  ));
}

const LAND_BOX = { viewBox: "0 0 1600 300", preserveAspectRatio: "xMidYMax slice", className: "h-full w-full overflow-visible" };

/** Bethlehem on its hills. The star's light falls in front of it. */
function Bethlehem() {
  return (
    <svg {...LAND_BOX} aria-hidden>
      <path d="M -900 190 C -300 150 120 176 420 150 S 900 96 1240 140 S 2000 170 2500 150 V 320 H -900 Z" fill="#1B2550" />
      <Houses rows={BACK_HOUSES} fill="#151D43" glow={0.55} />
      <Houses rows={FRONT_HOUSES} fill="#0E1533" glow={0.9} />
      <path d="M -900 236 C -200 196 300 214 640 222 S 1100 206 1500 214 S 2200 220 2500 210 V 320 H -900 Z" fill="#0A1029" />
    </svg>
  );
}

/** The stable, in the middle of the same land, and the ground before it. The star's light falls behind it. */
function Stable() {
  return (
    <svg {...LAND_BOX} aria-hidden>
      <defs>
        <radialGradient id="stable-light" cx="800" cy="222" r="150" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFD68A" stopOpacity="0.6" />
          <stop offset="0.4" stopColor="#F2A64A" stopOpacity="0.2" />
          <stop offset="1" stopColor="#F2A64A" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="stable-inside" cx="800" cy="222" r="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFE9B8" />
          <stop offset="0.45" stopColor="#F6BC62" />
          <stop offset="1" stopColor="#A65F27" />
        </radialGradient>
      </defs>
      <rect x="560" y="80" width="480" height="230" fill="url(#stable-light)" />

      <path d="M 744 242 V 182 L 800 152 L 856 182 V 242 Z" fill="url(#stable-inside)" />
      <g fill="#1A1020">
        {/* Mary, kneeling. */}
        <path d="M 767 200 C 773 200 776 205 775 210 C 781 216 786 224 787 230 L 783 231 L 784 242 H 753 C 753 228 757 218 760 211 C 758 204 761 200 767 200 Z" />
        {/* Joseph, standing with his staff. */}
        <path d="M 833 187 C 839 187 842 192 841 198 C 846 204 847 222 848 242 H 822 C 822 222 822 206 826 199 C 824 192 827 187 833 187 Z" />
        <path d="M 819 194 V 242" stroke="#1A1020" strokeWidth="1.8" strokeLinecap="round" />
        {/* The manger. */}
        <path d="M 789 225 H 813 L 809 234 H 793 Z" />
        <path d="M 795 233 L 791 242 M 807 233 L 811 242" stroke="#1A1020" strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <path d="M 791 225 C 794 219 808 219 811 225 Z" fill="#FFF7E2" />
      {/* The roof and its posts. */}
      <path d="M 730 188 L 800 148 L 870 188" fill="none" stroke="#070B1D" strokeWidth="8" strokeLinejoin="miter" />
      <path d="M 744 180 V 244 M 856 180 V 244" stroke="#070B1D" strokeWidth="6" />

      <path d="M -900 262 C -100 236 420 246 800 241 S 1500 240 2500 256 V 320 H -900 Z" fill="#060A1B" />
    </svg>
  );
}

/**
 * What the star over the logo does when it is pressed: the page goes to
 * night, the star rises from where it was (`origin`) and stands over the
 * stable in Bethlehem, and Luke 2:11 comes up under it. A press anywhere, or
 * Escape, takes it all back the way it came.
 */
export default function StarScene({ origin, onClosed }: { origin: () => DOMRect | null; onClosed: () => void }) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const star = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);
  const [playing, setPlaying] = useState(false);
  const closing = useRef(false);
  const closed = useRef(onClosed);
  closed.current = onClosed;

  const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Puts the star where it is in the logo. */
  const toLogo = () => {
    const el = star.current;
    const from = origin();
    if (!el || !from || still()) return;
    const x = from.left + from.width / 2 - window.innerWidth / 2;
    const y = from.top + from.height * GLYPH_MIDDLE - window.innerHeight * STAR_Y;
    el.style.transform = `translate(${x}px, ${y}px) scale(${from.height / el.offsetHeight})`;
  };

  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    toLogo();
    // Read the layout, so the browser has the star in the logo before it is sent up.
    void el.offsetHeight;
    const frame = requestAnimationFrame(() => {
      if (star.current) star.current.style.transform = "none";
      setShown(true);
    });
    // The page behind must not scroll.
    const hold = (e: Event) => e.preventDefault();
    el.addEventListener("wheel", hold, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("wheel", hold);
    };
    // Once, as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (still()) return;
    const twinkles = [...(dialog.current?.querySelectorAll("[data-twinkle]") ?? [])].map((el, i) =>
      el.animate([{ opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }], {
        duration: 2600 + (i % 5) * 700,
        delay: i * 230,
        iterations: Infinity,
        easing: "ease-in-out",
      }),
    );
    return () => twinkles.forEach((t) => t.cancel());
  }, []);

  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaving.current), []);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setShown(false);
    toLogo();
    leaving.current = setTimeout(() => dialog.current?.close(), CLOSE_MS);
  };

  /** Fades a layer in after `delay`, and out at once. */
  const layer = (delay: number, ms = 1200) => ({
    opacity: shown ? 1 : 0,
    transition: shown ? `opacity ${ms}ms ease-out ${delay}ms` : "opacity 600ms ease-in",
  });

  return (
    <dialog
      ref={dialog}
      aria-label="The star of Bethlehem"
      onClick={close}
      onClose={() => closed.current()}
      onCancel={(e) => {
        e.preventDefault();
        if (playing) setPlaying(false);
        else close();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none cursor-default touch-none overflow-hidden border-0 bg-transparent p-0 font-normal text-[#FFF6DC] backdrop:bg-transparent"
    >
      <div
        className="absolute inset-0"
        style={{ ...layer(0, 900), background: "linear-gradient(to bottom, #040817 0%, #0A1230 45%, #1A2657 78%, #33407A 100%)" }}
      />
      <svg aria-hidden className="absolute inset-0 h-full w-full" style={layer(300)}>
        {SKY.map(({ x, y, r, opacity, twinkles }, i) => (
          <g key={i} opacity={opacity}>
            <circle cx={`${x}%`} cy={`${y}%`} r={r} fill="#fff" {...(twinkles ? { "data-twinkle": "" } : {})} />
          </g>
        ))}
      </svg>      <div className="absolute inset-x-0 bottom-0" style={{ ...layer(500), height: LAND }}>
        <Bethlehem />
      </div>

      {/* The light it sends down on the stable. */}
      <div
        aria-hidden
        className="absolute left-1/2 w-[min(38vw,230px)] -translate-x-1/2 blur-[10px]"
        style={{ ...layer(1500, 1600), top: `${STAR_Y * 100}dvh`, bottom: `calc(${LAND} * 0.2)` }}
      >
        <div
          className="h-full w-full"
          style={{
            clipPath: "polygon(49% 0, 51% 0, 88% 100%, 12% 100%)",
            background: "linear-gradient(to bottom, rgb(255 240 205 / 0.5), rgb(196 196 240 / 0.16) 45%, rgb(255 214 150 / 0.34))",
          }}
        />
      </div>
      <div className="absolute inset-x-0 bottom-0" style={{ ...layer(500), height: LAND }}>
        <Stable />
      </div>
      <div
        aria-hidden
        className="absolute left-1/2 aspect-square w-[min(90vmin,620px)] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          ...layer(1100, 1600),
          top: `${STAR_Y * 100}dvh`,
          background: "radial-gradient(closest-side, rgb(255 243 210 / 0.6), rgb(214 200 220 / 0.2) 22%, rgb(120 145 235 / 0.13) 50%, transparent)",
        }}
      />
      <div
        ref={star}
        data-star
        className="absolute h-[clamp(84px,24vmin,190px)]"
        style={{
          left: "50%",
          top: `${STAR_Y * 100}dvh`,
          transformOrigin: "0 0",
          transition: shown ? "transform 1700ms cubic-bezier(0.45, 0, 0.15, 1)" : `transform ${CLOSE_MS}ms cubic-bezier(0.5, 0, 0.2, 1)`,
        }}
      >
        <StarGlyph className="drop-shadow-[0_0_10px_rgb(255_236_180/0.8)] h-full w-auto max-w-none -translate-x-1/2 -translate-y-[44.4%] text-[#FFF1C4]" />
      </div>

      <figure
        className="absolute inset-x-0 mx-auto max-w-[44rem] px-6 text-center"
        style={{ top: "43dvh", textShadow: "0 1px 14px rgb(4 8 23 / 0.9), 0 0 3px rgb(4 8 23 / 0.7)" }}
      >
        <blockquote className="text-balance font-cinzel text-[clamp(1.05rem,min(5.2vw,4.6dvh),2rem)] leading-snug" style={layer(1900)}>
          For unto you is born this day in the city of David a Saviour, which is Christ the Lord.
        </blockquote>
        <figcaption className="mt-3 text-sm tracking-wide text-[#E8D9AE]" style={layer(2700)}>
          Luke 2:11
        </figcaption>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPlaying(true);
          }}
          onPointerEnter={loadGame}
          onFocus={loadGame}
          className="mt-5 min-h-11 rounded-md border border-[#E8D9AE]/50 bg-[#0A1230]/70 px-5 text-sm font-medium text-[#FFF1C4] hover:bg-[#1A2657] focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
          style={layer(3300)}
        >
          Follow the star with the wise men
        </button>
      </figure>

      <button
        type="button"
        aria-label="Close"
        className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-md text-[#E8D9AE] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
        style={layer(1200)}
      >
        <IoClose size={24} />
      </button>

      {playing && <MagiGame onExit={() => setPlaying(false)} />}
    </dialog>
  );
}
