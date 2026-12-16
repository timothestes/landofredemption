import {
  contrastRatio,
  hexToRgb,
  hslToRgb,
  rgbToHsl,
  type Hsl,
} from "@/app/shared/utils/backgroundPalette";

/**
 * The Custom theme: a dark theme built from two colours the visitor picks.
 * Pure and DOM-free; `customThemeStore.ts` does the saving and applying.
 *
 * The starting colours are the Jayden theme, and its hand-tuned tokens live in
 * the `.custom` block of app/globals.css. Any other pick overrides that block
 * with the CSS from `customThemeCss`, so a token added there must be added here.
 */
export interface CustomColors {
  main: string;
  second: string;
  /** The glow runs from main to second. Off: the glow is the main colour alone. */
  blend: boolean;
}

export const JAYDEN_COLORS: CustomColors = { main: "#df2080", second: "#2547f4", blend: true };

export const CUSTOM_THEME_KEY = "custom-theme";
export const CUSTOM_THEME_STYLE_ID = "custom-theme-colors";

const HEX = /^#[0-9a-f]{6}$/i;

/** Saved colours from localStorage, or the Jayden colours for anything malformed. */
export function parseCustomColors(raw: string | null): CustomColors {
  try {
    const saved = JSON.parse(raw ?? "null");
    if (HEX.test(saved?.main) && HEX.test(saved?.second)) {
      return { main: saved.main, second: saved.second, blend: saved.blend !== false };
    }
  } catch {
    // Fall through to the starting colours.
  }
  return JAYDEN_COLORS;
}

export function isJaydenColors(c: CustomColors): boolean {
  return (
    c.main.toLowerCase() === JAYDEN_COLORS.main &&
    c.second.toLowerCase() === JAYDEN_COLORS.second &&
    c.blend === JAYDEN_COLORS.blend
  );
}

const WHITE: Hsl = { h: 0, s: 0, l: 1 };
const BLACK: Hsl = { h: 0, s: 0, l: 0 };

const contrast = (a: Hsl, b: Hsl) => contrastRatio(hslToRgb(a), hslToRgb(b));

/** `c` lightened until it stands out from `ground` by `min`. */
function lift(c: Hsl, ground: Hsl, min: number): Hsl {
  let { l } = c;
  while (l < 1 && contrast({ ...c, l }, ground) < min) l = Math.min(1, l + 0.01);
  return { ...c, l };
}

/** `c` darkened until pale text reads on it, for the glow behind the page. */
function dim(c: Hsl): Hsl {
  let l = Math.min(c.l, 0.35);
  const s = Math.min(c.s, 0.85);
  while (l > 0 && contrast({ h: c.h, s, l }, BLACK) > 2.6) l = Math.max(0, l - 0.01);
  return { h: c.h, s, l };
}

/** Button text on `c`: white when it reads, otherwise near-black in the same hue. */
function textOn(c: Hsl): Hsl {
  return contrast(WHITE, c) >= 4.5 ? WHITE : { h: c.h, s: 0.3, l: 0.01 };
}

/** The `H S% L%` triple the Tailwind tokens take. */
function triple({ h, s, l }: Hsl): string {
  return `${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%`;
}

function alpha(c: Hsl, a: number): string {
  return `hsl(${triple(c)} / ${a})`;
}

