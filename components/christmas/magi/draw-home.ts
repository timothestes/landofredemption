import { BUTTE, BUTTE_LIT, PALM, at, camel, circle, dunes, glow, guard, hat, house, line, noise, path, sand, shadow, sky, wiseMan, type Colours, type Ctx, type View } from './draw';
import { CAMEL_FOR, CAMEL_X, CAUGHT_FOR, HAT_ON, HEAPS, HIT, HOME_X, HUDDLE, NOTICE, OUT, REACH, SPITS, SPLAT, WALLS, camelCross, hitsCamel, reachOf, type Home } from './home';

/** Draws the walk home (see home.ts), to the right: back into the east, where the morning is. */

/** The colour `t` of the way from one to the other. */
function blend(from: string, to: string, t: number) {
  const [a, b] = [from, to].map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ')})`;
}
/** The same sand as on the way there, by night and at daybreak. */
const NIGHT_SAND: Colours = ['#6A4E60', '#4C374E', '#2E2140', '#130E24'];
const DAY_SAND: Colours = ['#D49A64', '#A86E50', '#5E3844', '#2A1A2C'];

/** A grey stone, chipped at the edges and lit from above. Its middle is at the origin. */
function pebble(ctx: Ctx, size: number, turn = 0) {
  ctx.save();
  ctx.scale(size, size);
  ctx.rotate(turn);
  path(ctx, 'M -1.15 0.15 L -0.85 -0.6 L -0.1 -0.9 L 0.75 -0.65 L 1.15 0.05 L 0.8 0.7 L -0.65 0.8 Z', '#6F6878');
  path(ctx, 'M -1.15 0.15 L -0.85 -0.6 L -0.1 -0.9 L 0.75 -0.65 L 0.25 -0.1 L -0.55 0.05 Z', '#A9A2AE');
  ctx.restore();
}

/** A broken wall, low enough that they are seen over it. Only its ends still stand higher. Its left end is on the road at the origin. */
function wall(ctx: Ctx, width: number, n: number, stone: string, lit: string, gap: string) {
  const rows = 3;
  const high = 10;
  for (let row = 0; row < rows; row++) {
    for (let x = row % 2 ? -8 : 0, i = 0; x < width; x += 26, i++) {
      // The far end's top stone is short, so as not to cover the front man's eyes.
      const from = Math.max(0, x) + (row === rows - 1 && x + 26 >= width ? 7 : 0);
      const to = Math.min(width, x + 26);
      if (to - from < 5 || (row === rows - 1 && from > 0 && to < width)) continue;
      ctx.fillStyle = noise(n * 7 + row * 5 + i) > 0.6 ? lit : stone;
      ctx.beginPath();
      ctx.roundRect(from, -(row + 1) * high + 3, to - from, high, 2.5);
      ctx.fill();
      ctx.strokeStyle = gap;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  }
}

/** A colour between how it looks by night and at daybreak. */
type Near = (night: string, day: string) => string;

/** A woolly sheep, lying down or up on its feet, looking to the left. It breathes, and now and then lowers its head to graze. */
function sheep(ctx: Ctx, near: Near, time: number, n: number, standing: boolean) {
  const breath = Math.sin(time * 1.6 + n * 2) * 0.5;
  const legs = standing ? 9 : 0;
  const outline = near('#453A5E', '#8A6A62');
  const dark = near('#3B2F4C', '#5B4038');
  if (standing) line(ctx, 'M -9 -10 V 0 M -5 -10 V 0 M 7 -10 V 0 M 11 -10 V 0', dark, 2.6);
  ctx.fillStyle = near('#B3A6C6', '#F4E6D2');
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  // Its fleece, all in one line of curls.
  const curls = 11;
  for (let i = 0; i <= curls; i++) {
    const a = (i / curls) * Math.PI * 2;
    const x = Math.cos(a) * 17;
    const y = Math.sin(a) * (7.4 + breath * 0.5) - 8.4 - legs;
    if (i === 0) ctx.moveTo(x, y);
    else {
      const m = a - Math.PI / curls;
      ctx.quadraticCurveTo(Math.cos(m) * 23, Math.sin(m) * 11.6 - 8.4 - legs, x, y);
    }
  }
  ctx.fill();
  ctx.stroke();
  const graze = standing ? Math.max(0, Math.sin(time * 0.5 + n * 1.7) - 0.55) * 2 : 0;
  at(ctx, -17, -11 - legs + graze * 9, () => {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 5.6, 4, -0.35, 0, Math.PI * 2);
    ctx.fill();
    line(ctx, 'M 2 -3 L 6 -4.6', dark, 2.4);
    circle(ctx, -2.6, -1, 0.9, '#FFF1C4');
  });
}

