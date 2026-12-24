import { STAR_EDGE, STAR_HEIGHT, STAR_MIDDLE, STAR_PATHS } from "./star-glyph";

/**
 * The star's flight between the logo and the night sky, drawn on a canvas over
 * everything, one frame at a time. Drawn and not a scaled element: at every
 * size it is a sharp star. The frame it lands in, at either end, is the frame
 * the logo's own star or the scene's comes back, in the same place, size and
 * colour, so nothing is seen to change hands.
 */

export interface Pose {
  /** Its middle, in CSS pixels of the window. */
  x: number;
  y: number;
  height: number;
}

type Rgb = [number, number, number];
/** Its colour in the sky. */
const PALE: Rgb = [255, 241, 196];

const UP_MS = 1600;
const DOWN_MS = 1350;
/** Its glow in the sky: how far it reaches, as a share of the star's height, and its stops (how far out, colour, opacity). */
export const GLOW_REACH = 0.85;
export const GLOW: [number, string, number][] = [[0, "255 236 180", 0.75], [0.35, "255 232 170", 0.28], [0.65, "255 232 170", 0.08], [1, "255 232 170", 0]];

const clamp = (t: number) => Math.min(1, Math.max(0, t));
/** Starts and stops with no speed and no jolt (smootherstep). */
const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

function poseOf(svg: Element): Pose {
  const box = svg.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + (box.height * STAR_MIDDLE) / STAR_HEIGHT, height: box.height };
}

function colourOf(svg: Element): Rgb {
  const [r, g, b] = getComputedStyle(svg).color.match(/[\d.]+/g)!.map(Number);
  return [r, g, b];
}

/** Between the sky (0) and the logo (1): along a curve that leaves the sky level and rises into the logo. */
export function along(sky: Pose, logo: Pose, p: number): Pose {
  const bend = { x: sky.x + (logo.x - sky.x) * 0.6, y: sky.y + Math.abs(logo.x - sky.x) * 0.05 };
  const q = 1 - p;
  return {
    x: q * q * sky.x + 2 * q * p * bend.x + p * p * logo.x,
    y: q * q * sky.y + 2 * q * p * bend.y + p * p * logo.y,
    // By an even factor, not an even amount: it seems to go away steadily.
    height: sky.height * (logo.height / sky.height) ** p,
  };
}

export function createStarFlight(canvas: HTMLCanvasElement, logo: SVGElement, skyStar: HTMLElement, sky: () => Pose) {
  const ctx = canvas.getContext("2d")!;
  const paths = STAR_PATHS.map((d) => new Path2D(d));
  let frame = 0;
  /** Where it was last drawn: 0 in the sky, 1 in the logo. */
  let at = 1;
  let rate = 1;

  const clear = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const draw = () => {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    clear();
    // Measured every time, so it still lands right if the page moves under it.
    const pose = along(sky(), poseOf(logo), at);
    const home = colourOf(logo);
    const tint = clamp((at - 0.35) / 0.65);
    const [r, g, b] = PALE.map((c, i) => Math.round(c + (home[i] - c) * tint));
    ctx.translate(pose.x * ratio, pose.y * ratio);

    // Its glow is all gone by the time it is home.
    const glow = 1 - at;
    if (glow > 0) {
      const reach = pose.height * GLOW_REACH * ratio;
      const light = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
      GLOW.forEach(([out, rgb, a]) => light.addColorStop(out, `rgb(${rgb} / ${a * glow})`));
      ctx.fillStyle = light;
      ctx.fillRect(-reach, -reach, 2 * reach, 2 * reach);
    }
    const unit = (pose.height / STAR_HEIGHT) * ratio;
    ctx.scale(unit, unit);
    const edge = getComputedStyle(logo).stroke;
    if (edge !== "none" && tint > 0) {
      ctx.globalAlpha = tint;
      ctx.strokeStyle = edge;
      ctx.lineWidth = STAR_EDGE;
      ctx.lineJoin = "round";
      paths.forEach((path) => ctx.stroke(path));
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgb(${r} ${g} ${b})`;
    paths.forEach((path) => ctx.fill(path));
  };

  /** Calls `step` with the ms since the start, more of them if hurried, each frame, until it returns false. */
  const run = (step: (ms: number) => boolean) => {
    cancelAnimationFrame(frame);
    rate = 1;
    let ms = 0;
    let last: number | undefined;
    const tick = (now: number) => {
      ms += (now - (last ?? now)) * rate;
      last = now;
      if (step(ms)) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  return {
    /** From the logo up into the sky. */
    up() {
      skyStar.style.visibility = "hidden";
      run((ms) => {
        const t = clamp(ms / UP_MS);
        at = 1 - ease(t);
        logo.style.visibility = "hidden";
        if (t < 1) {
          draw();
          return true;
        }
        clear();
        skyStar.style.visibility = "";
        return false;
      });
    },
    /** Back to the logo from wherever it is, then `landed`. */
    down(landed: () => void) {
      const from = at;
      run((ms) => {
        const t = clamp(ms / DOWN_MS);
        at = from + (1 - from) * ease(t);
        skyStar.style.visibility = "hidden";
        if (t < 1) {
          draw();
          return true;
        }
        clear();
        logo.style.visibility = "";
        landed();
        return false;
      });
    },
    /** The rest of the way, this many times as fast. */
    hurry(times: number) {
      rate = times;
    },
    stop() {
      cancelAnimationFrame(frame);
      logo.style.visibility = "";
    },
  };
}
