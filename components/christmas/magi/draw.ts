import { CARD_HEIGHT, GIFTS, HAZARDS, LEGS, RIDES, SPACING, bounce, chasmWidth, floorUnder, flown, givingAt, hopping, horsemen, houseAt, isGuard, isLobbed, isOverhead, manAt, meetingPlace, tipped, type CardKey, type Game, type Gift, type HazardKind } from './game';

/** Draws the three magi game (see game.ts) on a canvas, in game units with the ground at `ground`. */

export type Ctx = CanvasRenderingContext2D;
export interface View {
  w: number;
  h: number;
  ground: number;
  /** Where the front man walks. */
  lead: number;
}

/** Fits the game to a window, in CSS pixels: `scale` pixels to a game unit. Wide enough to show Herod on a phone. */
export function fit(width: number, height: number): View & { scale: number } {
  const scale = Math.min(Math.max(width / 490, 0.6), 1.6, height / 400);
  const w = width / scale;
  const h = height / scale;
  return { scale, w, h, ground: h * 0.8, lead: Math.max(120, w * 0.25) };
}

const TAU = Math.PI * 2;
/** The same number from 0 to 1 every time for one `n`. */
export const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

export function path(ctx: Ctx, d: string, fill: string) {
  ctx.fillStyle = fill;
  ctx.fill(shape(d));
}
const shapes = new Map<string, Path2D>();
function shape(d: string) {
  let p = shapes.get(d);
  if (!p) shapes.set(d, (p = new Path2D(d)));
  return p;
}
/** A shape part of the way from one to another that is drawn with the same commands. */
function between(from: string, to: string, t: number) {
  const step = Math.round(t * 8) / 8;
  const ends = to.match(/-?[\d.]+/g)!;
  let i = 0;
  return from.replace(/-?[\d.]+/g, (n) => String(Number(n) + (Number(ends[i++]) - Number(n)) * step));
}
export function line(ctx: Ctx, d: string, stroke: string, width: number) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(shape(d));
}
export function circle(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}
export function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgb(${rgb} / ${alpha})`);
  g.addColorStop(0.2, `rgb(${rgb} / ${alpha * 0.5})`);
  g.addColorStop(0.45, `rgb(${rgb} / ${alpha * 0.18})`);
  g.addColorStop(0.7, `rgb(${rgb} / ${alpha * 0.05})`);
  g.addColorStop(1, `rgb(${rgb} / 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
/** Half the width of the star's beam where it meets the ground. */
const BEAM = 95;
let beam: HTMLCanvasElement | null = null;
/**
 * The light of the star, from a point at the top to the full width at the bottom, fading to the sides and as it falls.
 * Made once, dot by dot: a gradient this faint shows steps, and here a little chance in every dot hides them.
 */
export function starlight(): HTMLCanvasElement {
  if (beam) return beam;
  beam = document.createElement('canvas');
  beam.width = 256;
  beam.height = 512;
  const ctx = beam.getContext('2d')!;
  const dots = ctx.createImageData(beam.width, beam.height);
  for (let row = 0, i = 0; row < beam.height; row++) {
    const down = (row + 0.5) / beam.height;
    for (let col = 0; col < beam.width; col++, i += 4) {
      const inner = Math.max(0, 1 - Math.abs((col + 0.5) / beam.width - 0.5) / (0.5 * down));
      const soft = inner * inner * (3 - 2 * inner);
      dots.data.set([255, 240 - 26 * down, 205 - 55 * down, 255 * soft * (0.55 - 0.33 * down) + Math.random()], i);
    }
  }
  ctx.putImageData(dots, 0, 0);
  return beam;
}
/** What stands on the ground darkens it, `half` to either side. */
export function shadow(ctx: Ctx, x: number, y: number, half: number) {
  ctx.fillStyle = 'rgb(20 8 22 / 0.42)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, half, 2.8, 0, 0, TAU);
  ctx.fill();
}
/** Draws with the origin moved to `x`,`y`. */
export function at(ctx: Ctx, x: number, y: number, draw: () => void, turn = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (turn) ctx.rotate(turn);
  draw();
  ctx.restore();
}

/* ---- The sky ---- */

const STAR = 'M 0 -40 C 1.6 -11 5 -5 29 0 C 5 5 1.6 12 0 50 C -1.6 12 -5 5 -29 0 C -5 -5 -1.6 -11 0 -40 Z M 14 -14 Q 5 0 14 14 Q 0 5 -14 14 Q -5 0 -14 -14 Q 0 -5 14 -14 Z';

const kept = new Map<string, { key: string; canvas: HTMLCanvasElement }>();
/**
 * Paints what looks the same from one picture to the next, from `top` down over the whole width. It is painted once and
 * then only copied, until `key` or the size changes: a gradient over the whole screen is the slowest thing there is to draw.
 */
function keep(ctx: Ctx, name: string, key: string, top: number, paint: (ctx: Ctx) => void) {
  const { width, height } = ctx.canvas;
  const move = ctx.getTransform();
  const from = Math.floor(top * move.d);
  if (from >= height) return;
  const now = `${key} ${width} ${height} ${move.a} ${move.d} ${move.e}`;
  let old = kept.get(name);
  if (!old) kept.set(name, (old = { key: '', canvas: document.createElement('canvas') }));
  if (old.key !== now) {
    old.key = now;
    Object.assign(old.canvas, { width, height: height - from });
    const onto = old.canvas.getContext('2d')!;
    onto.setTransform(move.a, 0, 0, move.d, move.e, -from);
    paint(onto);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(old.canvas, 0, from);
  ctx.restore();
}

export type Colours = [string, string, string, string];
const NIGHT: Colours = ['#040817', '#0A1230', '#1A2657', '#33407A'];
/** The last of the sunset, over the desert. */
const DUSK: Colours = ['#080920', '#1E1440', '#5E2C50', '#C4654A'];

/** `dawn`, from 0 to 1, brings the morning up over it. */
export function sky(ctx: Ctx, v: View, time: number, still: boolean, colours = NIGHT, dawn = 0) {
  const star = (onto: Ctx, i: number, bright: number) => {
    onto.globalAlpha = (0.25 + noise(i + 400) * 0.6) * bright;
    const r = 0.5 + noise(i + 800) ** 3 * 1.1;
    onto.beginPath();
    onto.arc(noise(i) * v.w, noise(i + 200) ** 1.3 * v.ground * 0.85, r, 0, TAU);
    onto.fill();
  };
  keep(ctx, 'sky', `${colours} ${dawn} ${v.w} ${v.ground}`, 0, (onto) => {
    const g = onto.createLinearGradient(0, 0, 0, v.ground);
    [0, 0.5, 0.85, 1].forEach((stop, i) => g.addColorStop(stop, colours[i]));
    onto.fillStyle = g;
    onto.fillRect(0, 0, v.w, v.h);
    onto.fillStyle = '#fff';
    for (let i = 0; i < 130; i++) if (i % 9 !== 0) star(onto, i, 1);
    onto.globalAlpha = 1;
    if (dawn === 0) return;
    const morning = onto.createLinearGradient(0, 0, 0, v.ground);
    morning.addColorStop(0, `rgb(60 84 160 / ${0.55 * dawn})`);
    morning.addColorStop(0.6, `rgb(196 130 150 / ${0.6 * dawn})`);
    morning.addColorStop(1, `rgb(255 196 120 / ${0.95 * dawn})`);
    onto.fillStyle = morning;
    onto.fillRect(0, 0, v.w, v.ground);
  });
  // The ones that twinkle.
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 130; i += 9) star(ctx, i, (still ? 1 : 0.55 + 0.45 * Math.sin(time * 1.7 + i)) * (1 - 0.6 * dawn));
  ctx.globalAlpha = 1;
}

/* ---- The land ---- */

export function house(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, lit: boolean) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y - h, w, h + 30);
  ctx.fillRect(x - 2, y - h - 4, w + 4, 6);
  if (!lit) return;
  ctx.fillStyle = 'rgb(255 203 115 / 0.75)';
  ctx.beginPath();
  ctx.roundRect(x + w * 0.58, y - h + 11, 5, 8, 2.5);
  ctx.fill();
}

export const PALM = 'M -2 0 C 0 -22 2 -40 8 -58 L 11 -57 C 6 -38 5 -20 4 0 Z M 9 -58 C 20 -68 32 -64 38 -52 C 28 -58 20 -58 9 -56 Z M 9 -58 C 18 -76 30 -78 40 -72 C 28 -70 20 -66 9 -56 Z M 9 -58 C -2 -70 -16 -68 -22 -56 C -12 -60 -2 -60 9 -56 Z M 9 -58 C 4 -76 -8 -80 -18 -76 C -6 -72 2 -68 9 -56 Z M 9 -58 C 10 -66 16 -50 12 -42 Z';

