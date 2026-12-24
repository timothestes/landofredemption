"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { IoClose } from "react-icons/io5";
import { CARD_IMAGE_ASPECT_RATIO, getCardImageUrl } from "@/app/shared/utils/cardImageUrl";
import { FOIL_MARK } from "@/lib/cards/foil";
import { createStarFlight } from "./star-flight";

const loadGame = () => import("./magi/magi-game");
const MagiGame = dynamic(loadGame, { ssr: false });

/** Where the star stands, as a share of the window's height. */
const STAR_Y = 0.23;
/** The strip of land at the bottom, as a share of the window's height. */
const LAND = "34dvh";
/** The night lifts while the star flies home, and is gone before it lands. */
const LIFT_MS = 1000;

/** The star in the sky. */
const inTheSky = () => ({
  x: window.innerWidth / 2,
  y: window.innerHeight * STAR_Y,
  height: Math.min(190, Math.max(84, Math.min(window.innerWidth, window.innerHeight) * 0.24)),
});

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

/** The stable's floor and walls up to its roof: what shows of the painting inside. */
const INSIDE = "M 720 244 V 124 L 800 80 L 880 124 V 244 Z";

/**
 * The stable, in the middle of the same land, and the ground before it. The
 * star's light falls behind it. Inside is the painting on the nativity Son of
 * God card (public/christmas/nativity-art.webp is that part of the card).
 */
function Stable() {
  return (
    <svg {...LAND_BOX} aria-hidden>
      <defs>
        <radialGradient id="stable-light" cx="800" cy="200" r="190" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFD68A" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#F2A64A" stopOpacity="0.16" />
          <stop offset="1" stopColor="#F2A64A" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="stable-glow" cx="806" cy="164" r="92" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFE2A0" stopOpacity="0.75" />
          <stop offset="1" stopColor="#F2A64A" stopOpacity="0.35" />
        </radialGradient>
        <radialGradient id="stable-dusk" cx="800" cy="168" r="112" gradientUnits="userSpaceOnUse">
          <stop offset="0.5" stopColor="#140A0C" stopOpacity="0" />
          <stop offset="1" stopColor="#140A0C" stopOpacity="0.85" />
        </radialGradient>
        <linearGradient id="stable-rafters" x1="0" y1="96" x2="0" y2="128" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2A1712" />
          <stop offset="1" stopColor="#2A1712" stopOpacity="0" />
        </linearGradient>
        <clipPath id="stable-inside">
          <path d={INSIDE} />
        </clipPath>
      </defs>
      <rect x="600" y="0" width="400" height="310" fill="url(#stable-light)" />

      <g clipPath="url(#stable-inside)">
        <path d={INSIDE} fill="#2A1712" />
        <image href="/christmas/nativity-art.webp" x="718" y="96" width="164" height="152" preserveAspectRatio="xMidYMid slice" />
        <path d={INSIDE} fill="url(#stable-rafters)" />
        <path d={INSIDE} fill="url(#stable-glow)" style={{ mixBlendMode: "soft-light" }} />
        <path d={INSIDE} fill="url(#stable-dusk)" />
      </g>
      {/* The roof and its posts. */}
      <path d="M 700 131 L 800 76 L 900 131" fill="none" stroke="#070B1D" strokeWidth="9" />
      <path d="M 720 118 V 246 M 880 118 V 246" stroke="#070B1D" strokeWidth="7" />

      <path d="M -900 262 C -100 236 420 246 800 241 S 1500 240 2500 256 V 320 H -900 Z" fill="#060A1B" />
    </svg>
  );
}

/** The two promos the scene is painted with. Each comes out of its place in the scene: the star, or the stable. */
const CARDS = {
  star: { alt: "Star of Bethlehem, the promo card", src: getCardImageUrl(`FR-Star-of-Bethlehem-foil${FOIL_MARK}`), from: "-50dvh * 0.54" },
  stable: { alt: "Son of God, the 2026 nativity promo card", src: getCardImageUrl(`Son-of-God-Nativity-1st-Place${FOIL_MARK}`), from: "50dvh * 0.64" },
};
type CardKey = keyof typeof CARDS;

/**
 * What the star over the logo does when it is pressed: the page goes to
 * night, the star rises from its place in the logo (`logoStar`) and stands over the
 * stable in Bethlehem, and Luke 2:11 comes up under it. It arrives as the star
 * painted on the Star of Bethlehem promo (public/christmas/star-art.webp is that
 * art without the card, on black). A press on the star, or on the stable,
 * brings out the promo itself. A press anywhere else, or Escape, puts a card
 * back, and then takes it all back the way it came.
 */
