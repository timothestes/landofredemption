"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IoClose } from "react-icons/io5";
import { CARD_IMAGE_ASPECT_RATIO, getCardImageUrl } from "@/app/shared/utils/cardImageUrl";
import { FOIL_MARK } from "@/lib/cards/foil";
import { GLOW, GLOW_REACH, createStarFlight } from "./star-flight";
import StarGlyph, { STAR_HEIGHT, STAR_MIDDLE } from "./star-glyph";

const loadGame = () => import("./magi/magi-game");

/** Where the star stands, as a share of the window's height. */
const STAR_Y = 0.23;
/** The strip of land at the bottom, as a share of the window's height. */
const LAND = "34dvh";
/** The night lifts while the star flies home, and is gone before it lands. */
const LIFT_MS = 1000;
/** Until the verse has come up, a press anywhere, or a key, has the rest of the scene come up this many times as fast. */
const OPENING_MS = 3900;
const HURRY = 10;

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

const CARD = getCardImageUrl(`FR-Star-of-Bethlehem-foil${FOIL_MARK}`);

/**
 * What the star over the logo does when it is pressed: the page goes to
 * night, the star rises from its place in the logo (`logoStar`) and stands over the
 * stable in Bethlehem, and Luke 2:11 comes up under it. The way into the game is
 * there almost at once, and a press or a key hurries the rest. A press on the star
 * brings out the Star of Bethlehem promo. A press anywhere else, or Escape,
 * puts the card back, and then takes it all back the way it came.
 */