/** A row of dunes, the last light on one side of each. */
export function dunes(ctx: Ctx, v: View, shift: number, height: number, size: number, shade: string, light: string) {
  const { ground } = v;
  const first = Math.floor(shift / size) - 2;
  for (let i = first; (i - 1) * size - shift < v.w; i++) {
    const x = i * size - shift;
    const w = size * (1.5 + noise(i + size) * 0.7);
    const h = height * (0.55 + noise(i * 3 + size) * 0.6);
    const peak = x + w * (0.42 + noise(i + 11) * 0.16);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(x - 30, ground + 2);
    ctx.quadraticCurveTo(x + w * 0.24, ground - h * 0.25, peak, ground - h);
    ctx.quadraticCurveTo(peak + w * 0.2, ground - h * 0.42, x + w + 30, ground + 2);
    ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(peak, ground - h);
    ctx.quadraticCurveTo(peak + w * 0.2, ground - h * 0.42, x + w + 30, ground + 2);
    ctx.lineTo(peak + w * 0.02, ground + 2);
    ctx.bezierCurveTo(peak + w * 0.12, ground - h * 0.4, peak - w * 0.1, ground - h * 0.55, peak, ground - h);
    ctx.fill();
  }
}

/** How much slower than the road the middle distance goes by. */
const FAR = 0.3;
export const BUTTE = 'M -70 6 L -58 -40 L -50 -42 L -46 -92 L -20 -96 L -16 -88 L 12 -90 L 18 -100 L 44 -97 L 48 -46 L 60 -42 L 72 6 Z';
export const BUTTE_LIT = 'M 18 -100 L 44 -97 L 48 -46 L 60 -42 L 72 6 H 40 L 30 -44 L 20 -50 Z';

/** What they pass in the middle distance: palms, standing rocks, other caravans, and at last the houses of Bethlehem. */
function middle(ctx: Ctx, v: View, dist: number, end: number) {
  const x = (m: number) => v.lead + m - dist * FAR;
  const seen = (sx: number) => sx > -140 && sx < v.w + 140;
  const y = v.ground - 14;
  const village = end * FAR - 420;
  // The ground they stand on.
  ctx.fillStyle = '#3F1F3C';
  ctx.fillRect(0, y - 1, v.w, 16);

  for (let i = 0; x(i * 330) < v.w + 200 && i * 330 < village - 100; i++) {
    const rocks = x(i * 330 + noise(i) * 90 + 120);
    if (seen(rocks))
      at(ctx, rocks, y, () => {
        const k = 0.75 + noise(i + 30) * 0.7;
        ctx.scale(k, k);
        path(ctx, BUTTE, '#4A2444');
        path(ctx, BUTTE_LIT, '#74384C');
      });
    // By turns, a few palms at a well and a string of camels.
    for (let j = 0; j < 3; j++) {
      const sx = x(i * 330 - 30 + j * (i % 2 ? 44 : 26) + noise(i + j) * 12);
      if (!seen(sx)) continue;
      at(ctx, sx, y, () => {
        const k = i % 2 ? 0.5 : 0.7 + noise(i * 5 + j) * 0.5;
        ctx.scale(k, k);
        if (i % 2) camel(ctx, '#2C1732');
        else path(ctx, PALM, '#2C1732');
      });
    }
  }
  for (let i = 0; i < 12; i++) {
    const sx = x(village + i * 58 + noise(i + 90) * 26);
    if (seen(sx)) house(ctx, sx, y + 6, 38 + noise(i + 70) * 18, 28 + noise(i + 50) * 26, '#2C1732', noise(i + 40) > 0.4);
  }
}

/** A camel facing right, or the shape of one far off in a single colour. When it is cross, it narrows its eye. */
export function camel(ctx: Ctx, far?: string, cross = false) {
  ctx.strokeStyle = far ?? '#8A6242';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const x of [-17, -11, 12, 18]) {
    ctx.beginPath();
    ctx.moveTo(x, -26);
    ctx.lineTo(x, -1);
    ctx.stroke();
  }
  const body = 'M -23 -27 C -24 -40 -12 -39 -8 -46 C -3 -55 5 -54 8 -45 C 12 -38 20 -40 24 -34 C 30 -34 31 -48 33 -56 C 35 -62 46 -61 48 -56 C 48 -52 42 -52 39 -52 C 38 -38 36 -26 22 -23 C 8 -20 -16 -20 -23 -27 Z';
  path(ctx, body, far ?? '#A87A52');
  if (far) return;
  // The blanket is cut to the shape of his back, so it covers the whole hump.
  ctx.save();
  ctx.clip(shape(body));
  path(ctx, 'M -14 -60 H 14 L 10 -28 H -9 Z', '#A3262E');
  ctx.restore();
  circle(ctx, 40, -57, 1.1, '#1A1020');
  if (cross) line(ctx, 'M 36.6 -60 L 42.4 -57.6', '#4A2D1C', 1.8);
}

const DUSK_SAND: Colours = ['#C48A58', '#9A6248', '#5A3440', '#241527'];

/** Sand, with ripples that show it going by. */
export function sand(ctx: Ctx, v: View, dist: number, colours = DUSK_SAND) {
  const { ground } = v;
  keep(ctx, 'sand', `${colours} ${v.w} ${ground}`, ground, (onto) => {
    const g = onto.createLinearGradient(0, ground, 0, ground + 110);
    [0, 0.1, 0.5, 1].forEach((stop, i) => g.addColorStop(stop, colours[i]));
    onto.fillStyle = g;
    onto.fillRect(0, ground, v.w, v.h - ground);
    onto.fillStyle = 'rgb(255 226 170 / 0.55)';
    onto.fillRect(0, ground, v.w, 1.4);
  });
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  const first = Math.floor((dist - v.lead) / 46);
  for (let i = first; i < first + v.w / 46 + 2; i++) {
    const n = noise(i + 7);
    const x = v.lead + i * 46 + n * 30 - dist;
    const y = ground + 9 + noise(i + 3) * 34;
    const w = 14 + n * 20;
    ctx.strokeStyle = n > 0.5 ? 'rgb(255 214 160 / 0.26)' : 'rgb(40 16 32 / 0.34)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + w * 0.3, y - 4, x + w * 0.6, y + 3, x + w, y - 1);
    ctx.stroke();
  }
}

/** A place to land: a traders' tent on poles if it is low, a shelf of rock if it is high. Drawn with its near corner on the road at the origin. */
function roof(ctx: Ctx, width: number, top: number, n: number) {
  if (top < 80) {
    ctx.fillStyle = '#4E2F33';
    for (let x = 6; x < width; x += (width - 16) / 2) ctx.fillRect(x, -top, 4, top);
    // Rugs and sacks in its shade.
    ctx.fillStyle = 'rgb(38 18 40 / 0.55)';
    ctx.fillRect(10, -top + 10, width - 20, top - 10);
    for (let x = 40; x < width - 40; x += 34) {
      ctx.fillStyle = ['#543A3C', '#5C2F3E', '#4A3A4E'][Math.floor(noise(x + n) * 3)];
      ctx.beginPath();
      const tall = 13 + noise(x) * 8;
      ctx.roundRect(x, -tall, 24, tall, [7, 7, 2, 2]);
      ctx.fill();
    }
    const cloth = n % 2 ? ['#8A3A44', '#D9BE8C'] : ['#2F6E72', '#D9BE8C'];
    const stripes = Math.round(width / 20);
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = cloth[i % 2];
      ctx.beginPath();
      ctx.roundRect((i * width) / stripes, -top, width / stripes + 0.5, 15, [0, 0, 7, 7]);
      ctx.fill();
    }
  } else {
    const wall = ctx.createLinearGradient(0, -top, 0, 0);
    // Deep in shade under the lip, so that it reads as a way through and not a wall.
    wall.addColorStop(0, '#8E4F4C');
    wall.addColorStop(Math.min(0.9, 22 / top), '#7A4248');
    wall.addColorStop(Math.min(0.95, 30 / top), '#3E2038');
    wall.addColorStop(1, '#2A1630');
    ctx.fillStyle = wall;
    ctx.beginPath();
    ctx.moveTo(0, -top);
    ctx.lineTo(width, -top);
    ctx.lineTo(width - 5, -top + 16);
    ctx.lineTo(width - 14, -top + 20);
    ctx.lineTo(width - 9, -top * 0.45);
    ctx.lineTo(width - 2, 0);
    ctx.lineTo(2, 0);
    ctx.lineTo(12, -top * 0.5);
    ctx.lineTo(8, -top + 22);
    ctx.lineTo(2, -top + 15);
    ctx.fill();
    // The layers of the rock.
    for (let y = 36, i = 0; y < top - 8; y += 19 + noise(i + n) * 9, i++) {
      ctx.fillStyle = 'rgb(255 190 130 / 0.05)';
      const from = 14 + noise(i + n * 5) * width * 0.25;
      ctx.beginPath();
      ctx.roundRect(from, -top + y, (width - from - 16) * (0.6 + noise(i + n * 7) * 0.4), 5, 2.5);
      ctx.fill();
    }
    ctx.fillStyle = '#C07C5A';
    ctx.fillRect(0, -top, width, 9);
  }
  // Lit along the top, so it is plain where they can stand.
  ctx.fillStyle = '#FFE9B8';
  ctx.fillRect(0, -top - 1, width, 2);
}