export default function StarScene({ logoStar, onClosed }: { logoStar: () => SVGElement; onClosed: () => void }) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const flight = useRef<ReturnType<typeof createStarFlight> | null>(null);
  const [shown, setShown] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [card, setCard] = useState<CardKey | null>(null);
  const [leaving, setLeaving] = useState(false);
  const closing = useRef(false);
  const closed = useRef(onClosed);
  closed.current = onClosed;

  const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    // Read the layout, so the browser has the scene unlit before it is lit.
    void el.offsetHeight;
    const frame = requestAnimationFrame(() => setShown(true));
    if (!still()) {
      flight.current = createStarFlight(canvas.current!, logoStar(), inTheSky);
      flight.current.up();
    }
    // The page behind must not scroll.
    const hold = (e: Event) => e.preventDefault();
    el.addEventListener("wheel", hold, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      flight.current?.stop();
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

  const lifting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(lifting.current), []);
  const close = () => {
    if (closing.current) return;
    if (card) {
      setCard(null);
      return;
    }
    closing.current = true;
    setLeaving(true);
    const done = () => dialog.current?.close();
    if (flight.current) flight.current.down(done);
    else lifting.current = setTimeout(done, LIFT_MS);
  };

  const bringOut = (key: CardKey) => (e: React.MouseEvent) => {
    if (closing.current || card) return;
    e.stopPropagation();
    setCard(key);
  };

  /** Fades a layer in after `delay`. They all go out together, with the box they are in. */
  const layer = (delay: number, ms = 1200) => ({
    opacity: shown ? 1 : 0,
    transition: `opacity ${ms}ms ease-out ${delay}ms`,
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
        className="absolute inset-0 will-change-[opacity]"
        style={{ opacity: leaving ? 0 : 1, transition: `opacity ${LIFT_MS}ms cubic-bezier(0.45, 0, 0.55, 1)` }}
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
        </svg>
        <div className="absolute inset-x-0 bottom-0" style={{ ...layer(500), height: LAND }}>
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
              background: "linear-gradient(to bottom, rgb(214 214 255 / 0), rgb(206 206 250 / 0.2) 40%, rgb(255 214 150 / 0.34))",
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
            background: "radial-gradient(closest-side, rgb(120 145 235 / 0.2), rgb(120 145 235 / 0.1) 50%, transparent)",
          }}
        />
        <img
          src="/christmas/star-art.webp"
          alt=""
          draggable={false}
          className="pointer-events-none absolute left-1/2 w-[92dvh] max-w-none -translate-x-1/2 -translate-y-[32.26%] mix-blend-screen"
          style={{ ...layer(1250, 1100), top: `${STAR_Y * 100}dvh` }}
        />
        <button
          type="button"
          aria-label="Star of Bethlehem card"
          onClick={bringOut("star")}
          className="absolute left-1/2 aspect-square w-[clamp(96px,26dvh,240px)] -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
          style={{ top: `${STAR_Y * 100}dvh` }}
        />
        <button
          type="button"
          aria-label="Son of God card"
          onClick={bringOut("stable")}
          className="absolute left-1/2 aspect-square h-[21dvh] -translate-x-1/2 cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
          style={{ bottom: `calc(${LAND} * 0.19)` }}
        />

        <figure
          className="pointer-events-none absolute inset-x-0 mx-auto max-w-[44rem] px-6 text-center"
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
              if (closing.current || card) return;
              e.stopPropagation();
              setPlaying(true);
            }}
            onPointerEnter={loadGame}
            onFocus={loadGame}
            className="pointer-events-auto mt-4 min-h-11 [@media(max-height:500px)]:fixed [@media(max-height:500px)]:bottom-5 [@media(max-height:500px)]:right-5 rounded-md border border-[#E8D9AE]/50 bg-[#0A1230]/70 px-5 text-sm font-medium text-[#FFF1C4] hover:bg-[#1A2657] focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
            style={layer(3300)}
          >
            Follow the star with the wise men
          </button>
        </figure>

        <p className="pointer-events-none absolute inset-x-0 bottom-[calc(1.6dvh+env(safe-area-inset-bottom))] text-center text-xs text-[#E8D9AE]/70" style={layer(4200)}>
          Touch the star, or the stable.
        </p>

        {/* The rest of the scene dims behind a card. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[#040817] transition-opacity duration-500"
          style={{ opacity: card ? 0.72 : 0 }}
        />
        {(Object.keys(CARDS) as CardKey[]).map((key) => {
          const out = card === key;
          return (
            <img
              key={key}
              src={CARDS[key].src}
              alt={CARDS[key].alt}
              aria-hidden={!out}
              draggable={false}
              data-card-out={out}
              className="pointer-events-none absolute left-1/2 top-1/2 h-[min(74dvh,120vw,560px)] w-auto max-w-none rounded-[4.5%/3.2%] motion-reduce:!transform-none"
              style={{
                aspectRatio: CARD_IMAGE_ASPECT_RATIO,
                opacity: out ? 1 : 0,
                // It comes out of the light as light, and cools into a card.
                filter: out ? "brightness(1) blur(0px)" : "brightness(3.2) blur(6px)",
                boxShadow: "0 0 70px 8px rgb(255 226 160 / 0.35), 0 18px 50px rgb(0 0 0 / 0.6)",
                translate: "-50% -50%",
                transform: out ? "none" : `translateY(calc(${CARDS[key].from})) scale(0.12)`,
                transition: out
                  ? "transform 900ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 350ms ease-out, filter 1000ms ease-out"
                  : "transform 550ms cubic-bezier(0.5, 0, 0.8, 0.4), opacity 250ms ease-in 300ms, filter 500ms ease-in",
              }}
            />
          );
        })}

        <button
          type="button"
          aria-label="Close"
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-md text-[#E8D9AE] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
          style={layer(1200)}
        >
          <IoClose size={24} />
        </button>
      </div>
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
      {playing && <MagiGame onExit={() => setPlaying(false)} />}
    </dialog>
  );
}