export default function StarScene({ logoStar, onClosed }: { logoStar: () => SVGElement; onClosed: () => void }) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const star = useRef<HTMLDivElement | null>(null);
  const flight = useRef<ReturnType<typeof createStarFlight> | null>(null);
  const [shown, setShown] = useState(false);
  const [playing, setPlaying] = useState(false);
  /** Held here and not in next/dynamic, which would show it a third of a second after the press even when it has come. */
  const [Game, setGame] = useState<Awaited<ReturnType<typeof loadGame>>["default"] | null>(null);
  const [card, setCard] = useState(false);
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
      flight.current = createStarFlight(canvas.current!, logoStar(), star.current!, inTheSky);
      flight.current.up();
    }
    // The page behind must not scroll.
    const hold = (e: Event) => e.preventDefault();
    el.addEventListener("wheel", hold, { passive: false });
    // Taps and holds are for the scene and the game. A phone would otherwise select what it can find, down to the page behind.
    el.addEventListener("contextmenu", hold);
    const { style } = document.documentElement;
    const plain = ["user-select", "-webkit-user-select", "-webkit-touch-callout", "-webkit-tap-highlight-color"].map((key) => [key, style.getPropertyValue(key)] as const);
    for (const [key] of plain) style.setProperty(key, key.endsWith("color") ? "transparent" : "none");
    window.getSelection()?.removeAllRanges();
    return () => {
      cancelAnimationFrame(frame);
      flight.current?.stop();
      el.removeEventListener("wheel", hold);
      el.removeEventListener("contextmenu", hold);
      for (const [key, was] of plain) style.setProperty(key, was);
    };
    // Once, as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Nothing goes on out of sight behind the game, which needs the time.
    if (still() || playing) return;
    const twinkles = [...(dialog.current?.querySelectorAll("[data-twinkle]") ?? [])].map((el, i) =>
      el.animate([{ opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }], {
        duration: 2600 + (i % 5) * 700,
        delay: i * 230,
        iterations: Infinity,
        easing: "ease-in-out",
      }),
    );
    return () => twinkles.forEach((t) => t.cancel());
  }, [playing]);

  const opening = useRef(true);
  const hurry = () => {
    opening.current = false;
    flight.current?.hurry(HURRY);
    // The layers still to fade in. A new delay in their style would not reach a transition that has begun.
    for (const fade of dialog.current?.getAnimations({ subtree: true }) ?? []) if (fade instanceof CSSTransition) fade.updatePlaybackRate(HURRY);
  };
  useEffect(() => {
    // So that the game opens at once when it is asked for.
    void loadGame().then((game) => setGame(() => game.default));
    const opened = setTimeout(() => (opening.current = false), OPENING_MS);
    // Escape closes the scene, and a key on a button presses it.
    const down = (e: KeyboardEvent) => opening.current && !["Escape", "Enter", " "].includes(e.key) && hurry();
    window.addEventListener("keydown", down);
    return () => {
      clearTimeout(opened);
      window.removeEventListener("keydown", down);
    };
  }, []);

  const lifting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(lifting.current), []);
  const close = () => {
    if (closing.current) return;
    if (card) {
      setCard(false);
      return;
    }
    closing.current = true;
    setLeaving(true);
    const done = () => dialog.current?.close();
    if (flight.current) flight.current.down(done);
    else lifting.current = setTimeout(done, LIFT_MS);
  };

  const bringOut = (e: React.MouseEvent) => {
    // While the scene comes up this hurries it, like a press anywhere else.
    if (closing.current || card || opening.current) return;
    e.stopPropagation();
    setCard(true);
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
      onClick={() => (opening.current ? hurry() : close())}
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
        style={{
          opacity: leaving ? 0 : 1,
          // Once the game has faded in over it.
          visibility: playing && Game ? "hidden" : "visible",
          transition: `opacity ${LIFT_MS}ms cubic-bezier(0.45, 0, 0.55, 1), visibility 0s ${playing ? 600 : 0}ms`,
        }}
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
            background: "radial-gradient(closest-side, rgb(255 243 210 / 0.35), rgb(214 200 220 / 0.2) 22%, rgb(120 145 235 / 0.13) 50%, transparent)",
          }}
        />
        {/* The star, where the flight sets it down. */}
        <div
          ref={star}
          aria-hidden
          className="pointer-events-none absolute left-1/2 h-[clamp(84px,24vmin,190px)]"
          style={{ ...layer(0, 900), top: `${STAR_Y * 100}dvh` }}
        >
          <div
            className="absolute left-0 top-0 aspect-square -translate-x-1/2 -translate-y-1/2"
            style={{ height: `${GLOW_REACH * 200}%`, background: `radial-gradient(closest-side, ${GLOW.map(([at, rgb, a]) => `rgb(${rgb} / ${a}) ${at * 100}%`).join(", ")})` }}
          />
          <div className="absolute left-0 top-0 h-full" style={{ transform: `translate(-50%, ${(-100 * STAR_MIDDLE) / STAR_HEIGHT}%)` }}>
            <StarGlyph className="h-full w-auto max-w-none text-[#FFF1C4]" />
          </div>
        </div>
        <button
          type="button"
          aria-label="Star of Bethlehem card"
          onClick={bringOut}
          className="absolute left-1/2 aspect-square w-[clamp(96px,26dvh,240px)] -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
          style={{ top: `${STAR_Y * 100}dvh` }}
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
            className="pointer-events-auto mt-4 min-h-11 [@media(max-height:500px)]:fixed [@media(max-height:500px)]:bottom-5 [@media(max-height:500px)]:right-5 rounded-md border border-[#E8D9AE]/50 bg-[#0A1230]/70 px-5 text-sm font-medium text-[#FFF1C4] hover:bg-[#1A2657] focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
            style={layer(250, 350)}
          >
            Help the wise men follow the star
          </button>
        </figure>

        <p className="pointer-events-none absolute inset-x-0 bottom-[calc(1.6dvh+env(safe-area-inset-bottom))] text-center text-xs text-[#E8D9AE]/70" style={layer(4200)}>
          Touch the star.
        </p>

        {/* The rest of the scene dims behind the card. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[#040817] transition-opacity duration-500"
          style={{ opacity: card ? 0.72 : 0 }}
        />
        <img
          src={CARD}
          alt="Star of Bethlehem, the promo card"
          aria-hidden={!card}
          draggable={false}
          data-card-out={card}
          className="pointer-events-none absolute left-1/2 top-1/2 h-[min(74dvh,120vw,560px)] w-auto max-w-none rounded-[4.5%/3.2%] motion-reduce:!transform-none"
          style={{
            aspectRatio: CARD_IMAGE_ASPECT_RATIO,
            opacity: card ? 1 : 0,
            // It comes out of the light as light, and cools into a card.
            filter: card ? "brightness(1) blur(0px)" : "brightness(3.2) blur(6px)",
            boxShadow: "0 0 70px 8px rgb(255 226 160 / 0.35), 0 18px 50px rgb(0 0 0 / 0.6)",
            translate: "-50% -50%",
            transform: card ? "none" : "translateY(calc(-50dvh * 0.54)) scale(0.12)",
            transition: card
              ? "transform 900ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 350ms ease-out, filter 1000ms ease-out"
              : "transform 550ms cubic-bezier(0.5, 0, 0.8, 0.4), opacity 250ms ease-in 300ms, filter 500ms ease-in",
          }}
        />

        <button
          type="button"
          aria-label="Close"
          onClick={(e) => {
            e.stopPropagation();
            close();
          }}
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-md text-[#E8D9AE] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
          style={layer(250, 350)}
        >
          <IoClose size={24} />
        </button>
      </div>
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
      {playing && Game && <Game onExit={() => setPlaying(false)} />}
    </dialog>
  );
}