/** The tokens that replace the `.custom` block's for this pick. */
export function customThemeTokens({ main: mainHex, second: secondHex, blend }: CustomColors): Record<string, string> {
  const main = rgbToHsl(...hexToRgb(mainHex));
  const second = rgbToHsl(...hexToRgb(secondHex));

  // A neutral in `from`'s hue. A grey pick gives grey neutrals.
  const neutral = (from: Hsl, s: number, l: number): Hsl => ({ h: from.h, s: s * Math.min(1, from.s / 0.5), l });

  const card = neutral(main, 0.25, 0.08);
  const border = neutral(main, 0.35, 0.23);
  const text = neutral(main, 0.15, 0.93);
  // 4:1 rather than 4.5:1: lifting any further puts white text on the button
  // under 4.5:1, and the Jayden pink itself sits at 4.1:1 on its card.
  const primary = lift(main, card, 4);
  const accent = lift(second, card, 2);
  const link = lift(second, card, 5.5);

  // The far end of every gradient. Unblended, both ends are the main colour.
  const end = blend ? second : main;
  const glow = dim(main);
  const glowEnd = dim(end);
  const art = { ...main, s: Math.min(main.s, 0.85), l: 0.68 };
  const artEnd = { ...end, s: Math.min(end.s, 0.85), l: 0.68 };
  const ramp = (from: string, to: string) => `linear-gradient(135deg, ${from}, ${to})`;

  return {
    "--background": triple(neutral(main, 0.2, 0.04)),
    "--foreground": triple(text),
    "--card": triple(card),
    "--card-foreground": triple(text),
    "--popover": triple(card),
    "--popover-foreground": triple(text),
    "--primary": triple(primary),
    "--primary-foreground": triple(textOn(primary)),
    "--secondary": triple(neutral(second, 0.5, 0.2)),
    "--secondary-foreground": triple(text),
    "--muted": triple(neutral(main, 0.2, 0.15)),
    "--muted-foreground": triple(neutral(main, 0.12, 0.67)),
    "--accent": triple(accent),
    "--accent-foreground": triple(textOn(accent)),
    "--border": triple(border),
    "--input": triple(border),
    "--ring": triple(primary),
    "--dialog-bg": triple(neutral(main, 0.25, 0.07)),
    "--dialog-header-bg": triple(neutral(main, 0.3, 0.1)),
    "--dialog-border": triple(border),
    "--dialog-header-accent": triple(primary),

    "--custom-link": triple(link),
    "--custom-gradient": ramp(alpha(primary, 1), alpha(blend ? link : primary, 1)),
    "--custom-gradient-subtle": ramp(alpha(primary, 0.05), alpha(lift(end, card, 2), 0.05)),
    "--custom-tile": ramp(alpha(glow, 0.2), alpha(glowEnd, 0.2)),
    "--custom-soft-bg": alpha(accent, 0.15),
    "--custom-soft-bg-hover": alpha(accent, 0.25),
    "--custom-soft-border": alpha(accent, 0.4),
    "--custom-soft-text": alpha(link, 1),

    "--custom-plate-filter": "brightness(0.7) contrast(1.15) grayscale(1)",
    "--custom-glow": `linear-gradient(135deg, ${alpha(glow, 0.7)} 0%, ${alpha(glow, 0.55)} 35%, ${alpha(glowEnd, 0.45)} 60%, ${alpha(glowEnd, 0.7)} 100%)`,
    "--custom-depth": "none",
    "--custom-floor": triple(neutral(end, 0.4, 0.05)),

    "--hero-art": 'url("/brand/hero-art-gray.webp")',
    // The face sits 40% along. Halfway between opposite colours is grey, so the
    // main colour holds until past it.
    "--hero-tint": `linear-gradient(135deg, ${alpha(art, 1)} 45%, ${alpha(artEnd, 1)} 80%)`,
  };
}

/** The override stylesheet for this pick, or null when globals.css already has it. */
export function customThemeCss(colors: CustomColors): string | null {
  if (isJaydenColors(colors)) return null;
  const body = Object.entries(customThemeTokens(colors))
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
  // `html.custom` outranks the `.custom` block wherever the two land in the head.
  return `html.custom{${body}}`;
}

/**
 * Runs before the first paint (app/layout.tsx), ahead of next-themes' own script:
 * moves people off the old `jayden` name, then puts the saved override in place.
 * The stylesheet is saved next to the colours so this needs no colour math.
 */
export const CUSTOM_THEME_SCRIPT = `(function(){try{var s=localStorage;if(s.getItem("theme")==="jayden")s.setItem("theme","custom");var c=JSON.parse(s.getItem("${CUSTOM_THEME_KEY}")||"null");if(c&&c.css){var e=document.createElement("style");e.id="${CUSTOM_THEME_STYLE_ID}";e.textContent=c.css;document.head.appendChild(e)}}catch(e){}})()`;