/** A round well with its bucket, and the trough beside it. */
function well(ctx: Ctx, near: Near, width: number) {
  const stone = near('#6B5270', '#A86A58');
  const lit = near('#8A6E8C', '#D09468');
  const gap = near('#33243F', '#5A3440');
  const wood = near('#5C4250', '#8A5A3C');
  // The trough first, long and low, with water in it.
  ctx.fillStyle = stone;
  ctx.strokeStyle = gap;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(36, -18, width - 38, 21, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = near('#5E86B8', '#9CC4DC');
  ctx.beginPath();
  ctx.roundRect(41, -17, width - 48, 3.4, 1.7);
  ctx.fill();
  line(ctx, `M 60 -12 V 2 M 84 -12 V 2 M 107 -12 V 2`, gap, 1.1);
  // The frame over the well, its roller, and the bucket on a rope.
  line(ctx, 'M 4 -20 V -60 M 35 -20 V -60', wood, 4);
  line(ctx, 'M -1 -60 H 40', wood, 4.6);
  line(ctx, 'M 19.5 -58 V -40', near('#B79B86', '#E0B070'), 1.5);
  path(ctx, 'M 13.5 -40 H 25.5 L 23.5 -30 H 15.5 Z', near('#7D5A58', '#A86E44'));
  line(ctx, 'M 14 -36.5 H 25', gap, 1.2);
  ctx.strokeStyle = gap;
  ctx.lineWidth = 1.3;
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 3; i++) {
      const from = -4 + i * 15 + (row % 2 ? -5 : 0);
      const [a, b] = [Math.max(-4, from), Math.min(43, from + 15 + (i === 2 ? 12 : 0))];
      ctx.fillStyle = (row + i) % 3 === 0 ? lit : stone;
      ctx.beginPath();
      ctx.roundRect(a, -(row + 1) * 8 + 3, b - a, 8, 2.4);
      ctx.fill();
      ctx.stroke();
    }
}