/** A row of soft heaps, flat enough on top to walk on. The near end of its top is at the origin. */
function cloud(ctx: Ctx, width: number, time: number, n: number) {
  const heaps = Math.round(width / 26);
  for (const [fill, down, size] of [['#3A2F62', 15, 19], ['#54477F', 9, 16], ['#6F619C', 4, 12]] as const) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i <= heaps; i++) {
      const r = size * (0.75 + noise(i + n * 9) * 0.45) * (i === 0 || i === heaps ? 0.7 : 1);
      const x = Math.min(width - r, Math.max(r, (i * width) / heaps + Math.sin(time * 0.7 + i) * 1.5));
      ctx.moveTo(x + r, down + r * 0.6);
      ctx.ellipse(x, Math.max(r * 0.8, down + r * 0.2), r, r * 0.8, 0, 0, TAU);
    }
    ctx.fill();
  }
  // Lit along the top like the roofs, but softly.
  ctx.fillStyle = '#A99BCF';
  ctx.beginPath();
  ctx.roundRect(5, -1, width - 10, 5, 2.5);
  ctx.fill();
}

/* ---- The people ---- */

const SKIN = '#C98F62';
const ROBES: Record<Gift, { robe: string; cloak: string }> = {
  gold: { robe: '#D9A636', cloak: '#A3262E' },
  frankincense: { robe: '#E9DFC6', cloak: '#1F7F78' },
  myrrh: { robe: '#C7B3E6', cloak: '#6A3E9E' },
};

/** What each brings: a chest of gold, a censer of frankincense, a jar of myrrh. Its middle is at the origin. */
export function gift(ctx: Ctx, kind: Gift) {
  if (kind === 'gold') {
    path(ctx, 'M -7 -1 H 7 V 6 H -7 Z', '#B9791B');
    path(ctx, 'M -7 -1 C -7 -7 7 -7 7 -1 Z', '#FFD25E');
    path(ctx, 'M -1.6 -2 H 1.6 V 2.4 H -1.6 Z', '#FFF1C4');
  } else if (kind === 'frankincense') {
    path(ctx, 'M -6 0 H 6 C 6 5 3 7 0 7 C -3 7 -6 5 -6 0 Z', '#E7B64C');
    path(ctx, 'M -5 -1 C -4 -6 4 -6 5 -1 Z', '#FFE08A');
    circle(ctx, 0, -6, 1.5, '#FFE08A');
  } else {
    path(ctx, 'M -3 -4 H 3 C 3 -1 6.5 0 6.5 3.5 C 6.5 7 3 8 0 8 C -3 8 -6.5 7 -6.5 3.5 C -6.5 0 -3 -1 -3 -4 Z', '#4FB3AB');
    path(ctx, 'M -4 -7 H 4 V -4 H -4 Z', '#D9F2EC');
  }
}

/** What each of them wears on his head, where it sits when he stands at the origin. */
export function hat(ctx: Ctx, kind: Gift) {
  if (kind === 'gold') {
    path(ctx, 'M -5 -38 C -4 -47 9 -48 10 -39 C 6 -41 0 -41 -5 -38 Z', '#A3262E');
    path(ctx, 'M -5 -38 C 0 -42 6 -42 10.4 -39 L 10.4 -42 C 6 -45 -1 -45 -5.4 -41 Z', '#FFD25E');
    circle(ctx, 4, -43, 1.5, '#fff');
  } else if (kind === 'frankincense') {
    path(ctx, 'M -4.6 -38 C -5 -46 1 -53 7 -50 C 5 -47 8 -44 9.6 -39 C 5 -41 0 -41 -4.6 -38 Z', '#2BA398');
    path(ctx, 'M -5 -37 C 0 -41 6 -41 10 -38.6 L 9.8 -41.4 C 5 -43.6 0 -43.4 -5 -40 Z', '#F4EBD3');
  } else {
    path(ctx, 'M -5 -36 C -9 -46 0 -50 5 -48 C 11 -47 12 -42 10 -39 C 5 -41 0 -40 -5 -36 Z', '#F1E9FA');
    path(ctx, 'M -4 -40 C 1 -45 6 -46 10.6 -43 C 6 -43 1 -42 -4 -40 Z M -5 -38 C -11 -34 -11 -28 -9 -24 C -7 -28 -5 -32 -3 -36 Z', '#C7B3E6');
  }
}

/** What each part of a wise man comes to when he is all the way down: ducking, or on one knee with his head bowed. */
const DUCKING = {
  robe: 'M -8 -17 C 0 -23 10 -21 13 -14 L 14 -3 C 6 -1 -6 -1 -12 -3 Z',
  cloak: 'M -13 -13 C -8 -23 3 -25 9 -20 L 3 -3 L -14 -3 Z',
  light: 'M 13 -14 L 14 -4',
  head: { x: 9, y: 17, turn: 0.2 },
  hands: { x: 7.5, y: 12 },
  apart: 0,
};
const KNEELING: typeof DUCKING = {
  robe: 'M -5 -21 C 2 -25 13 -20 17 -14 L 16 -3 C 10 -7 0 0 -13 -1 Z',
  cloak: 'M -6 -22 C -2 -25 3 -24 4 -20 L -3 -2 L -17 -1 Z',
  light: 'M 17 -13 L 16 -4',
  head: { x: 2, y: 9.5, turn: 0.4 },
  hands: { x: 3, y: 8 },
  /** One foot goes forward and the other back. */
  apart: 9,
};

/**
 * A wise man walking right, his feet at the origin. `stride` turns his legs, 0
 * stands him still. `air`, from 0 to 1, has his cloak fly and his feet apart. `crouch`, from 0 to 1, bends his knees and brings his head
 * down over his gift, or as `down` has it.
 */
export function wiseMan(ctx: Ctx, kind: Gift, stride: number, air: number, hands: 'full' | 'empty' = 'full', crouch = 0, bare = false, down = DUCKING) {
  const { robe, cloak } = ROBES[kind];
  const step = stride === 0 ? 3.5 : Math.sin(stride) * 5;
  const swing = step + (5 - step) * air;
  const lift = Math.abs(Math.cos(stride)) * 1.6 * (1 - air);
  ctx.fillStyle = '#4A2D1C';
  for (const side of [1, -1]) {
    ctx.beginPath();
    ctx.ellipse(1 + crouch * 2 + (swing + crouch * down.apart) * side, -2 - (side > 0 ? lift : 0), 4.4, 2.2, 0, 0, TAU);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(0, -lift);
  // His cloak blows out behind him, more in the air.
  const wave = Math.sin(stride + 1) * 2;
  const back = -13 - wave - (7 - wave) * air - crouch * 6;
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(3 + crouch * 3, -31 + crouch * 11);
  ctx.quadraticCurveTo(-9 - crouch * 4, -30 + crouch * 8, back, -5 - 6 * air + crouch * 2);
  ctx.lineTo(4, -3);
  ctx.fill();
  path(ctx, between('M -5 -30 C 2 -33 7 -30 8 -24 L 11 -4 C 4 -2 -4 -2 -8 -4 Z', down.robe, crouch), robe);
  path(ctx, between('M -6 -31 C -1 -33 3 -32 4 -29 L 0 -4 L -9 -4 Z', down.cloak, crouch), cloak);
  // The light of the star on him.
  line(ctx, between('M 8 -25 L 11 -5', down.light, crouch), 'rgb(255 244 205 / 0.8)', 1.2);
  ctx.save();
  ctx.translate(crouch * down.head.x, crouch * down.head.y);
  ctx.translate(3, -31);
  ctx.rotate(crouch * down.head.turn);
  ctx.translate(-3, 31);
  circle(ctx, 3, -36, 6.4, SKIN);
  const beard = kind === 'gold' ? '#EDE8DC' : kind === 'frankincense' ? '#4B2E1E' : '#17120F';
  path(ctx, 'M -2 -35 C 1 -33 6 -34 9.4 -36 C 10 -31 8 -26 4 -25 C 0 -27 -2 -31 -2 -35 Z', beard);
  circle(ctx, 6.4, -37.6, 0.95, '#1A1020');
  if (!bare) hat(ctx, kind);
  ctx.restore();
  ctx.translate(crouch * down.hands.x, crouch * down.hands.y);
  line(ctx, 'M 1 -26 C 4 -21 8 -20 12 -21', cloak, 5);
  if (hands === 'full') at(ctx, 16, -26, () => gift(ctx, kind));
  circle(ctx, 12.5, -21, 2.3, SKIN);
  ctx.restore();
}

/** One of Herod's guards, facing left with his spear down, or with a hand free for a lantern. */
export function guard(ctx: Ctx, stride: number, armed = true) {
  const swing = stride === 0 ? 3.5 : Math.sin(stride) * 4;
  ctx.strokeStyle = SKIN;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const side of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(swing * side, -1);
    ctx.stroke();
  }
  path(ctx, 'M 4 -33 C 13 -30 14 -14 12 -7 L 2 -10 Z', '#7E1420');
  path(ctx, 'M -7 -33 H 7 L 8 -11 H -8 Z', '#B4262F');
  path(ctx, 'M -7 -34 H 7 L 6 -19 H -6 Z', '#B98A45');
  line(ctx, 'M -6 -29 H 6 M -6 -24 H 6', '#7D5A28', 1.2);
  circle(ctx, -1, -38, 5.8, SKIN);
  path(ctx, 'M -7 -38 C -8 -47 6 -48 6 -38 L 6 -33 L 2 -34 L 1 -39 Z', '#D9AC5C');
  path(ctx, 'M -7 -45 C -4 -54 9 -53 10 -41 C 6 -46 0 -47 -7 -45 Z', '#D33A3F');
  circle(ctx, -4.4, -37.4, 1, '#1A1020');
  line(ctx, 'M -7 -40.6 L -2.4 -39.4', '#3A2413', 1.4);
  if (armed) {
    line(ctx, 'M 12 -20 L -20 -25', '#8A6237', 2.4);
    path(ctx, 'M -19 -28 L -30 -26.6 L -19 -22 Z', '#E8EDF7');
  }
  path(ctx, 'M -11 -30 C -3 -32 4 -30 4 -30 C 5 -20 1 -12 -4 -9 C -9 -13 -12 -20 -11 -30 Z', '#8E1B26');
  circle(ctx, -3.6, -21, 2.6, '#E3B765');
}

