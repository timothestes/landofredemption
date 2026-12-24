import { STAR_EDGE, STAR_HEIGHT, STAR_MIDDLE, STAR_PATHS } from "./star-glyph";

/**
 * The star's flight between the logo and the night sky, drawn on a canvas over
 * everything, one frame at a time. Drawn and not a scaled element: at every
 * size it is a sharp star, and the frame it lands in is the frame the logo's
 * own star comes back, in the same place, size and colour, so nothing is seen
 * to change hands.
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
/** In the sky it gives way to the painted star, which has begun to show by then. */
const HAND_OVER_MS = 800;
const DOWN_MS = 1350;
/** Going back, it first gathers out of the painted star. */
const GATHER_MS = 260;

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

export function createStarFlight(canvas: HTMLCanvasElement, logo: SVGElement, sky: () => Pose) {
  const ctx = canvas.getContext("2d")!;
  const paths = STAR_PATHS.map((d) => new Path2D(d));
  let frame = 0;
  /** Where it was last drawn: 0 in the sky, 1 in the logo; and how solid. */
  let at = 1;
  let solid = 1;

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
    if (solid <= 0) return;
    // Measured every time, so it still lands right if the page moves under it.
    const pose = along(sky(), poseOf(logo), at);
    const home = colourOf(logo);
    const tint = clamp((at - 0.35) / 0.65);
    const [r, g, b] = PALE.map((c, i) => Math.round(c + (home[i] - c) * tint));
    ctx.translate(pose.x * ratio, pose.y * ratio);

    // Its glow is all gone by the time it is home.
    const glow = (1 - at) * solid;
    if (glow > 0) {
      const reach = pose.height * 0.85 * ratio;
      const light = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
      light.addColorStop(0, `rgb(255 236 180 / ${0.75 * glow})`);
      light.addColorStop(0.35, `rgb(255 232 170 / ${0.28 * glow})`);
      light.addColorStop(1, "rgb(255 232 170 / 0)");
      ctx.fillStyle = light;
      ctx.fillRect(-reach, -reach, 2 * reach, 2 * reach);
    }
    const unit = (pose.height / STAR_HEIGHT) * ratio;
    ctx.scale(unit, unit);
    const edge = getComputedStyle(logo).stroke;
    if (edge !== "none" && tint > 0) {
      ctx.globalAlpha = solid * tint;
      ctx.strokeStyle = edge;
      ctx.lineWidth = STAR_EDGE;
      ctx.lineJoin = "round";
      paths.forEach((path) => ctx.stroke(path));
    }
    ctx.globalAlpha = solid;
    ctx.fillStyle = `rgb(${r} ${g} ${b})`;
    paths.forEach((path) => ctx.fill(path));
    ctx.globalAlpha = 1;
  };

  /** Calls `step` with the ms since the start, each frame, until it returns false. */
  const run = (step: (ms: number) => boolean) => {
    cancelAnimationFrame(frame);
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now;
      if (step(now - start)) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  return {
    /** From the logo up into the sky, where it fades for the painted star. */
    up() {
      run((ms) => {
        at = 1 - ease(clamp(ms / UP_MS));
        solid = 1 - ease(clamp((ms - UP_MS + 150) / HAND_OVER_MS));
        draw();
        logo.style.visibility = "hidden";
        return ms < UP_MS + HAND_OVER_MS;
      });
    },
    /** Back to the logo from wherever it is, then `landed`. */
    down(landed: () => void) {
      const from = { at, solid };
      run((ms) => {
        const t = clamp(ms / DOWN_MS);
        at = from.at + (1 - from.at) * ease(t);
        solid = from.solid + (1 - from.solid) * ease(clamp(ms / GATHER_MS));
        if (t < 1) {
          draw();
          return true;
        }
        // One frame: this star goes and the logo's own is there.
        clear();
        logo.style.visibility = "";
        landed();
        return false;
      });
    },
    stop() {
      cancelAnimationFrame(frame);
      logo.style.visibility = "";
    },
  };
}