/** A cart with its load at both ends. */
function cart(ctx: Ctx, near: Near, width: number) {
  const wood = near('#6E4E52', '#A8714A');
  const plank = near('#8A6660', '#C98F5C');
  const gap = near('#33243F', '#5A3440');
  const sack = near('#8C7A8E', '#D9BC92');
  // The shade under it, so that no one's feet are seen.
  ctx.fillStyle = near('#1B1430', '#3A2230');
  ctx.fillRect(6, -10, width - 12, 12);
  // Two tied sacks at the back, and a chest at the front.
  for (const [x, high] of [[17, 13], [7, 17]]) {
    ctx.fillStyle = sack;
    ctx.strokeStyle = gap;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x - 7, -17);
    ctx.bezierCurveTo(x - 11, -17 - high * 0.6, x - 6, -17 - high, x - 2, -17 - high);
    ctx.lineTo(x - 4, -21 - high);
    ctx.lineTo(x + 4, -21 - high);
    ctx.lineTo(x + 2, -17 - high);
    ctx.bezierCurveTo(x + 6, -17 - high, x + 11, -17 - high * 0.6, x + 7, -17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    line(ctx, `M ${x - 3} ${-17 - high} H ${x + 3}`, near('#8E4A4E', '#B4443A'), 2);
  }
  path(ctx, `M ${width - 19} -17 V -29 H ${width - 2} V -17 Z`, near('#8E4A4E', '#B4443A'));
  line(ctx, `M ${width - 19} -24 H ${width - 2}`, near('#C9A25E', '#FFD25E'), 1.8);
  // The bed, and the pole it is drawn by.
  line(ctx, `M ${width - 3} -9 L ${width + 13} 0`, wood, 3.4);
  ctx.fillStyle = plank;
  ctx.strokeStyle = gap;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(0, -18, width, 11, 2);
  ctx.fill();
  ctx.stroke();
  line(ctx, `M 2 -12.5 H ${width - 2}`, gap, 1);
  for (const x of [27, width - 27]) {
    circle(ctx, x, -7, 10.5, gap);
    circle(ctx, x, -7, 8.6, wood);
    line(ctx, `M ${x - 7} -7 H ${x + 7} M ${x} -14 V 0 M ${x - 5} -12 L ${x + 5} -2 M ${x + 5} -12 L ${x - 5} -2`, plank, 1.6);
    circle(ctx, x, -7, 2.4, gap);
  }
}

/** Baskets in a row, with tall jars at the ends. */
function baskets(ctx: Ctx, near: Near, width: number) {
  const gap = near('#33243F', '#5A3440');
  const weave = [near('#8A6A5E', '#C9925A'), near('#7A5C5C', '#B47C4C')];
  const full = [near('#8E4A58', '#B8433C'), near('#7E7A5A', '#A9A050'), near('#9A7A50', '#E0A848'), near('#6E5A80', '#7E5A98')];
  for (const x of [11, width - 11]) {
    path(ctx, `M ${x - 5} -37 H ${x + 5} L ${x + 4} -31 C ${x + 14} -25 ${x + 13} -8 ${x + 6} 2 H ${x - 6} C ${x - 13} -8 ${x - 14} -25 ${x - 4} -31 Z`, near('#94605A', '#C9714A'));
    line(ctx, `M ${x - 6} -37 H ${x + 6}`, near('#B98074', '#E8A070'), 2.6);
    line(ctx, `M ${x - 10.5} -19 H ${x + 10.5} M ${x - 10.5} -15 H ${x + 10.5}`, gap, 1.2);
  }
  for (let i = 0; i < 4; i++) {
    const x = 32 + i * 22;
    for (const dx of [-6, 0, 6]) circle(ctx, x + dx, -14.5, 3.6, full[i]);
    ctx.fillStyle = weave[i % 2];
    ctx.strokeStyle = gap;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x - 12.5, -14);
    ctx.lineTo(x + 12.5, -14);
    ctx.lineTo(x + 10, 2);
    ctx.lineTo(x - 10, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    line(ctx, `M ${x - 11.5} -9 H ${x + 11.5} M ${x - 10.5} -4 H ${x + 10.5}`, gap, 1);
    line(ctx, `M ${x - 13} -14 H ${x + 13}`, near('#A8867A', '#E0B070'), 2.4);
  }
}

/** What they hide behind, in turn. A plain wall comes first, to be understood at once. All are as wide, and as low in the middle, as a wall. */
const HIDING = ['wall', 'sheep', 'well', 'cart', 'baskets', 'sheep', 'wall', 'well', 'baskets', 'sheep', 'cart'] as const;
function hidingPlace(ctx: Ctx, n: number, width: number, near: Near, time: number) {
  const kind = HIDING[n];
  if (kind === 'well') well(ctx, near, width);
  else if (kind === 'cart') cart(ctx, near, width);
  else if (kind === 'baskets') baskets(ctx, near, width);
  else if (kind === 'sheep') {
    // One is up on its feet, and the others lie close together. None reaches past where it is safe to stand.
    for (const [x, standing, way] of [[18, true, -1], [width - 20, false, -1], [44, false, 1], [88, false, -1], [66, false, 1]] as const)
      at(ctx, x, 2, () => {
        ctx.scale(way, 1);
        sheep(ctx, near, time, n + x, standing);
      });
  } else wall(ctx, width, n, near('#6B5270', '#A86A58'), near('#7E6280', '#C98660'), near('#33243F', '#5A3440'));
}

