import { BUTTE, BUTTE_LIT, PALM, at, camel, circle, dunes, glow, guard, house, line, noise, path, sand, shadow, sky, wiseMan, type Colours, type Ctx, type View } from './draw';
import { GIFTS } from './game';
import { GUARDS, HOME_X, HUDDLE, LIGHT, SEEN_FOR, guardAt, type Home } from './home';

/** Draws the walk home (see home.ts), to the right: back into the east, where the morning is. */

/** The colour `t` of the way from one to the other. */
function blend(from: string, to: string, t: number) {
  const [a, b] = [from, to].map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ')})`;
}
/** The same sand as on the way there, by night and at daybreak. */
const NIGHT_SAND: Colours = ['#6A4E60', '#4C374E', '#2E2140', '#130E24'];
const DAY_SAND: Colours = ['#D49A64', '#A86E50', '#5E3844', '#2A1A2C'];

/** A wise man under his dark cloak: a low mound with two eyes. `up` is how far he has it over him. */
function cloaked(ctx: Ctx, up: number, time: number, n: number) {
  ctx.save();
  ctx.scale(1, 0.35 + 0.65 * up);
  path(ctx, 'M -17 1 C -18 -14 -11 -31 2 -31 C 13 -31 17 -14 17 1 Z', '#141B3E');
  line(ctx, 'M 14 -8 C 12 -20 8 -27 2 -28', 'rgb(214 180 200 / 0.55)', 1.4);
  ctx.restore();
  // They blink, each in his own time.
  if (up > 0.8 && (time + n * 0.9) % 2.7 > 0.14) {
    circle(ctx, 5, -19, 1.5, '#FFF1C4');
    circle(ctx, 11, -19, 1.5, '#FFF1C4');
  }
}

function tent(ctx: Ctx, cloth: string) {
  path(ctx, 'M 0 -62 C 14 -34 34 -12 52 0 H -52 C -34 -12 -14 -34 0 -62 Z', cloth);
  path(ctx, 'M 0 -62 C 4 -34 8 -12 13 0 H -13 C -8 -12 -4 -34 0 -62 Z', '#FFD58A');
  line(ctx, 'M 0 -62 C 14 -34 34 -12 52 0 M 0 -62 C -14 -34 -34 -12 -52 0', 'rgb(255 244 205 / 0.6)', 1.4);
}

