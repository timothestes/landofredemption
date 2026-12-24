import { PALM, at, circle, glow, guard, hills, house, line, noise, path, road, sky, wiseMan, type Ctx, type View } from './draw';
import { GIFTS } from './game';
import { GUARDS, HOME_X, HUDDLE, LIGHT, SEEN_FOR, guardAt, type Home } from './home';

/**
 * Draws the walk home (see home.ts). They set out to the right in game units,
 * and the whole picture is turned over, so that they go back the way they came.
 */

/** A wise man under his dark cloak: a low mound with two eyes. `up` is how far he has it over him. */
function cloaked(ctx: Ctx, up: number, time: number, n: number) {
  ctx.save();
  ctx.scale(1, 0.35 + 0.65 * up);
  path(ctx, 'M -17 1 C -18 -14 -11 -31 2 -31 C 13 -31 17 -14 17 1 Z', '#141B3E');
  line(ctx, 'M -12 -8 C -10 -20 -5 -27 2 -28', 'rgb(150 165 230 / 0.55)', 1.4);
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

function camel(ctx: Ctx) {
  ctx.strokeStyle = '#8A6242';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const x of [-17, -11, 12, 18]) {
    ctx.beginPath();
    ctx.moveTo(x, -26);
    ctx.lineTo(x, -1);
    ctx.stroke();
  }
  path(ctx, 'M -23 -27 C -24 -40 -12 -39 -8 -46 C -3 -55 5 -54 8 -45 C 12 -38 20 -40 24 -34 C 30 -34 31 -48 33 -56 C 35 -62 46 -61 48 -56 C 48 -52 42 -52 39 -52 C 38 -38 36 -26 22 -23 C 8 -20 -16 -20 -23 -27 Z', '#A87A52');
  path(ctx, 'M -12 -41 C -6 -50 8 -50 13 -41 L 10 -28 H -9 Z', '#A3262E');
  circle(ctx, 40, -57, 1.1, '#1A1020');
}

export function drawHome(ctx: Ctx, h: Home, view: View, still: boolean) {
  const v = view;
  const x = (there: number) => v.lead + there - h.dist;
  const dawn = Math.min(1, h.dist / HOME_X) ** 1.6;

  ctx.save();
  ctx.translate(v.w, 0);
  ctx.scale(-1, 1);

  sky(ctx, v, h.time, still);
  // Morning comes up over their own country.
  const morning = ctx.createLinearGradient(0, 0, 0, v.ground);
  morning.addColorStop(0, `rgb(60 84 160 / ${0.55 * dawn})`);
  morning.addColorStop(0.6, `rgb(196 130 150 / ${0.6 * dawn})`);
  morning.addColorStop(1, `rgb(255 196 120 / ${0.95 * dawn})`);
  ctx.fillStyle = morning;
  ctx.fillRect(0, 0, v.w, v.ground);
  glow(ctx, v.w * 0.8, v.ground - 30 * dawn, 260, '255 220 150', 0.7 * dawn);

  hills(ctx, v, h.dist * 0.08 + 900, 74, 150, '#18214C');
  for (let i = 0; i < 16; i++) {
    const sx = v.lead + i * 96 + noise(i + 300) * 50 - 120 - h.dist * 0.3;
    if (sx < -120 || sx > v.w + 120) continue;
    if (i < 5) house(ctx, sx, v.ground - 14, 38 + noise(i + 70) * 18, 26 + noise(i + 50) * 26, '#111A40', noise(i + 41) > 0.5);
    else
      at(ctx, sx, v.ground - 18, () => {
        const k = 0.8 + noise(i + 30) * 0.6;
        ctx.scale(k, k);
        path(ctx, PALM, '#111A40');
      });
  }
  hills(ctx, v, h.dist * 0.55 + 300, 13, 90, '#0D1433');
  road(ctx, v, h.dist);

  if (x(HOME_X) < v.w + 260) {
    for (const [dx, cloth] of [[150, '#1F7F78'], [250, '#A3262E'], [350, '#6A3E9E']] as const) {
      glow(ctx, x(HOME_X) + dx, v.ground - 16, 80, '255 206 130', 0.45);
      at(ctx, x(HOME_X) + dx, v.ground, () => tent(ctx, cloth));
    }
    at(ctx, x(HOME_X) + 64, v.ground, () => camel(ctx));
  }

  // The light of each lantern on the road, and the beam that throws it.
  const near = v.ground + 12;
  GUARDS.forEach((_, i) => {
    const { x: gx, light } = guardAt(i, h.time);
    if (x(gx) < -160 || x(gx) > v.w + 160) return;
    const spots = h.seen > 0 && h.by === i ? '255 120 90' : '255 214 130';
    const beam = ctx.createLinearGradient(0, v.ground - 34, 0, near);
    beam.addColorStop(0, `rgb(${spots} / 0.5)`);
    beam.addColorStop(1, `rgb(${spots} / 0.16)`);
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x((gx + light) / 2), v.ground - 30);
    ctx.lineTo(x(light) - LIGHT, near);
    ctx.lineTo(x(light) + LIGHT, near);
    ctx.fill();
    ctx.fillStyle = `rgb(${spots} / 0.4)`;
    ctx.beginPath();
    ctx.ellipse(x(light), near, LIGHT, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  GIFTS.forEach((_, i) => {
    const kind = GIFTS[2 - i];
    const mx = v.lead - (2 - i) * HUDDLE;
    ctx.fillStyle = 'rgb(3 6 18 / 0.45)';
    ctx.beginPath();
    ctx.ellipse(mx, v.ground + 2, 13, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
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
    at(ctx, x(gx), near, () => {
      ctx.scale(way > 0 ? -1.08 : 1.08, 1.08);
      guard(ctx, saw ? 0 : gx / 7);
    });
    const lampX = x((gx + light) / 2);
    glow(ctx, lampX, v.ground - 28, 30, '255 214 130', 0.9);
    at(ctx, lampX, v.ground - 28, () => {
      path(ctx, 'M -4 -5 H 4 L 5 6 H -5 Z', '#FFE9B0');
      line(ctx, 'M -4 -5 H 4 M -5 6 H 5 M 0 -5 V -10', '#7D5A28', 1.8);
    });
    if (saw) {
      at(ctx, x(gx), near - 76 - (still ? 0 : Math.sin(((SEEN_FOR - h.seen) / SEEN_FOR) * Math.PI) * 8), () => {
        path(ctx, 'M -3.4 -20 H 3.4 L 2 -5 H -2 Z', '#FF8A6A');
        circle(ctx, 0, 0, 3, '#FF8A6A');
      });
    }
  });
  ctx.restore();

  // Dark for a moment while they slip back to the last quiet spot.
  if (h.seen > 0 && h.seen < 0.45) {
    ctx.fillStyle = `rgb(4 8 23 / ${1 - h.seen / 0.45})`;
    ctx.fillRect(0, 0, v.w, v.h);
  } else if (h.calm > 0.75) {
    ctx.fillStyle = `rgb(4 8 23 / ${(h.calm - 0.75) / 0.45})`;
    ctx.fillRect(0, 0, v.w, v.h);
  }
}