/** How far a hood is up when the man under it is out of sight, and his eyes begin to show. */
const OVER = 0.6;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** How tall a hood is, and a man with his hat on, when he is bent as far as `crouch`. */
const hoodTall = (crouch: number) => 44 - crouch * 19;
const manTall = (crouch: number) => 57 - crouch * 14;
/**
 * The dark hood a wise man pulls up over himself from the ground, as far as `up` (0 to 1).
 * He ducks down into it, so it never stands any taller, and then there are only his eyes to be seen.
 */
function hooded(ctx: Ctx, up: number, crouch: number, shut: boolean) {
  const high = hoodTall(crouch) * smooth(Math.min(1, up / OVER));
  // Nothing of it is seen until it is clear of his feet, and none of it goes under the ground.
  const seen = Math.min(1, (high - 6) / 10);
  if (seen <= 0) return;
  ctx.save();
  ctx.globalAlpha *= seen;
  const head = 3 + crouch * 5;
  const side = Math.min(0, 12 - high);
  ctx.beginPath();
  ctx.moveTo(-17, 1);
  ctx.bezierCurveTo(-16, side, head - 15, -high, head, -high);
  ctx.bezierCurveTo(head + 14, -high, 18, side, 18, 1);
  ctx.fillStyle = '#34407E';
  ctx.fill();
  ctx.strokeStyle = '#141B3E';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
  // Once it is over his head, two eyes look out of the dark.
  const out = Math.max(0, (up - OVER) / (1 - OVER));
  if (out === 0) return;
  at(ctx, head + 2, 11 - high, () => {
    ctx.scale(out, out);
    ctx.fillStyle = '#0F1430';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const ex of [-2.4, 3]) {
      if (shut) line(ctx, `M ${ex - 1.9} -0.4 q 1.9 1.6 3.8 0`, '#FFF1C4', 1.2);
      else circle(ctx, ex, 0, 1.8, '#FFF1C4');
    }
  });
}

function tent(ctx: Ctx, cloth: string) {
  path(ctx, 'M 0 -62 C 14 -34 34 -12 52 0 H -52 C -34 -12 -14 -34 0 -62 Z', cloth);
  path(ctx, 'M 0 -62 C 4 -34 8 -12 13 0 H -13 C -8 -12 -4 -34 0 -62 Z', '#FFD58A');
  line(ctx, 'M 0 -62 C 14 -34 34 -12 52 0 M 0 -62 C -14 -34 -34 -12 -52 0', 'rgb(255 244 205 / 0.6)', 1.4);
}

