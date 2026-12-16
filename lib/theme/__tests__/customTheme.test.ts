import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, hexToRgb, hslToRgb } from "@/app/shared/utils/backgroundPalette";
import { JAYDEN_COLORS, customThemeCss, customThemeTokens, parseCustomColors } from "../customTheme";

type Rgb = [number, number, number];

const css = readFileSync(path.resolve(__dirname, "../../../app/globals.css"), "utf8");
const start = css.indexOf(".custom {");
const customBlock = css.slice(start, css.indexOf("\n  }", start));

function rgb(value: string): Rgb {
  const [h, s, l] = value.match(/[\d.]+/g)!.map(Number);
  return hslToRgb({ h, s: s / 100, l: l / 100 });
}

/** A glow stop with its alpha, over the page's near-black ground. */
function glowStops(glow: string, ground: Rgb): Rgb[] {
  return [...glow.matchAll(/hsl\(([^/]+)\/ ([\d.]+)\)/g)].map(([, color, a]) =>
    rgb(color).map((v, i) => v * Number(a) + ground[i] * (1 - Number(a))) as Rgb,
  );
}

// Every hue at washed-out, normal and full strength, from black to white.
const picks: string[] = [];
for (let h = 0; h < 360; h += 15) {
  for (const s of [0, 0.3, 0.7, 1]) {
    for (const l of [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.8, 1]) {
      picks.push("#" + hslToRgb({ h, s, l }).map((v) => v.toString(16).padStart(2, "0")).join(""));
    }
  }
}

describe("custom theme colours", () => {
  it("starts from the colours in globals.css, so the Jayden look needs no override", () => {
    const token = (name: string) => customBlock.match(new RegExp(`${name}: ([^;]+);`))![1];
    expect(hexToRgb(JAYDEN_COLORS.main)).toEqual(rgb(token("--primary")));
    expect(hexToRgb(JAYDEN_COLORS.second)).toEqual(rgb(token("--accent")));
    expect(customThemeCss(JAYDEN_COLORS)).toBeNull();
    expect(customThemeCss({ ...JAYDEN_COLORS, main: "#DF2080" })).toBeNull();
  });

  it("overrides every theme token in globals.css except the ones that keep their meaning", () => {
    const declared = [...customBlock.matchAll(/^\s+(--[\w-]+):/gm)].map((m) => m[1]);
    // Red stays red, and nothing reads the chart tokens.
    const fixed = /^--(destructive|chart-)/;
    const tokens = customThemeTokens(JAYDEN_COLORS);
    expect(declared.filter((name) => !(name in tokens) && !fixed.test(name))).toEqual([]);
  });

  it("keeps text readable whatever is picked", () => {
    const failures: string[] = [];
    const check = (what: string, a: Rgb, b: Rgb, min: number) => {
      const ratio = contrastRatio(a, b);
      if (ratio < min) failures.push(`${what}: ${ratio.toFixed(2)} < ${min}`);
    };
    for (const pick of picks) {
      // Each pick as the main colour and as the second one.
      for (const colors of [
        { main: pick, second: "#2547f4", blend: true },
        { main: "#df2080", second: pick, blend: true },
      ]) {
        const t = customThemeTokens(colors);
        const at = `${colors.main}/${colors.second}`;
        check(`${at} text on a main button`, rgb(t["--primary-foreground"]), rgb(t["--primary"]), 4.5);
        check(`${at} text on the second colour`, rgb(t["--accent-foreground"]), rgb(t["--accent"]), 4.5);
        check(`${at} main colour as text`, rgb(t["--primary"]), rgb(t["--card"]), 3.9);
        check(`${at} links`, rgb(t["--custom-link"]), rgb(t["--card"]), 4.5);
        check(`${at} small grey text`, rgb(t["--muted-foreground"]), rgb(t["--card"]), 4.5);
        for (const stop of glowStops(t["--custom-glow"], rgb(t["--background"]))) {
          check(`${at} body text on the glow`, rgb(t["--foreground"]), stop, 7);
          check(`${at} small grey text on the glow`, rgb(t["--muted-foreground"]), stop, 4.5);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("leaves the second colour out of the glow and the picture when blending is off", () => {
    const on = customThemeTokens({ main: "#2266cc", second: "#ffcc00", blend: true });
    const off = customThemeTokens({ main: "#2266cc", second: "#ffcc00", blend: false });
    const unrelated = customThemeTokens({ main: "#2266cc", second: "#ff0000", blend: false });
    for (const name of ["--custom-glow", "--hero-tint", "--custom-tile", "--custom-floor"]) {
      expect(off[name]).not.toBe(on[name]);
      expect(off[name]).toBe(unrelated[name]);
    }
    // It still colours links and highlights.
    expect(off["--custom-link"]).toBe(on["--custom-link"]);
  });

  it("falls back to the Jayden colours for missing or broken saved data", () => {
    for (const raw of [null, "", "{", "[]", '{"main":"red","second":"#000000"}', '{"main":"#123456"}']) {
      expect(parseCustomColors(raw)).toEqual(JAYDEN_COLORS);
    }
    expect(parseCustomColors('{"main":"#123456","second":"#abcdef","blend":false}')).toEqual({
      main: "#123456",
      second: "#abcdef",
      blend: false,
    });
  });
});