export function drawHome(ctx: Ctx, h: Home, view: View, still: boolean) {
  const v = view;
  const x = (there: number) => v.lead + there - h.dist;
  const dawn = Math.min(1, h.dist / HOME_X) ** 1.6;

  sky(ctx, v, h.time, still);
  // Morning comes up over their own country.
  const morning = ctx.createLinearGradient(0, 0, 0, v.ground);
  morning.addColorStop(0, `rgb(60 84 160 / ${0.55 * dawn})`);
  morning.addColorStop(0.6, `rgb(196 130 150 / ${0.6 * dawn})`);
  morning.addColorStop(1, `rgb(255 196 120 / ${0.95 * dawn})`);
  ctx.fillStyle = morning;
  ctx.fillRect(0, 0, v.w, v.ground);
  glow(ctx, v.w * 0.8, v.ground - 30 * dawn, 260, '255 220 150', 0.7 * dawn);

  const near = (from: string, to: string) => blend(from, to, dawn);
  const far = near('#1C1436', '#3A1D38');
  dunes(ctx, v, h.dist * 0.08 + 900, 120, 230, near('#241C46', '#5A3050'), near('#3A2C5C', '#A05A56'));
  ctx.fillStyle = far;
  ctx.fillRect(0, v.ground - 15, v.w, 16);
  for (let i = 0; i < 16; i++) {
    const sx = v.lead + i * 96 + noise(i + 300) * 50 - 120 - h.dist * 0.3;
    if (sx < -140 || sx > v.w + 140) continue;
    if (i < 5) house(ctx, sx, v.ground - 8, 38 + noise(i + 70) * 18, 26 + noise(i + 50) * 26, far, noise(i + 41) > 0.3);
    else
      at(ctx, sx, v.ground - 14, () => {
        const k = 0.8 + noise(i + 30) * 0.6;
        ctx.scale(k, k);
        if (i % 3 === 0) {
          path(ctx, BUTTE, near('#2A2048', '#5A3050'));
          path(ctx, BUTTE_LIT, near('#3E2F5E', '#8A4C52'));
        } else path(ctx, PALM, far);
      });
  }
  dunes(ctx, v, h.dist * 0.5 + 300, 34, 170, near('#1A1536', '#4A2642'), near('#33264F', '#9A5850'));
  sand(ctx, v, h.dist, NIGHT_SAND.map((colour, i) => near(colour, DAY_SAND[i])) as Colours);

  if (x(HOME_X) < v.w + 260) {
    for (const [dx, cloth] of [[150, '#1F7F78'], [250, '#A3262E'], [350, '#6A3E9E']] as const) {
      glow(ctx, x(HOME_X) + dx, v.ground - 16, 80, '255 206 130', 0.45);
      shadow(ctx, x(HOME_X) + dx, v.ground, 56);
      at(ctx, x(HOME_X) + dx, v.ground, () => tent(ctx, cloth));
    }
    shadow(ctx, x(HOME_X) + 64, v.ground, 28);
    at(ctx, x(HOME_X) + 64, v.ground, () => camel(ctx));
  }

  // The light of each lantern on the road, and the beam that throws it.
  const nearSide = v.ground + 12;
  GUARDS.forEach((_, i) => {
    const { x: gx, light } = guardAt(i, h.time);
    if (x(gx) < -160 || x(gx) > v.w + 160) return;
    const spots = h.seen > 0 && h.by === i ? '255 120 90' : '255 214 130';
    const beam = ctx.createLinearGradient(0, v.ground - 34, 0, nearSide);
    beam.addColorStop(0, `rgb(${spots} / 0.5)`);
    beam.addColorStop(1, `rgb(${spots} / 0.16)`);
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x((gx + light) / 2), v.ground - 30);
    ctx.lineTo(x(light) - LIGHT, nearSide);
    ctx.lineTo(x(light) + LIGHT, nearSide);
    ctx.fill();
    ctx.fillStyle = `rgb(${spots} / 0.4)`;
    ctx.beginPath();
    ctx.ellipse(x(light), nearSide, LIGHT, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  GIFTS.forEach((_, i) => {
    const kind = GIFTS[2 - i];
    const mx = v.lead - (2 - i) * HUDDLE;
    shadow(ctx, mx, v.ground, 13);
    at(ctx, mx, v.ground, () => {
      if (h.cloak < 0.6) wiseMan(ctx, kind, h.done || h.seen > 0 ? 0 : h.dist / 7 + i * 1.3, false, 'empty');
      if (h.cloak > 0.05) cloaked(ctx, h.cloak, h.time, i);
    });
  });

  // The guards walk on the near side of the road, before the wise men.
  GUARDS.forEach((_, i) => {
    const { x: gx, way, light } = guardAt(i, h.time);
    if (x(gx) < -60 || x(gx) > v.w + 60) return;
    const saw = h.seen > 0 && h.by === i;
    const lampX = x((gx + light) / 2);
    const lamp = () => {
      ctx.strokeStyle = '#B4262F';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x(gx), nearSide - 31);
      ctx.lineTo(lampX, v.ground - 39);
      ctx.stroke();
      circle(ctx, lampX, v.ground - 39, 2.4, '#C98F62');
      glow(ctx, lampX, v.ground - 28, 30, '255 214 130', 0.9);
      at(ctx, lampX, v.ground - 28, () => {
        path(ctx, 'M -4 -5 H 4 L 5 6 H -5 Z', '#FFE9B0');
        line(ctx, 'M -4 -5 H 4 M -5 6 H 5 M 0 -5 V -10', '#7D5A28', 1.8);
      });
    };
    shadow(ctx, x(gx), nearSide, 14);
    // As he turns about, the lantern swings round behind him.
    if (Math.abs(way) < 0.35) lamp();
    at(ctx, x(gx), nearSide, () => {
      ctx.scale(way > 0 ? -1.08 : 1.08, 1.08);
      guard(ctx, saw ? 0 : gx / 7, false);
    });
    if (Math.abs(way) >= 0.35) lamp();
    if (saw) {
      at(ctx, x(gx), nearSide - 76 - (still ? 0 : Math.sin(((SEEN_FOR - h.seen) / SEEN_FOR) * Math.PI) * 8), () => {
        path(ctx, 'M -3.4 -20 H 3.4 L 2 -5 H -2 Z', '#FF8A6A');
        circle(ctx, 0, 0, 3, '#FF8A6A');
      });
    }
  });
  // Dark for a moment while they slip back to the last quiet spot.
  if (h.seen > 0 && h.seen < 0.45) {
    ctx.fillStyle = `rgb(4 8 23 / ${1 - h.seen / 0.45})`;
    ctx.fillRect(0, 0, v.w, v.h);
  } else if (h.calm > 0.75) {
    ctx.fillStyle = `rgb(4 8 23 / ${(h.calm - 0.75) / 0.45})`;
    ctx.fillRect(0, 0, v.w, v.h);
  }
}