export function drawHome(ctx: Ctx, h: Home, view: View, still: boolean) {
  const v = view;
  const x = (there: number) => v.lead + there - h.dist;
  // In small steps, so that the sky and the sand are not painted anew for every picture.
  const dawn = Math.round(Math.min(1, h.dist / HOME_X) ** 1.6 * 80) / 80;

  // Morning comes up over their own country.
  sky(ctx, v, h.time, still, undefined, dawn);
  glow(ctx, v.w * 0.8, v.ground - 30 * dawn, 260, '255 220 150', 0.7 * dawn);

  const near = (from: string, to: string) => blend(from, to, dawn);
  const far = near('#1C1436', '#3A1D38');
  dunes(ctx, v, h.dist * 0.08 + 900, 120, 230, near('#241C46', '#5A3050'), near('#3A2C5C', '#A05A56'));
  ctx.fillStyle = far;
  ctx.fillRect(0, v.ground - 15, v.w, 16);
  for (let i = 0; i < 22; i++) {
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
    shadow(ctx, x(CAMEL_X), v.ground, 28);
    // It starts, looks round at them, and turns back when it has had its say.
    const since = h.camel === null ? Infinity : h.time - h.camel;
    const turned = smooth(Math.max(0, Math.min(1, (since - 0.2) / 0.25, (CAMEL_FOR - since) / 0.25)));
    const start = since < 0.3 ? Math.sin((since / 0.3) * Math.PI) * 7 : 0;
    at(ctx, x(CAMEL_X), v.ground - start, () => {
      ctx.scale(Math.cos(turned * Math.PI) || 0.01, 1);
      camel(ctx, undefined, since < CAMEL_FOR);
    });
  }

  const nearSide = v.ground + 12;
  const seen = (there: number, margin = 80) => x(there) > -margin && x(there) < v.w + margin;

  // How far each guard sees: the light of his lantern along the road.
  h.guards.forEach((g, i) => {
    if (!seen(g.x, REACH + 40) || g.out > 0) return;
    const alarm = h.by === i && (h.noticed > 0 || h.phase === 'caught');
    const colour = alarm ? '255 120 90' : '255 214 130';
    const from = x(g.x) + g.face * 20;
    const to = x(g.x) + g.face * REACH;
    const beam = ctx.createLinearGradient(from, 0, to, 0);
    beam.addColorStop(0, `rgb(${colour} / 0.55)`);
    beam.addColorStop(1, `rgb(${colour} / 0.2)`);
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(from, v.ground - 32);
    ctx.lineTo(to, v.ground - 26);
    ctx.quadraticCurveTo(to + g.face * 9, v.ground - 6, to, nearSide + 2);
    ctx.lineTo(x(g.x), nearSide + 2);
    ctx.fill();
  });

  for (const heap of HEAPS) {
    if (!seen(heap)) continue;
    shadow(ctx, x(heap), v.ground, 22);
    [[-12, -4], [12, -4], [0, -4], [-6, -11], [6.5, -11], [0, -18]].forEach(([dx, dy], i) => at(ctx, x(heap) + dx, v.ground + dy, () => pebble(ctx, 6.4 + noise(i) * 1.2, noise(i + 7) * 0.8 - 0.4)));
  }

  // Those who were caught, each tied to a post.
  for (const { gift, x: post } of h.tied) {
    if (!seen(post)) continue;
    glow(ctx, x(post), v.ground - 24, 70, '255 240 200', 0.6);
    shadow(ctx, x(post), v.ground, 13);
    ctx.fillStyle = '#5A3A2A';
    ctx.fillRect(x(post) - 9, v.ground - 58, 5, 58);
    at(ctx, x(post), v.ground, () => {
      ctx.scale(-1, 1);
      wiseMan(ctx, gift, 0, 0, 'empty');
    });
    ctx.strokeStyle = '#E0B070';
    ctx.lineWidth = 2;
    for (const dy of [14, 18, 22]) {
      ctx.beginPath();
      ctx.moveTo(x(post) - 11, v.ground - dy);
      ctx.quadraticCurveTo(x(post), v.ground - dy + 4, x(post) + 9, v.ground - dy);
      ctx.stroke();
    }
  }

  const hatOff = h.camel !== null && h.time - h.camel > SPLAT && h.time - h.camel < HAT_ON && h.men.length > 0 && h.cover[0].hood === 0;
  [...h.men.entries()].reverse().forEach(([i, gift]) => {
    const mx = v.lead - i * HUDDLE;
    shadow(ctx, mx, v.ground, 13);
    at(ctx, mx, v.ground, () => {
      ctx.scale(h.face, 1);
      const { hood, crouch, low } = h.cover[i];
      // His feet stay where they were when he stops, so nothing jumps.
      if (hood < OVER) {
        ctx.save();
        ctx.scale(1, 1 - smooth(hood / OVER) * (1 - hoodTall(crouch) / manTall(crouch)));
        wiseMan(ctx, gift, h.dist / 7 + i * 1.3, 0, 'empty', crouch, i === 0 && hatOff);
        ctx.restore();
      }
      // They blink, each in his own time.
      if (hood > 0) hooded(ctx, hood, crouch, low || (h.time + i * 0.9) % 2.7 < 0.14);
    });
  });
  if (h.camel !== null) {
    const since = h.time - h.camel;
    const [mouth, face] = [{ x: x(CAMEL_X) - 47, y: v.ground - 54 }, { x: v.lead + h.face * 6, y: v.ground - 41 }];
    if (since > SPITS && since < SPLAT) {
      const t = (since - SPITS) / (SPLAT - SPITS);
      for (const [behind, size] of [[0, 4], [0.09, 2.8], [0.17, 1.8]]) {
        const u = Math.max(0, t - behind);
        circle(ctx, mouth.x + (face.x - mouth.x) * u, mouth.y + (face.y - mouth.y) * u - 4 * 12 * u * (1 - u), size, '#DDF0C0');
      }
    }
    if (hatOff) {
      // The hat goes up, turns over once, and comes down where it was.
      const t = (since - SPLAT) / (HAT_ON - SPLAT);
      at(ctx, v.lead, v.ground - 4 * 58 * t * (1 - t), () => {
        ctx.scale(h.face, 1);
        ctx.translate(3 - 14 * Math.sin(t * Math.PI), -42);
        ctx.rotate(-t * Math.PI * 2);
        ctx.translate(-3, 42);
        hat(ctx, h.men[0]);
      });
      const splash = (since - SPLAT) / 0.45;
      if (splash < 1) for (const [dx, dy] of [[-12, -16], [-4, -22], [6, -20], [13, -10]]) circle(ctx, face.x + dx * splash, face.y + dy * splash + 26 * splash * splash, 2.4 * (1 - splash), '#DDF0C0');
    }
  }
  const freed = h.freed === null ? 1 : (h.time - h.freed) / 0.9;
  if (freed < 1) glow(ctx, v.lead - HUDDLE, v.ground - 24, 60 + 80 * freed, '255 240 200', 0.9 * (1 - freed));

  // What they hide behind stands before them.
  WALLS.forEach(({ from, to }, i) => {
    if (x(to) < -10 || x(from) > v.w + 10) return;
    shadow(ctx, (x(from) + x(to)) / 2, v.ground + 2, (to - from) / 2 + 6);
    at(ctx, x(from), v.ground + 2, () => hidingPlace(ctx, i, to - from, near, still ? 0 : h.time));
  });

  /** The way of a stone that goes so `far`: how high it is at `t`, from 0 to 1. */
  const arc = (far: number, t: number) => v.ground - 30 * (1 - t) - 1.27 * far * t * (1 - t);
  // Where a stone would land if they let go now, brighter where it would hit a guard, or the camel.
  if (h.drawn !== null) {
    const far = reachOf(h);
    const lands = h.dist + h.face * far;
    const onHim = (hitsCamel(lands) && !camelCross(h)) || h.guards.some((g) => g.out === 0 && Math.abs(g.x - lands) < HIT);
    const colour = onHim ? '255 138 106' : '255 214 130';
    ctx.fillStyle = `rgb(${colour} / 0.6)`;
    // The dots keep their distance, and there are more of them the further it goes.
    for (let t = 30 / far; t < 1 - 8 / far; t += 25 / far) {
      ctx.beginPath();
      ctx.arc(x(h.dist + h.face * far * t), arc(far, t), 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = `rgb(${colour} / 0.9)`;
    ctx.lineWidth = onHim ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.ellipse(x(lands), v.ground + 4, 13, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (h.flying) {
    const { from, to, at: when, lasts } = h.flying;
    const t = Math.min(1, (h.time - when) / lasts);
    at(ctx, x(from + (to - from) * t), arc(Math.abs(to - from), t), () => pebble(ctx, 5.2, t * 9));
  }
  const rang = h.fell ? (h.time - h.fell.at) / 0.9 : 1;
  if (h.fell && rang < 1) {
    ctx.strokeStyle = `rgb(255 241 196 / ${1 - rang})`;
    ctx.lineWidth = 2;
    for (const wide of [20, 44]) {
      ctx.beginPath();
      ctx.ellipse(x(h.fell.x), v.ground + 4, 8 + wide * rang, 3 + wide * 0.28 * rang, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // The guards walk on the near side of the road.
  h.guards.forEach((g, i) => {
    if (!seen(g.x)) return;
    const gx = x(g.x);
    shadow(ctx, gx, nearSide, 14);
    if (g.out > 0) {
      // He goes over backwards, and is up again at the end.
      const down = Math.min(1, (OUT - g.out) / 0.25, g.out / 0.4);
      at(ctx, gx, nearSide - 7 * down, () => {
        ctx.scale(g.face * -1.08, 1.08);
        ctx.rotate((Math.PI / 2) * down);
        guard(ctx, 0, false);
      });
      const head = gx - g.face * 40 * down;
      for (let k = 0; k < 3; k++) {
        const turn = (still ? 0 : h.time * 4) + (k * Math.PI * 2) / 3;
        at(ctx, head + Math.cos(turn) * 15, nearSide - 26 - 22 * (1 - down) + Math.sin(turn) * 4.5, () =>
          path(ctx, 'M 0 -5 L 1.4 -1.4 L 5 0 L 1.4 1.4 L 0 5 L -1.4 1.4 L -5 0 L -1.4 -1.4 Z', '#FFE9A0'),
        );
      }
      return;
    }
    at(ctx, gx, nearSide, () => {
      ctx.scale(g.face * -1.08, 1.08);
      guard(ctx, g.still > 0 || h.phase === 'caught' ? 0 : g.x / 7, false);
    });
    const lampX = gx + g.face * 20;
    ctx.strokeStyle = '#B4262F';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, nearSide - 31);
    ctx.lineTo(lampX, v.ground - 39);
    ctx.stroke();
    circle(ctx, lampX, v.ground - 39, 2.4, '#C98F62');
    glow(ctx, lampX, v.ground - 28, 30, '255 214 130', 0.9);
    at(ctx, lampX, v.ground - 28, () => {
      path(ctx, 'M -4 -5 H 4 L 5 6 H -5 Z', '#FFE9B0');
      line(ctx, 'M -4 -5 H 4 M -5 6 H 5 M 0 -5 V -10', '#7D5A28', 1.8);
    });
    const alarm = h.by === i && (h.noticed > 0 || h.phase === 'caught');
    if (alarm) {
      const size = 0.7 + 0.5 * Math.min(1, h.noticed / NOTICE);
      at(ctx, gx, nearSide - 72, () => {
        ctx.scale(size, size);
        path(ctx, 'M -3.4 -20 H 3.4 L 2 -5 H -2 Z', '#FF8A6A');
        circle(ctx, 0, 0, 3, '#FF8A6A');
      });
    } else if (g.heard !== null) {
      at(ctx, gx, nearSide - 72, () => {
        line(ctx, 'M -5 -15 C -5 -23 6 -23 5.5 -15 C 5 -10 0 -10 0 -5', '#FFF1C4', 3);
        circle(ctx, 0, 1, 2.1, '#FFF1C4');
      });
    }
  });

  // Dark for a moment while the others slip back to the last wall.
  const since = h.caught ? h.time - h.caught.at : Infinity;
  const dark = h.phase === 'caught' ? (since - CAUGHT_FOR + 0.4) / 0.4 : h.phase === 'walking' ? 1 - (since - CAUGHT_FOR) / 0.4 : 0;
  if (dark > 0) {
    ctx.fillStyle = `rgb(4 8 23 / ${Math.min(1, dark)})`;
    ctx.fillRect(0, 0, v.w, v.h);
  }
}