/** The shepherd who helps them, walking right with his staff. `sling` goes from 1 to 0 as he lets a stone go. */
function shepherd(ctx: Ctx, stride: number, sling: number) {
  const swing = stride === 0 ? 3.5 : Math.sin(stride) * 5;
  for (const side of [1, -1]) line(ctx, `M 0 -12 L ${(swing * side).toFixed(1)} -1`, SKIN, 3.6);
  line(ctx, 'M -9 0 L -7 -44 C -7 -53 3 -52 1 -45', '#8A6237', 2.6);
  path(ctx, 'M -6 -31 C 0 -34 7 -31 8 -24 L 9 -9 C 3 -7 -4 -7 -8 -9 Z', '#8C6A4A');
  path(ctx, 'M -6 -31 C -1 -33 4 -32 4 -28 L -1 -12 L -9 -11 Z', '#EDE3CC');
  line(ctx, 'M -7 -19 H 9', '#4A2D1C', 2);
  circle(ctx, 3, -36, 6.2, SKIN);
  path(ctx, 'M -1 -34 C 2 -32 6 -33 9 -35 C 9 -30 7 -27 4 -27 C 0 -28 -1 -31 -1 -34 Z', '#3B241A');
  path(ctx, 'M -5 -30 C -8 -42 0 -46 5 -44 C 9 -43 10 -40 9.4 -38 C 5 -41 0 -39 -1 -30 Z', '#EDE3CC');
  line(ctx, 'M -3 -40 C 1 -42 6 -42 9.4 -39.6', '#A3262E', 1.8);
  circle(ctx, 6.4, -37.4, 0.95, '#1A1020');
  line(ctx, sling > 0 ? 'M 1 -28 L 13 -36' : 'M 1 -28 C 4 -22 7 -21 10 -22', '#8C6A4A', 4.4);
  if (sling > 0) {
    ctx.strokeStyle = `rgb(237 227 204 / ${sling})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(13, -36, 13, -2.4, 0.9);
    ctx.stroke();
  }
}

/** A lion running left, its feet at the origin, or stretched out in its leap. */
function lion(ctx: Ctx, x: number, leaping: boolean) {
  const run = leaping ? 1 : Math.sin(x / 7);
  ctx.strokeStyle = '#B9803C';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const [from, side] of [[-12, -1], [-8, -0.6], [13, 1], [17, 0.6]]) {
    ctx.beginPath();
    ctx.moveTo(from, -14);
    ctx.lineTo(from + side * run * 11, leaping ? -8 : -2);
    ctx.stroke();
  }
  line(ctx, 'M 21 -20 C 32 -18 32 -30 38 -32', '#B9803C', 3);
  circle(ctx, 39, -33, 3.2, '#6E3B1E');
  path(ctx, 'M -16 -24 C -8 -30 12 -28 21 -24 C 25 -18 21 -11 14 -11 C 4 -9 -8 -10 -15 -13 Z', '#D9A252');
  path(ctx, 'M -30 -22 C -32 -34 -20 -40 -13 -34 C -5 -32 -5 -18 -11 -13 C -18 -7 -28 -12 -30 -22 Z', '#7A421F');
  circle(ctx, -22, -24, 7, '#E3B062');
  path(ctx, 'M -28 -23 C -34 -23 -34 -18 -28 -17 Z', '#F0CE8E');
  path(ctx, 'M -29 -18 L -24 -14 L -21 -19 Z', '#5A1420');
  circle(ctx, -24, -26.4, 1.2, '#1A1020');
  line(ctx, 'M -27 -29.4 L -22.4 -28', '#5A2D14', 1.5);
}

/** A robber, facing left with a pot of fire over his head, or with his arm down once he has thrown his last. */
function robber(ctx: Ctx, holds: boolean, time: number) {
  for (const side of [1, -1]) line(ctx, `M 0 -13 L ${(5 * side * Math.sin(time * 13)).toFixed(1)} -1`, SKIN, 4);
  path(ctx, 'M 5 -33 C 14 -28 14 -12 11 -4 L 0 -9 Z', '#23303F');
  path(ctx, 'M -7 -32 C 0 -35 6 -33 7 -28 L 9 -9 H -9 Z', '#3F5468');
  line(ctx, 'M -9 -19 H 8', '#C08A3E', 2.4);
  circle(ctx, -1, -38, 6, SKIN);
  path(ctx, 'M -8 -36 C -10 -48 7 -49 7 -36 L 9 -27 L 1 -30 C 4 -36 2 -41 -8 -40 Z', '#23303F');
  path(ctx, 'M -8 -36.4 L 2 -36 L 1 -29 C -3 -28 -7 -30 -8 -36.4 Z', '#6E3B34');
  circle(ctx, -4.4, -38.4, 1.1, '#1A1020');
  line(ctx, 'M -7 -41 L -2.4 -39.8', '#1A1020', 1.4);
  if (holds) {
    line(ctx, 'M 2 -29 L 5 -48', '#3F5468', 4.6);
    at(ctx, 4, -54, () => firePot(ctx, time));
  } else line(ctx, 'M 0 -28 L -10 -20', '#3F5468', 4.6);
}
/** What is thrown out of a window: slops, bones and peelings. In the air it is all in one lump, and on the road a heap. */
function trash(ctx: Ctx, heap: boolean) {
  if (heap) path(ctx, 'M -21 1 C -19 -8 -12 -9 -9 -15 C -4 -22 4 -18 7 -14 C 13 -14 16 -6 21 1 Z', '#5D6B3A');
  else path(ctx, 'M -11 4 C -14 -6 -4 -12 2 -9 C 11 -10 13 2 7 7 C 0 11 -8 10 -11 4 Z', '#5D6B3A');
  const y = heap ? 0 : 8;
  path(ctx, `M -8 ${y - 6} C -4 ${y - 11} 3 ${y - 10} 6 ${y - 6} C 2 ${y - 3} -4 ${y - 3} -8 ${y - 6} Z`, '#8C9A4E');
  line(ctx, `M -4 ${y - 13} L 5 ${y - 16} M 8 ${y - 5} L 13 ${y - 9}`, '#EDE3CC', 2.6);
  circle(ctx, -11, y - 4, 2.6, '#C2603A');
  circle(ctx, 3, y - 9, 2.2, '#D9A23C');
}
/** Someone at a lit window with a bucket, which \`tip\` empties, from 0 to 1. The middle of the sill is at the origin. */
function windowPerson(ctx: Ctx, tip: number) {
  path(ctx, 'M -19 0 V -26 C -19 -42 19 -42 19 -26 V 0 Z', '#F2B85C');
  glow(ctx, 0, -16, 44, '255 200 120', 0.45);
  path(ctx, 'M -9 0 C -9 -17 9 -17 9 0 Z', '#7D4A6A');
  circle(ctx, 0, -20, 6, SKIN);
  path(ctx, 'M -7 -17 C -9 -30 9 -30 7 -17 L 5 -21 C 2 -25 -3 -25 -5 -21 Z', '#E9DFC6');
  circle(ctx, -3, -20, 1, '#1A1020');
  line(ctx, 'M 0 -10 L -9 -9', '#7D4A6A', 4.4);
  at(ctx, -13, -9, () => {
    path(ctx, 'M -6 -6 H 6 L 4.4 7 H -4.4 Z', '#8A6237');
    line(ctx, 'M -6 -6 H 6 M -5 1 H 5', '#4A2D1C', 1.4);
  }, -2 * Math.min(1, tip * 3));
  ctx.fillStyle = '#C07C5A';
  ctx.fillRect(-23, -1, 46, 5);
}
/** A hole in the road, `half` wide to either side, its edges broken. */
function chasm(ctx: Ctx, half: number, deep: number) {
  const dark = ctx.createLinearGradient(0, 0, 0, deep);
  dark.addColorStop(0, '#3A1D38');
  dark.addColorStop(0.35, '#150A1C');
  dark.addColorStop(1, '#08040E');
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-half, -1);
  ctx.lineTo(half, -1);
  ctx.lineTo(half - 7, deep * 0.2);
  ctx.lineTo(half - 2, deep * 0.42);
  ctx.lineTo(half - 13, deep * 0.7);
  ctx.lineTo(half - 9, deep);
  ctx.lineTo(-half + 12, deep);
  ctx.lineTo(-half + 6, deep * 0.66);
  ctx.lineTo(-half + 12, deep * 0.38);
  ctx.lineTo(-half + 3, deep * 0.16);
  ctx.fill();
  // The far wall catches the light of the star, and the lips are lit like the road.
  ctx.fillStyle = 'rgb(214 154 110 / 0.5)';
  ctx.beginPath();
  ctx.moveTo(-half, -1);
  ctx.lineTo(-half + 3, deep * 0.16);
  ctx.lineTo(-half + 12, deep * 0.38);
  ctx.lineTo(-half + 7, deep * 0.36);
  ctx.lineTo(-half - 3, deep * 0.14);
  ctx.fill();
  line(ctx, `M ${-half - 12} 0 H ${-half} L ${-half + 3} ${deep * 0.1} M ${half + 12} 0 H ${half} L ${half - 4} ${deep * 0.1}`, '#FFE2AA', 2.2);
}
function flames(ctx: Ctx, time: number, wide: number, tall: number) {
  for (const [colour, size] of [['#E2502B', 1], ['#FF9D3B', 0.7], ['#FFE59A', 0.38]] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(-wide * size, 0);
    for (let i = 0; i < 5; i++) {
      const x = wide * size * (-0.8 + i * 0.4);
      const up = tall * size * (0.65 + 0.35 * Math.sin(time * 13 + i * 2.3)) * (1 - Math.abs(i - 2) * 0.2);
      ctx.quadraticCurveTo(x - wide * size * 0.14, -up * 0.4, x, -up);
      ctx.quadraticCurveTo(x + wide * size * 0.14, -up * 0.4, x + wide * size * 0.2, -2);
    }
    ctx.fill();
  }
}
/** A burning arrow, flying right, with its head at the origin. */
function arrow(ctx: Ctx, time: number) {
  glow(ctx, 0, 0, 20, '255 150 60', 0.6);
  line(ctx, 'M -25 0 H 0', '#D9AC5C', 2.2);
  line(ctx, 'M -25 0 L -30 -4 M -25 0 L -30 4 M -21 0 L -26 -4 M -21 0 L -26 4', '#F2F5FC', 1.4);
  at(ctx, -3, 2, () => flames(ctx, time, 5, 11));
}
function firePot(ctx: Ctx, time: number) {
  glow(ctx, 0, 0, 34, '255 150 60', 0.7);
  at(ctx, 0, -5, () => flames(ctx, time, 6, 13));
  path(ctx, 'M -6 -6 H 6 C 9 0 6 7 0 7 C -6 7 -9 0 -6 -6 Z', '#8E4B26');
}

/** A dust devil, wide at the top and whirling. Its foot is at the origin. */
function dustDevil(ctx: Ctx, time: number) {
  glow(ctx, 0, -40, 62, '236 190 130', 0.35);
  for (let i = 0; i < 15; i++) {
    const up = i / 14;
    const wide = 6 + up * 21 + Math.sin(time * 6 + i) * 2;
    const sway = Math.sin(time * 4 - i * 0.42) * (2 + up * 6);
    ctx.strokeStyle = `rgb(${i % 3 ? '232 184 126' : '255 226 176'} / ${0.8 - up * 0.45})`;
    ctx.lineWidth = 5 - up * 1.5;
    ctx.beginPath();
    ctx.ellipse(sway, -3 - i * 6.6, wide, 3.4 + up * 2.4, 0, time * 11 + i * 1.3, time * 11 + i * 1.3 + 4.4);
    ctx.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const turn = time * 9 + i * 2.1;
    circle(ctx, Math.cos(turn) * (9 + i * 2.2), -6 - ((time * 60 + i * 17) % 92), 1.5, '#FFE9B8');
  }
}

function spear(ctx: Ctx, flying = false) {
  line(ctx, 'M -16 0 H 24', '#A87A45', 2.6);
  path(ctx, 'M -14 -4.4 L -27 0 L -14 4.4 Z', '#F2F5FC');
  path(ctx, 'M 18 -3.6 L 27 -3.6 L 23 0 L 27 3.6 L 18 3.6 Z', '#C2323A');
  if (flying) line(ctx, 'M 32 -2 H 50 M 34 2.6 H 44', 'rgb(255 255 255 / 0.3)', 1.2);
}

const CROWN = 'M -8 5 L -10 -7 L -4.4 -1 L 0 -10 L 4.4 -1 L 10 -7 L 8 6 C 3 3 -3 3 -8 5 Z';

/** A horse galloping right, its feet at the origin. */
function horse(ctx: Ctx, gallop: number, coat = '#4B2C3C', legs = '#3A2130') {
  ctx.strokeStyle = legs;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  [-18, -11, 18, 25].forEach((x, i) => {
    const a = Math.sin(gallop + i * 1.7) * 9;
    ctx.beginPath();
    ctx.moveTo(x, -26);
    ctx.quadraticCurveTo(x + a * 0.2 + 3, -14, x + a, -2);
    ctx.stroke();
  });
  path(ctx, 'M -28 -36 C -22 -46 12 -44 22 -44 C 30 -52 36 -64 46 -68 L 47 -73 L 51 -67 C 58 -62 63 -56 64 -51 C 61 -47 56 -48 50 -52 C 44 -46 40 -34 32 -26 C 18 -20 -16 -20 -26 -25 C -30 -28 -30 -33 -28 -36 Z', coat);
  path(ctx, 'M 22 -44 C 28 -58 36 -68 46 -70 C 40 -60 34 -50 26 -42 Z M -27 -36 C -40 -36 -42 -24 -40 -14 C -34 -20 -32 -28 -26 -30 Z', '#22131C');
  circle(ctx, 53, -61, 1.3, '#F7E6C2');
  path(ctx, 'M -10 -44 H 8 L 10 -26 H -12 Z', '#8E1B26');
}

/** Herod the Great, looking back out of his chariot at them. `wind` goes from 0 to 1 as he draws his arm back. */
function herod(ctx: Ctx, time: number, wind: number, volley: boolean, crown: boolean) {
  const bounce = Math.sin(time * 17) * 1.2;
  // The horse.
  at(ctx, 76, bounce * 0.8, () => horse(ctx, time * 13));
  line(ctx, 'M 12 -20 L 54 -30', '#6B4726', 3);

  at(ctx, 0, bounce, () => {
    // His cloak and body.
    path(ctx, 'M -4 -62 C 14 -60 22 -40 20 -18 H -12 C -12 -36 -12 -50 -4 -62 Z', '#5A2A86');
    path(ctx, 'M -9 -61 H 6 L 9 -18 H -12 Z', '#8443B8');
    line(ctx, 'M -2 -60 L -2 -20', '#E3B765', 2.6);
    circle(ctx, -3, -69, 8, SKIN);
    path(ctx, 'M -11 -69 C -7 -66 0 -66 5 -71 C 7 -62 3 -54 -5 -52 C -11 -55 -13 -62 -11 -69 Z', '#1C1216');
    line(ctx, 'M -9 -66 C -7 -64.6 -5 -64.6 -3 -65.6', '#E9A08A', 1.4);
    circle(ctx, -7.4, -71, 1.2, '#1A1020');
    line(ctx, 'M -11 -75 L -4 -73', '#1C1216', 2);
    if (crown) at(ctx, -3, -80, () => path(ctx, CROWN, '#FFCF52'));
    else path(ctx, 'M -11 -72 C -12 -80 5 -81 5 -70 C 1 -75 -6 -76 -11 -72 Z', '#1C1216');
    // The arm with the spear: back and down for one low spear, back and up for a volley of three.
    const hx = 6 + wind * 14;
    const hy = volley ? -72 - wind * 18 : -50 + wind * 4;
    ctx.strokeStyle = '#5A2A86';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(1, -56);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    circle(ctx, hx, hy, 3, SKIN);
    if (wind > 0) {
      glow(ctx, hx - 22, hy, volley ? 40 : 26, '255 90 80', wind * 0.7);
      at(ctx, hx, hy, () => spear(ctx), volley ? 0.12 : -0.18);
      if (volley) for (const dy of [-13, 13]) at(ctx, hx + 2, hy + dy, () => spear(ctx), 0.12);
    }
    // The chariot.
    path(ctx, 'M -22 -40 C -8 -36 8 -34 20 -40 L 17 -12 H -17 Z', '#C2323A');
    line(ctx, 'M -22 -40 C -8 -36 8 -34 20 -40 M -17 -12 H 17', '#FFCF52', 3);
    path(ctx, 'M 0 -32 L 3 -26 L 9 -25 L 4.6 -21 L 6 -15 L 0 -18 L -6 -15 L -4.6 -21 L -9 -25 L -3 -26 Z', '#FFCF52');
  });
  at(ctx, 0, -12, () => {
    ctx.rotate(time * 11);
    ctx.strokeStyle = '#E3B765';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, TAU);
    ctx.stroke();
    line(ctx, 'M -10 0 H 10 M 0 -10 V 10 M -7 -7 L 7 7 M -7 7 L 7 -7', '#B4823A', 1.7);
  });
}

/** `x` is where it is on the road, which turns its legs or rolls it. `out` goes from 0 to 1 as a spear leaves Herod's hand or a lion leaps, is 0 for a robber who has thrown his last, and is null for one knocked away. */
function hazard(ctx: Ctx, kind: HazardKind, time: number, x: number, out: number | null) {
  if (kind === 'rock') {
    path(ctx, 'M -17 1 L -13 -13 L -3 -21 L 9 -17 L 16 -5 L 17 1 Z', '#7A4248');
    path(ctx, 'M -3 -21 L 9 -17 L 16 -5 L 17 1 L 6 -6 Z', '#D69A6E');
  } else if (kind === 'thorns') {
    line(ctx, 'M -20 0 C -14 -22 -2 -24 4 -4 M -10 0 C -4 -28 14 -26 18 0 M -16 0 C -4 -12 8 -14 20 -8 M -18 -8 C -8 -20 6 -18 12 0', '#7F9A5B', 2.6);
    line(ctx, 'M -17 -9 L -22 -13 M -9 -17 L -11 -23 M 0 -14 L 3 -20 M 6 -21 L 8 -27 M 15 -12 L 21 -15 M 13 -5 L 17 -10', '#C3D59A', 1.6);
  } else if (kind === 'jars') {
    const jar = 'M -4 -30 H 4 L 3 -26 C 10 -22 10 -8 5 0 H -5 C -10 -8 -10 -22 -3 -26 Z';
    at(ctx, -8, 0, () => path(ctx, jar, '#B96A3C'));
    at(ctx, 8, 0, () => {
      path(ctx, jar, '#D58450');
      line(ctx, 'M -7 -17 H 7', '#8E4B26', 2);
    });
  } else if (kind === 'tumbleweed') {
    at(ctx, 0, -14 - Math.abs(Math.sin(x / 13)) * 5, () => {
      circle(ctx, 0, 0, 13, 'rgb(74 42 34 / 0.55)');
      line(ctx, 'M -13 0 C -8 -14 8 -14 13 0 C 8 14 -8 14 -13 0 M 0 -13 C 13 -7 13 7 0 13 C -13 7 -13 -7 0 -13 M -10 -9 C 2 -6 7 2 9 10 M 10 -9 C 2 -4 -6 2 -9 10 M -5 -12 C -3 -2 3 4 12 5', '#E0B070', 1.7);
    }, x / 13);
  } else if (kind === 'locusts') {
    // The dark of the swarm, and the locusts whirling in it. The origin is at its foot.
    const { w, h } = HAZARDS.locusts;
    glow(ctx, 0, -h / 2, h * 0.72, '20 26 8', 0.9);
    for (let i = 0; i < 46; i++) {
      const turn = time * (3 + noise(i) * 4) + i * 2.4;
      const lx = Math.cos(turn) * (w / 2) * (0.25 + noise(i + 20) * 0.75);
      const ly = -4 - noise(i + 50) * (h - 8) + Math.sin(turn * 1.3) * 4;
      ctx.fillStyle = i % 3 ? '#B5C24A' : '#6F7A2C';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 4.4, 1.7, Math.sin(turn) * 0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgb(240 245 200 / 0.55)';
      ctx.beginPath();
      ctx.ellipse(lx + 1, ly - 2.4 * Math.abs(Math.sin(time * 30 + i)), 3, 1.1, -0.5, 0, TAU);
      ctx.fill();
    }
  } else if (kind === 'arch') {
    // It leans out from a pillar on the far side of the road. The origin is under its lip.
    path(ctx, 'M 14 32 L 20 -20 L 46 -20 L 52 32 Z', '#4A2740');
    path(ctx, 'M -35 -2 L -30 -34 L -12 -62 L 8 -96 L 34 -110 L 58 -92 L 62 -30 L 54 0 L 30 -5 L 6 2 L -16 -4 Z', '#8E4F4C');
    path(ctx, 'M 34 -110 L 58 -92 L 62 -30 L 54 0 L 42 -34 L 40 -72 Z', '#C98660');
    line(ctx, 'M -20 -20 L 20 -26 L 52 -22 M 2 -52 L 30 -58 L 56 -52', 'rgb(38 14 38 / 0.35)', 3);
    line(ctx, 'M -35 -2 L -16 -4 L 6 2 L 30 -5 L 54 0', '#3A1D38', 3);
  } else if (isGuard(kind)) guard(ctx, x / 5);
  else if (kind === 'devil') dustDevil(ctx, time);
  else if (kind === 'trash') trash(ctx, true);
  else if (kind === 'robber') robber(ctx, out === null || out > 0, time);
  else if (kind === 'fire') {
    glow(ctx, 0, -10, 60, '255 140 60', 0.6);
    flames(ctx, time, 17, 32);
  } else if (kind === 'arrows') {
    glow(ctx, 0, -8, 46, '255 140 60', 0.5);
    for (const [ax, turn] of [[-10, 1.05], [1, 0.8], [11, 0.95]]) at(ctx, ax, 1, () => line(ctx, 'M -30 0 H 0 M -30 0 L -35 -4 M -30 0 L -35 4 M -26 0 L -31 -4 M -26 0 L -31 4', '#E9C98A', 2.4), turn);
    flames(ctx, time, 14, 17);
  } else if (kind === 'boulder' || kind === 'highBoulder')
    at(ctx, 0, -14, () => {
      circle(ctx, 0, 0, 15, '#C4835F');
      path(ctx, 'M -11 -10 L 0 -15 L 11 -10 L 15 0 L 5 2 L -4 -4 Z', '#F2C795');
      line(ctx, 'M -9 4 L -2 8 L 4 5 M 2 -6 L 8 -3', '#4A2740', 1.8);
    }, -x / 15);
  else if (kind === 'lion') lion(ctx, x, out === null || out > 0);
  else if (kind === 'rider') {
    ctx.save();
    ctx.scale(-0.78, 0.78);
    ctx.translate(-14, Math.sin(x / 9) * 1.5);
    horse(ctx, x / 9, '#B08058', '#94663F');
    ctx.restore();
    at(ctx, 9, -27, () => {
      ctx.scale(0.82, 0.82);
      guard(ctx, 0);
    });
  }
  else {
    const apart = 13 + 13 * (out ?? 1);
    for (const up of kind === 'spears' ? [0, apart, 2 * apart] : [0]) at(ctx, 0, -up, () => spear(ctx, out !== null));
  }
}

/** One of the horsemen behind them, riding right. `spears` and `arrows` go from 0 to 1 as he draws back to throw or to shoot. */
function horseman(ctx: Ctx, gallop: number, time: number, spears: number, arrows: number) {
  ctx.save();
  ctx.scale(-1, 1);
  hazard(ctx, 'rider', time, gallop * 9, null);
  ctx.restore();
  if (spears > 0) {
    const [hx, hy] = [-6 - 10 * spears, -62 - 12 * spears];
    line(ctx, `M -8 -52 L ${hx.toFixed(1)} ${hy.toFixed(1)}`, '#7E1420', 5);
    circle(ctx, hx, hy, 3, SKIN);
    glow(ctx, hx + 20, hy, 40, '255 90 80', spears * 0.7);
    for (const dy of [-11, 0, 11])
      at(ctx, hx, hy + dy, () => {
        ctx.scale(-1, 1);
        spear(ctx);
      }, -0.1);
  } else if (arrows > 0) {
    // His bow, held up, with an arrow on it.
    at(ctx, 4, -62, () => {
      line(ctx, 'M 0 -15 C 9 -8 9 8 0 15', '#D9AC5C', 2.6);
      line(ctx, `M 0 -15 L ${(-11 * arrows).toFixed(1)} 0 L 0 15`, '#F2F5FC', 1);
      at(ctx, 8 - 11 * arrows, 0, () => arrow(ctx, time));
    }, -0.7);
  }
}

/** The house at the end of the road, its door full of light. The middle of the doorstep is at the origin. */
function journeysEnd(ctx: Ctx) {
  path(ctx, 'M -78 2 V -84 H 46 V -112 H 92 V 2 Z', '#5A3348');
  path(ctx, 'M -83 -90 H 50 V -82 H -83 Z M 42 -118 H 97 V -110 H 42 Z', '#8A5150');
  path(ctx, 'M -19 1 V -42 C -19 -62 19 -62 19 -42 V 1 Z', '#2C1732');
  const g = ctx.createRadialGradient(0, -20, 2, 0, -20, 46);
  g.addColorStop(0, '#FFF4D0');
  g.addColorStop(0.5, '#F9C468');
  g.addColorStop(1, '#C67A30');
  ctx.fillStyle = g;
  ctx.fill(shape('M -15 1 V -42 C -15 -57 15 -57 15 -42 V 1 Z'));
  ctx.fillStyle = '#F6BC62';
  for (const [x, y] of [[-56, -62], [62, -92], [54, -56]]) {
    ctx.beginPath();
    ctx.roundRect(x, y, 10, 14, 5);
    ctx.fill();
  }
  glow(ctx, 0, -20, 130, '255 206 130', 0.5);
}

/** How they stand once they have come: 0 on the road, 1 at the house. */
function nearing(g: Game) {
  const t = Math.min(1, Math.max(0, (g.dist - (houseAt(g.road) - 560)) / 440));
  return t * t * (3 - 2 * t);
}

const SHADOWS: Partial<Record<HazardKind, number>> = { rock: 20, thorns: 23, jars: 18, tumbleweed: 13, guard: 13, hopGuard: 13, highGuard: 13, locusts: 34, arch: 38, lion: 24, rider: 34, devil: 16, robber: 13, fire: 17, arrows: 17, trash: 20, boulder: 15, highBoulder: 15 };

export function draw(ctx: Ctx, g: Game, view: View, still: boolean, pictures: Partial<Record<CardKey, HTMLCanvasElement>>) {
  const end = nearing(g);
  const house = houseAt(g.road);
  // At the house the view moves along, to put its door in the middle.
  // While the card is up over the house the scene glides aside, or down where there is no room, so that they can be seen clear of it.
  const t = g.phase === 'arrived' && g.given.length === g.men.length ? Math.max(0, Math.min(1, (g.time - g.gaveAt - 1.1) / 0.9)) : 0;
  const glide = t * t * (3 - 2 * t);
  const room = view.w > 600 && view.h > 420;
  // On a narrow screen it moves along a little for the horsemen behind them.
  const riders = horsemen(g);
  const lead = view.lead + Math.max(0, 168 - view.lead) * (riders.length > 0 ? 1 - (riders[0] - RIDES) / 500 : 0);
  const v = {
    ...view,
    lead: lead + (view.w / 2 - (house - g.dist) - lead) * end - (room ? 150 * glide : 0),
    ground: view.ground + (room ? 0 : (view.h - 22 - view.ground) * glide),
  };
  const x = (road: number) => v.lead + road - g.dist;

  // They come from the east, so the whole picture is turned over: ahead is to the left.
  ctx.save();
  ctx.translate(v.w, 0);
  ctx.scale(-1, 1);

  sky(ctx, v, g.time, still, DUSK);
  dunes(ctx, v, g.dist * 0.08, 120, 230, '#4B2549', '#84414F');
  middle(ctx, v, g.dist, house);
  dunes(ctx, v, g.dist * 0.5 + 300, 34, 170, '#3A1D38', '#8A4C4A');

  // The star goes before them, and comes to stand over the house.
  const skyX = view.w * 0.76;
  const skyY = Math.max(96, view.ground * 0.3);
  const starX = skyX + (x(house) - skyX) * end;
  const starY = skyY + (Math.min(v.ground * 0.36, v.ground - 210) - skyY) * end;
  const beat = still ? 1 : 1 + Math.sin(g.time * 2.2) * 0.04;
  glow(ctx, starX, starY, 170 * beat, '255 240 200', 0.6);
  if (end > 0) {
    ctx.globalAlpha = end;
    ctx.drawImage(starlight(), starX - BEAM, starY, BEAM * 2, v.ground - starY);
    ctx.globalAlpha = 1;
  }
  // There is more sky over a phone held upright, so the star is bigger there.
  const size = beat * Math.min(1.7, Math.max(1, view.ground / 480));
  at(ctx, starX, starY, () => {
    ctx.scale(size, size);
    path(ctx, STAR, '#FFF1C4');
  });

  sand(ctx, v, g.dist);
  g.road.roofs.forEach(({ from, to, top, cloud: soft }, i) => {
    if (x(to) < 0 || x(from) > v.w) return;
    if (soft) at(ctx, x(from), v.ground - top, () => cloud(ctx, to - from, still ? 0 : g.time, i));
    else at(ctx, x(from), v.ground, () => roof(ctx, to - from, top, i));
  });
  if (x(house) < v.w + 120) at(ctx, x(house), v.ground, () => journeysEnd(ctx));

  const chasms = g.hazards.filter((h) => h.kind === 'chasm');
  for (const h of chasms) if (x(h.x) > -90 && x(h.x) < v.w + 90) at(ctx, x(h.x), v.ground, () => chasm(ctx, chasmWidth(g.road) / 2, v.h - v.ground + 4));
  /** Whatever comes along the road leaps the chasms too. */
  const leaps = (road: number) => chasms.reduce((up, h) => Math.max(up, 46 * (1 - ((road - h.x) / (chasmWidth(g.road) * 0.72)) ** 2)), 0);
  for (const h of g.hazards) {
    if (h.kind !== 'trash' || x(h.x) < -60 || x(h.x) > v.w + 60) continue;
    const roof = g.road.roofs.find(({ from, to }) => h.x > from && h.x < to);
    at(ctx, x(h.x) + 13, v.ground - Math.min(118, (roof?.top ?? 114) - 48), () => windowPerson(ctx, tipped(g, h)));
  }
  for (const man of g.fallen) {
    // Anyone who fell behind sits down where he was.
    const mx = x(man.x);
    const my = v.ground - man.y;
    const down = g.time - man.at;
    if (man.pit) {
      if (down < 0.8) at(ctx, mx, my + 40 * down + 420 * down * down, () => wiseMan(ctx, man.gift, g.time * 30, 1), 3 * down);
    } else if (mx > -60) {
      const t = Math.min(1, (g.time - man.at) / 0.35);
      at(ctx, mx - 8, my + 2 * t, () => wiseMan(ctx, man.gift, 0, 0), -1.25 * t);
      const puff = Math.min(1, (g.time - man.at) / 0.7);
      for (let i = 0; i < 6; i++) circle(ctx, mx - 30 + i * 11, my - 4 - noise(i) * 16 * puff, 4 + 9 * puff, `rgb(226 178 130 / ${0.35 * (1 - puff)})`);
    }
    // He took another way, and waits on a roof further on, hopping to be seen.
    if (man.meeting !== null) {
      const place = meetingPlace(g, man.meeting);
      const hop = still ? 0 : Math.abs(Math.sin(g.time * 5)) * 7;
      const px = x(place.x);
      if (px > -60 && px < v.w + 120) {
        glow(ctx, px, v.ground - place.y - 24, 80, '255 240 200', 0.75);
        at(ctx, px, v.ground - place.y - hop, () => {
          ctx.scale(-1, 1);
          wiseMan(ctx, man.gift, 0, 0);
        });
      }
    }
  }

  for (const h of g.hazards) {
    const hx = x(h.x);
    if (hx < -60 || (hx > v.w + 60 && !isLobbed(h.kind))) continue;
    if (h.kind === 'chasm') continue;
    if (h.kind === 'trash' && tipped(g, h) < 1) {
      const t = tipped(g, h);
      const roof = g.road.roofs.find(({ from, to }) => h.x > from && h.x < to);
      const top = Math.min(118, (roof?.top ?? 114) - 48) + 6;
      if (t > 0) at(ctx, hx, v.ground - 8 - (top - 8) * (1 - t * t), () => trash(ctx, false), 4 * t);
      continue;
    }
    if (isLobbed(h.kind) && flown(g, h) < 1) {
      // Still in his hand, or in the air, with a mark on the ground where it is going to land.
      const t = flown(g, h);
      if (h.from === undefined || t <= 0) continue;
      ctx.strokeStyle = `rgb(255 150 70 / ${0.35 + 0.5 * t})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(hx, v.ground + 2, 26 - 9 * t, 5 - 1.5 * t, 0, 0, TAU);
      ctx.stroke();
      const [ax, ay] = [x(h.from) + (hx - x(h.from)) * t, v.ground - 54 * (1 - t) - 560 * t * (1 - t)];
      if (h.kind === 'fire') at(ctx, ax, ay, () => firePot(ctx, g.time), -5 * t);
      else for (const on of [-13, 0, 13]) at(ctx, ax + on, ay - on * 0.5, () => arrow(ctx, g.time), Math.atan2(560 * (2 * t - 1) + 54, hx - x(h.from)));
      continue;
    }
    if (h.kind === 'backSpears') {
      // It leaves the horseman's hand over the heads of the men, and is down to the front man's when it gets to him.
      const past = h.x - g.dist;
      if (past < -RIDES) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, 1.6 - past / 130));
      at(ctx, hx, v.ground - 33 - 38 * Math.max(0, -past / RIDES) ** 0.6, () => {
        ctx.scale(-1, 1);
        hazard(ctx, 'spears', g.time, 0, Math.min(1, 1 + past / RIDES + 0.4));
      });
      ctx.globalAlpha = 1;
      continue;
    }
    const { bottom } = HAZARDS[h.kind];
    const thrown = h.kind === 'lowSpear' || h.kind === 'spears';
    // A spear leaves the height of Herod's hand, and drops to its own.
    const leap = Math.max(0, 1 - ((h.x - g.dist) / 150) ** 2);
    const armed = g.hazards.some((other) => other.by === h.id && other.from === undefined);
    const out = h.kind === 'lion' ? leap : h.kind === 'robber' ? Number(armed) : thrown && g.herod ? Math.min(1, Math.max(0, (g.dist + g.herod.ahead - 20 - h.x) / 60)) : 1;
    const hop = hopping(g, h);
    const up = isGuard(h.kind) ? hop.up : h.kind === 'boulder' || h.kind === 'highBoulder' ? (still ? bottom : bounce(g, h)) : h.kind === 'lion' ? bottom * leap : isOverhead(h.kind) ? bottom : bottom ? bottom + 3 : 0;
    if (!thrown && leaps(h.x) === 0) shadow(ctx, hx, v.ground - h.base, SHADOWS[h.kind] ?? 0);
    at(ctx, hx, v.ground - h.base - up - (thrown ? 30 * (1 - out) : 0) - (h.pace > 0 && !up ? leaps(h.x) : 0), () => {
      // A guard bends down before he jumps.
      if (hop.crouch > 0) ctx.scale(1 + 0.12 * hop.crouch, 1 - 0.28 * hop.crouch);
      hazard(ctx, h.kind, g.time, h.x, out);
    });
  }
  for (const friend of g.friends) {
    const fx = x(friend.x);
    if (fx < -60 || fx > v.w + 60) continue;
    const walking = friend.met !== null && (friend.who === 'camel' || friend.stones > 0);
    const slot = (g.dist - friend.x) / SPACING;
    const y = walking && friend.who === 'shepherd' ? manAt(g, slot).y : 0;
    if (friend.met === null) glow(ctx, fx, v.ground - 26, 70, '255 240 200', 0.6);
    shadow(ctx, fx, v.ground - floorUnder(g, friend.x, y), friend.who === 'camel' ? 26 : 12);
    const hop = friend.who === 'camel' && walking ? leaps(friend.x) + (still ? 0 : Math.abs(Math.sin(g.time * 13)) * 6) : 0;
    at(ctx, fx, v.ground - y - hop, () => {
      if (friend.who === 'camel') camel(ctx);
      else shepherd(ctx, walking ? friend.x / 9 : 0, Math.max(0, 1 - (g.time - friend.slungAt) / 0.35));
    });
  }
  for (const stone of g.loose) {
    const sx = x(stone.x);
    if (sx < -30 || sx > v.w + 30) continue;
    const sy = v.ground - stone.y + (still ? 0 : Math.sin(g.time * 3 + stone.x) * 2);
    glow(ctx, sx, sy, 24, '255 236 180', 0.8);
    circle(ctx, sx, sy, 5.4, '#FFF1C4');
    circle(ctx, sx + 1.6, sy + 1.8, 2.2, '#D9BE8C');
  }
  for (const { x: cx, bottom, card } of g.cards) {
    const hx = x(cx);
    if (hx < -40 || hx > v.w + 40) continue;
    const middle = v.ground - bottom - CARD_HEIGHT / 2 + (still ? 0 : Math.sin(g.time * 2.6 + cx) * 3);
    const width = CARD_HEIGHT * 0.697;
    glow(ctx, hx, middle, 62, '255 236 180', 0.9);
    ctx.fillStyle = '#FFF1C4';
    ctx.beginPath();
    ctx.roundRect(hx - width / 2 - 1.5, middle - CARD_HEIGHT / 2 - 1.5, width + 3, CARD_HEIGHT + 3, 3);
    ctx.fill();
    const picture = pictures[card];
    if (picture)
      at(ctx, hx, middle, () => {
        ctx.scale(-1, 1);
        ctx.drawImage(picture, -width / 2, -CARD_HEIGHT / 2, width, CARD_HEIGHT);
      });
  }
  riders.forEach((back, i) => {
    const rx = x(g.dist - back);
    if (rx < -60) return;
    // How far he has drawn back his arm for what he throws next.
    const spears = i === 0 ? g.hazards.filter((h) => h.kind === 'backSpears').map((h) => 1 - (g.dist - RIDES - h.x) / (-(1 + h.pace) * g.speed) / 0.6) : [];
    const arrows = i === riders.length - 1 ? g.hazards.filter((h) => h.kind === 'arrows').map((h) => 1 + flown(g, h) / 0.6) : [];
    const drawn = (all: number[]) => Math.max(0, ...all.filter((t) => t <= 1));
    shadow(ctx, rx, v.ground, 34);
    at(ctx, rx, v.ground - leaps(g.dist - back), () => horseman(ctx, g.dist / 26 + i * 2, g.time, drawn(spears), drawn(arrows)));
  });
  if (g.herod) {
    const { ahead, windup, volley, crown } = g.herod;
    const hx = x(g.dist + ahead);
    if (hx < v.w + 80) {
      shadow(ctx, hx, v.ground, 24);
      shadow(ctx, hx + 80, v.ground, 40);
    }
    if (hx < v.w + 80) at(ctx, hx, v.ground - leaps(g.dist + ahead), () => herod(ctx, g.time, windup === null ? 0 : 1 - windup / 0.55, volley, crown));
  }

  for (const stone of g.flying) {
    const sx = x(stone.x);
    const sy = v.ground - stone.y;
    at(ctx, sx, sy, () => line(ctx, 'M -20 1 H -6', 'rgb(255 244 205 / 0.5)', 2));
    circle(ctx, sx, sy, 4.2, '#FFF1C4');
  }
  // What a stone hit goes tumbling off.
  for (const { what, x: kx, y, at: when } of g.knocked) {
    const t = g.time - when;
    ctx.globalAlpha = Math.max(0, 1 - t);
    at(ctx, x(kx) + 190 * t, v.ground - y - 20 - 260 * t + 620 * t * t, () => {
      if (what === 'crown') path(ctx, CROWN, '#FFCF52');
      else at(ctx, 0, 20, () => hazard(ctx, what, g.time, 0, null));
    }, 7 * t);
    ctx.globalAlpha = 1;
    if (t < 0.25) glow(ctx, x(kx), v.ground - y - 22, 40 + 120 * t, '255 244 205', 1 - t * 4);
  }

  // Angel of the Lord: a shaft of light where the enemy stood.
  const strike = g.struck ? (g.time - g.struck.at) / 0.8 : 1;
  if (g.struck && strike < 1) {
    const sx = x(g.struck.x);
    const foot = v.ground - g.struck.y;
    const wide = 34 * (1 - strike) + 4;
    const shaft = ctx.createLinearGradient(sx - wide, 0, sx + wide, 0);
    shaft.addColorStop(0, 'rgb(255 244 205 / 0)');
    shaft.addColorStop(0.5, `rgb(255 250 228 / ${1 - strike})`);
    shaft.addColorStop(1, 'rgb(255 244 205 / 0)');
    ctx.fillStyle = shaft;
    ctx.fillRect(sx - wide, 0, wide * 2, foot);
    glow(ctx, sx, foot - 20, 110, '255 246 215', 1 - strike);
  }

  // The last man first, so the one in front is on top. They blink while nothing can touch them.
  if (g.phase !== 'lost' && g.safe > 0 && Math.floor(g.safe * 9) % 2 === 1) ctx.globalAlpha = 0.45;
  for (const man of [...g.men].reverse()) {
    const { y, crouch, air } = manAt(g, man.slot);
    const mx = v.lead - man.slot * SPACING;
    const floor = floorUnder(g, g.dist - man.slot * SPACING, y);
    shadow(ctx, mx, v.ground - floor, Math.max(5, 13 - (y - floor) * 0.06));
    if (g.phase === 'arrived') {
      // Each goes down on his knee to lay his gift, and they all do when told to.
      const kneel = Math.max(crouch, givingAt(g, g.men.indexOf(man)) * (1 - air));
      at(ctx, mx, v.ground - y, () => wiseMan(ctx, man.gift, 0, air, g.given.includes(man.gift) ? 'empty' : 'full', kneel, false, KNEELING));
    } else at(ctx, mx, v.ground - y, () => wiseMan(ctx, man.gift, g.dist / 9 + GIFTS.indexOf(man.gift) * 1.3, air, 'full', crouch));
  }
  ctx.globalAlpha = 1;
  for (const push of g.pushes) {
    const t = (g.time - push.at) / 0.34;
    if (t >= 1) continue;
    ctx.strokeStyle = `rgb(255 241 196 / ${0.8 * (1 - t)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x(push.x), v.ground - push.y, 8 + 26 * t, 3 + 7 * t, 0, 0, TAU);
    ctx.stroke();
  }
  g.given.forEach((kind, i) => {
    const gx = x(house) - 16 + i * 17;
    glow(ctx, gx, v.ground - 7, 26, '255 236 180', 0.8);
    at(ctx, gx, v.ground - 7, () => gift(ctx, kind));
  });
  if (g.shield > 0 && (g.shield > 1.5 || Math.floor(g.shield * 8) % 2 === 0)) {
    for (const { slot } of g.men) {
      ctx.beginPath();
      ctx.arc(v.lead - slot * SPACING + 2, v.ground - manAt(g, slot).y - 23, 29, 0, TAU);
      ctx.fillStyle = 'rgb(255 196 90 / 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgb(255 222 150 / 0.9)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  const met = g.met === null ? 1 : (g.time - g.met) / 0.9;
  if (met < 1) glow(ctx, v.lead - SPACING / 2, v.ground - g.y - 24, 60 + 80 * met, '255 240 200', 0.9 * (1 - met));

  ctx.restore();

  // The gifts still with them.
  GIFTS.forEach((kind, i) => {
    ctx.globalAlpha = g.men.some((man) => man.gift === kind) && !g.given.includes(kind) ? 1 : 0.18;
    at(ctx, 24 + i * 27, 28, () => {
      ctx.scale(1.35, 1.35);
      gift(ctx, kind);
    });
  });
  ctx.globalAlpha = 1;
}
