import { CARD_HEIGHT, GIFTS, HAZARDS, HOUSE_X, LEGS, ROOFS, SPACING, ducksAt, floorUnder, heightAt, isOverhead, meetingPlace, type CardKey, type Game, type Gift, type HazardKind } from './game';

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

type Colours = [string, string, string, string];
const NIGHT: Colours = ['#040817', '#0A1230', '#1A2657', '#33407A'];
/** The last of the sunset, over the desert. */
const DUSK: Colours = ['#080920', '#1E1440', '#5E2C50', '#C4654A'];

export function sky(ctx: Ctx, v: View, time: number, still: boolean, colours = NIGHT) {
  const g = ctx.createLinearGradient(0, 0, 0, v.ground);
  [0, 0.5, 0.85, 1].forEach((stop, i) => g.addColorStop(stop, colours[i]));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, v.w, v.h);
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 130; i++) {
    const twinkle = i % 9 === 0 && !still ? 0.55 + 0.45 * Math.sin(time * 1.7 + i) : 1;
    ctx.globalAlpha = (0.25 + noise(i + 400) * 0.6) * twinkle;
    const r = 0.5 + noise(i + 800) ** 3 * 1.1;
    ctx.beginPath();
    ctx.arc(noise(i) * v.w, noise(i + 200) ** 1.3 * v.ground * 0.85, r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---- The land ---- */

export function hills(ctx: Ctx, v: View, shift: number, base: number, size: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, v.h);
  for (let x = 0; x <= v.w + 12; x += 12) {
    const at = (x + shift) / size;
    ctx.lineTo(x, v.ground - base - (Math.sin(at) + Math.sin(at * 0.43 + 2) * 0.8) * base * 0.38);
  }
  ctx.lineTo(v.w + 12, v.h);
  ctx.fill();
}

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
function dunes(ctx: Ctx, v: View, shift: number, height: number, size: number, shade: string, light: string) {
  const { ground } = v;
  const first = Math.floor(shift / size) - 1;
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
const BUTTE = 'M -70 6 L -58 -40 L -50 -42 L -46 -92 L -20 -96 L -16 -88 L 12 -90 L 18 -100 L 44 -97 L 48 -46 L 60 -42 L 72 6 Z';
const BUTTE_LIT = 'M 18 -100 L 44 -97 L 48 -46 L 60 -42 L 72 6 H 40 L 30 -44 L 20 -50 Z';

/** What they pass in the middle distance: palms, standing rocks, other caravans, and at last the houses of Bethlehem. */
function middle(ctx: Ctx, v: View, dist: number) {
  const x = (m: number) => v.lead + m - dist * FAR;
  const seen = (sx: number) => sx > -140 && sx < v.w + 140;
  const y = v.ground - 14;
  const village = HOUSE_X * FAR - 420;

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

/** A camel facing right, or the shape of one far off in a single colour. */
export function camel(ctx: Ctx, far?: string) {
  ctx.strokeStyle = far ?? '#8A6242';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const x of [-17, -11, 12, 18]) {
    ctx.beginPath();
    ctx.moveTo(x, -26);
    ctx.lineTo(x, -1);
    ctx.stroke();
  }
  path(ctx, 'M -23 -27 C -24 -40 -12 -39 -8 -46 C -3 -55 5 -54 8 -45 C 12 -38 20 -40 24 -34 C 30 -34 31 -48 33 -56 C 35 -62 46 -61 48 -56 C 48 -52 42 -52 39 -52 C 38 -38 36 -26 22 -23 C 8 -20 -16 -20 -23 -27 Z', far ?? '#A87A52');
  if (far) return;
  path(ctx, 'M -12 -41 C -6 -50 8 -50 13 -41 L 10 -28 H -9 Z', '#A3262E');
  circle(ctx, 40, -57, 1.1, '#1A1020');
}

/** Sand, with ripples that show it going by. */
function sand(ctx: Ctx, v: View, dist: number) {
  const { ground } = v;
  const g = ctx.createLinearGradient(0, ground, 0, ground + 110);
  g.addColorStop(0, '#C48A58');
  g.addColorStop(0.1, '#9A6248');
  g.addColorStop(0.5, '#5A3440');
  g.addColorStop(1, '#241527');
  ctx.fillStyle = g;
  ctx.fillRect(0, ground, v.w, v.h - ground);
  ctx.fillStyle = 'rgb(255 226 170 / 0.55)';
  ctx.fillRect(0, ground, v.w, 1.4);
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

export function road(ctx: Ctx, v: View, dist: number) {
  const { ground } = v;
  const g = ctx.createLinearGradient(0, ground, 0, ground + 90);
  g.addColorStop(0, '#2A2F55');
  g.addColorStop(0.12, '#171D3E');
  g.addColorStop(1, '#070B1D');
  ctx.fillStyle = g;
  ctx.fillRect(0, ground, v.w, v.h - ground);
  ctx.fillStyle = 'rgb(255 236 190 / 0.28)';
  ctx.fillRect(0, ground, v.w, 1.4);
  // Stones and ruts, so the ground is seen to go by.
  const first = Math.floor((dist - v.lead) / 46);
  for (let i = first; i < first + v.w / 46 + 2; i++) {
    const n = noise(i + 7);
    ctx.fillStyle = n > 0.5 ? 'rgb(190 200 245 / 0.13)' : 'rgb(3 6 18 / 0.5)';
    ctx.beginPath();
    ctx.ellipse(v.lead + i * 46 + n * 30 - dist, ground + 9 + noise(i + 3) * 34, 4 + n * 9, 1.6, 0, 0, TAU);
    ctx.fill();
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
      ctx.fillStyle = ['#543A3C', '#5C2F3E', '#36454F'][Math.floor(noise(x + n) * 3)];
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
    wall.addColorStop(0, '#8E4F4C');
    wall.addColorStop(1, '#4A2740');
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
    for (let y = 24, i = 0; y < top - 8; y += 17 + noise(i + n) * 9, i++) {
      ctx.fillStyle = i % 2 ? 'rgb(255 190 130 / 0.13)' : 'rgb(38 14 38 / 0.24)';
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

/** A wise man walking right, his feet at the origin. `stride` turns his legs. */
export function wiseMan(ctx: Ctx, kind: Gift, stride: number, inAir: boolean, hands: 'full' | 'empty' = 'full') {
  const { robe, cloak } = ROBES[kind];
  const swing = inAir ? 5 : Math.sin(stride) * 5;
  const lift = inAir ? 0 : Math.abs(Math.cos(stride)) * 1.6;
  ctx.fillStyle = '#4A2D1C';
  for (const side of [1, -1]) {
    ctx.beginPath();
    ctx.ellipse(1 + swing * side, -2 - (side > 0 ? lift : 0), 4.4, 2.2, 0, 0, TAU);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(0, -lift);
  // His cloak blows out behind him, more in the air.
  const back = -13 - (inAir ? 7 : Math.sin(stride + 1) * 2);
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(3, -31);
  ctx.quadraticCurveTo(-9, -30, back, -5 - (inAir ? 6 : 0));
  ctx.lineTo(4, -3);
  ctx.fill();
  path(ctx, 'M -5 -30 C 2 -33 7 -30 8 -24 L 11 -4 C 4 -2 -4 -2 -8 -4 Z', robe);
  path(ctx, 'M -6 -31 C -1 -33 3 -32 4 -29 L 0 -4 L -9 -4 Z', cloak);
  // The light of the star on him.
  line(ctx, 'M 8 -25 L 11 -5', 'rgb(255 244 205 / 0.8)', 1.2);
  circle(ctx, 3, -36, 6.4, SKIN);
  const beard = kind === 'gold' ? '#EDE8DC' : kind === 'frankincense' ? '#4B2E1E' : '#17120F';
  path(ctx, 'M -2 -35 C 1 -33 6 -34 9.4 -36 C 10 -31 8 -26 4 -25 C 0 -27 -2 -31 -2 -35 Z', beard);
  circle(ctx, 6.4, -37.6, 0.95, '#1A1020');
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
  line(ctx, 'M 1 -26 C 4 -21 8 -20 12 -21', cloak, 5);
  circle(ctx, 13, -21, 2.2, SKIN);
  if (hands === 'full') at(ctx, 16, -26, () => gift(ctx, kind));
  ctx.restore();
}

/** One of Herod's guards, facing left with his spear down. */
export function guard(ctx: Ctx, stride: number) {
  const swing = Math.sin(stride) * 4;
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
  line(ctx, 'M 12 -20 L -20 -25', '#8A6237', 2.4);
  path(ctx, 'M -19 -28 L -30 -26.6 L -19 -22 Z', '#E8EDF7');
  path(ctx, 'M -11 -30 C -3 -32 4 -30 4 -30 C 5 -20 1 -12 -4 -9 C -9 -13 -12 -20 -11 -30 Z', '#8E1B26');
  circle(ctx, -3.6, -21, 2.6, '#E3B765');
}

function spear(ctx: Ctx) {
  line(ctx, 'M -16 0 H 24', '#A87A45', 2.6);
  path(ctx, 'M -14 -4.4 L -27 0 L -14 4.4 Z', '#F2F5FC');
  path(ctx, 'M 18 -3.6 L 27 -3.6 L 23 0 L 27 3.6 L 18 3.6 Z', '#C2323A');
  line(ctx, 'M 32 -2 H 50 M 34 2.6 H 44', 'rgb(255 255 255 / 0.3)', 1.2);
}

const CROWN = 'M -8 5 L -10 -7 L -4.4 -1 L 0 -10 L 4.4 -1 L 10 -7 L 8 6 C 3 3 -3 3 -8 5 Z';

/** Herod the Great, looking back out of his chariot at them. `wind` goes from 0 to 1 as he draws his arm back. */
function herod(ctx: Ctx, time: number, wind: number, volley: boolean, crown: boolean) {
  const bounce = Math.sin(time * 17) * 1.2;
  // The horse.
  at(ctx, 76, bounce * 0.8, () => {
    const gallop = time * 13;
    ctx.strokeStyle = '#3A2130';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    [-18, -11, 18, 25].forEach((x, i) => {
      const a = Math.sin(gallop + i * 1.7) * 9;
      ctx.beginPath();
      ctx.moveTo(x, -26);
      ctx.quadraticCurveTo(x + a * 0.2 + 3, -14, x + a, -2);
      ctx.stroke();
    });
    path(ctx, 'M -28 -36 C -22 -46 12 -44 22 -44 C 30 -52 36 -64 46 -68 L 47 -73 L 51 -67 C 58 -62 63 -56 64 -51 C 61 -47 56 -48 50 -52 C 44 -46 40 -34 32 -26 C 18 -20 -16 -20 -26 -25 C -30 -28 -30 -33 -28 -36 Z', '#4B2C3C');
    path(ctx, 'M 22 -44 C 28 -58 36 -68 46 -70 C 40 -60 34 -50 26 -42 Z M -27 -36 C -40 -36 -42 -24 -40 -14 C -34 -20 -32 -28 -26 -30 Z', '#22131C');
    circle(ctx, 53, -61, 1.3, '#F7E6C2');
    path(ctx, 'M -10 -44 H 8 L 10 -26 H -12 Z', '#8E1B26');
  });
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

function hazard(ctx: Ctx, kind: HazardKind, time: number, near: boolean) {
  if (kind === 'rock') {
    path(ctx, 'M -17 1 L -13 -13 L -3 -21 L 9 -17 L 16 -5 L 17 1 Z', '#6B5168');
    path(ctx, 'M -3 -21 L 9 -17 L 16 -5 L 17 1 L 6 -6 Z', '#C79A8A');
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
    at(ctx, 0, -14 - (near ? Math.abs(Math.sin(time * 9)) * 5 : 0), () => {
      circle(ctx, 0, 0, 13, 'rgb(74 42 34 / 0.55)');
      line(ctx, 'M -13 0 C -8 -14 8 -14 13 0 C 8 14 -8 14 -13 0 M 0 -13 C 13 -7 13 7 0 13 C -13 7 -13 -7 0 -13 M -10 -9 C 2 -6 7 2 9 10 M 10 -9 C 2 -4 -6 2 -9 10 M -5 -12 C -3 -2 3 4 12 5', '#E0B070', 1.7);
    }, near ? -time * 9 : 0);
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
    path(ctx, 'M -30 -34 L -12 -62 L 8 -96 L 34 -110 L 24 -80 L 4 -50 L -14 -28 Z', '#C98660');
    line(ctx, 'M -20 -20 L 20 -26 L 52 -22 M 2 -52 L 30 -58 L 56 -52', 'rgb(38 14 38 / 0.35)', 3);
    line(ctx, 'M -35 -2 L -16 -4 L 6 2 L 30 -5 L 54 0', '#FFD9A0', 1.6);
  } else if (kind === 'guard') guard(ctx, near ? time * 11 : 0);
  else {
    spear(ctx);
    if (kind === 'spears') for (const up of [26, 52]) at(ctx, 0, -up, () => spear(ctx));
  }
}

/** The house at the end of the road, its door full of light. The middle of the doorstep is at the origin. */
function journeysEnd(ctx: Ctx) {
  path(ctx, 'M -78 2 V -84 H 46 V -112 H 92 V 2 Z', '#5A3348');
  path(ctx, 'M -83 -90 H 50 V -82 H -83 Z M 42 -118 H 97 V -110 H 42 Z', '#8A5150');
  path(ctx, 'M -19 1 V -42 C -19 -62 19 -62 19 -42 V 1 Z', '#0A1029');
  const g = ctx.createRadialGradient(0, -20, 2, 0, -20, 46);
  g.addColorStop(0, '#FFF4D0');
  g.addColorStop(0.5, '#F9C468');
  g.addColorStop(1, '#C67A30');
  ctx.fillStyle = g;
  ctx.fill(shape('M -15 1 V -42 C -15 -57 15 -57 15 -42 V 1 Z'));
  path(ctx, 'M -56 -62 H -46 V -48 H -56 Z M 62 -92 H 72 V -78 H 62 Z M 54 -56 H 64 V -42 H 54 Z', '#F6BC62');
  glow(ctx, 0, -20, 130, '255 206 130', 0.5);
}

/** How they stand once they have come: 0 on the road, 1 at the house. */
function nearing(g: Game) {
  const t = Math.min(1, Math.max(0, (g.dist - (HOUSE_X - 560)) / 440));
  return t * t * (3 - 2 * t);
}

export function draw(ctx: Ctx, g: Game, view: View, still: boolean, pictures: Record<CardKey, HTMLImageElement>) {
  const end = nearing(g);
  // At the house the view moves along, to put its door in the middle.
  const v = { ...view, lead: view.lead + (view.w / 2 - (HOUSE_X - g.dist) - view.lead) * end };
  const x = (road: number) => v.lead + road - g.dist;

  // They come from the east, so the whole picture is turned over: ahead is to the left.
  ctx.save();
  ctx.translate(v.w, 0);
  ctx.scale(-1, 1);

  sky(ctx, v, g.time, still, DUSK);
  dunes(ctx, v, g.dist * 0.08, 120, 230, '#4B2549', '#84414F');
  middle(ctx, v, g.dist);
  dunes(ctx, v, g.dist * 0.5 + 300, 34, 170, '#3A1D38', '#8A4C4A');

  // The star goes before them, and comes to stand over the house.
  const skyX = view.w * 0.76;
  const skyY = Math.max(96, view.ground * 0.3);
  const starX = skyX + (x(HOUSE_X) - skyX) * end;
  const starY = skyY + (Math.min(v.ground * 0.36, v.ground - 210) - skyY) * end;
  const beat = still ? 1 : 1 + Math.sin(g.time * 2.2) * 0.04;
  glow(ctx, starX, starY, 170 * beat, '255 240 200', 0.6);
  if (end > 0) {
    // Three beams, one inside the other, for a soft edge.
    const beam = ctx.createLinearGradient(0, starY, 0, v.ground);
    beam.addColorStop(0, `rgb(255 240 205 / ${0.2 * end})`);
    beam.addColorStop(1, `rgb(255 214 150 / ${0.07 * end})`);
    ctx.fillStyle = beam;
    for (const wide of [44, 60, 76]) {
      ctx.beginPath();
      ctx.moveTo(starX, starY);
      ctx.lineTo(starX + wide, v.ground);
      ctx.lineTo(starX - wide, v.ground);
      ctx.fill();
    }
  }
  // There is more sky over a phone held upright, so the star is bigger there.
  const size = beat * Math.min(1.7, Math.max(1, view.ground / 480));
  at(ctx, starX, starY, () => {
    ctx.scale(size, size);
    path(ctx, STAR, '#FFF1C4');
  });

  sand(ctx, v, g.dist);
  ROOFS.forEach(({ from, to, top }, i) => {
    if (x(to) > 0 && x(from) < v.w) at(ctx, x(from), v.ground, () => roof(ctx, to - from, top, i));
  });
  if (x(HOUSE_X) < v.w + 120) at(ctx, x(HOUSE_X), v.ground, () => journeysEnd(ctx));

  for (const man of g.fallen) {
    // Anyone who fell behind sits down where he was.
    const mx = x(man.x);
    const my = v.ground - man.y;
    if (mx > -60) {
      const t = Math.min(1, (g.time - man.at) / 0.35);
      at(ctx, mx - 8, my + 2 * t, () => wiseMan(ctx, man.gift, 0, false), -1.25 * t);
      const puff = Math.min(1, (g.time - man.at) / 0.7);
      for (let i = 0; i < 6; i++) circle(ctx, mx - 30 + i * 11, my - 4 - noise(i) * 16 * puff, 4 + 9 * puff, `rgb(200 205 235 / ${0.35 * (1 - puff)})`);
    }
    // He took another way, and waits on a roof further on, hopping to be seen.
    if (man.meeting !== null) {
      const place = meetingPlace(man.meeting);
      const hop = still ? 0 : Math.abs(Math.sin(g.time * 5)) * 7;
      const px = x(place.x);
      if (px > -60 && px < v.w + 120) {
        glow(ctx, px, v.ground - place.y - 24, 80, '255 240 200', 0.75);
        at(ctx, px, v.ground - place.y - hop, () => {
          ctx.scale(-1, 1);
          wiseMan(ctx, man.gift, 0, false);
        });
      }
    }
  }

  for (const h of g.hazards) {
    const hx = x(h.x);
    if (hx < -60 || hx > v.w + 60) continue;
    const { bottom } = HAZARDS[h.kind];
    if (h.kind === 'locusts') {
      ctx.fillStyle = 'rgb(20 8 22 / 0.35)';
      ctx.beginPath();
      ctx.ellipse(hx, v.ground - h.base + 3, 34, 4, 0, 0, TAU);
      ctx.fill();
    }
    at(ctx, hx, v.ground - h.base - (isOverhead(h.kind) ? bottom : bottom ? bottom + 3 : 0), () => hazard(ctx, h.kind, g.time, h.base === 0 && h.x - g.dist < 430));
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
    if (picture.complete && picture.naturalWidth)
      at(ctx, hx, middle, () => {
        ctx.scale(-1, 1);
        ctx.drawImage(picture, -width / 2, -CARD_HEIGHT / 2, width, CARD_HEIGHT);
      });
  }
  if (g.herod) {
    const { ahead, windup, volley, crown } = g.herod;
    const hx = x(g.dist + ahead);
    if (hx < v.w + 80) at(ctx, hx, v.ground, () => herod(ctx, g.time, windup === null ? 0 : 1 - windup / 0.55, volley, crown));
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
      else at(ctx, 0, 20, () => hazard(ctx, what, g.time, false));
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
  const pushed = g.push ? (g.time - g.push.at) / 0.34 : 1;
  for (const [i, man] of [...g.men.entries()].reverse()) {
    let y = heightAt(g, man.slot);
    let mx = v.lead - man.slot * SPACING;
    const floor = floorUnder(g.dist - man.slot * SPACING, y);
    let inAir = y > floor + 1;
    ctx.fillStyle = 'rgb(3 6 18 / 0.45)';
    ctx.beginPath();
    ctx.ellipse(mx, v.ground - floor + 2, Math.max(5, 13 - (y - floor) * 0.06), 2.6, 0, 0, TAU);
    ctx.fill();
    // The one who gives the push is under the front man's feet for a moment, then drops back into line.
    if (g.push && i === g.push.slot && pushed < 1) {
      const there = (1 - pushed) ** 2;
      mx += (x(g.push.x) - mx) * there;
      y += (Math.max(0, g.push.y - 42) - y) * there;
      inAir = true;
    }
    // At the house, each kneels when his gift is laid down.
    if (g.given.includes(man.gift)) {
      at(ctx, mx, v.ground, () => {
        ctx.scale(1, 0.8);
        wiseMan(ctx, man.gift, 0, false, 'empty');
      }, 0.22);
      continue;
    }
    if (ducksAt(g, man.slot)) {
      at(ctx, mx, v.ground - y, () => {
        ctx.scale(1.12, 0.56);
        wiseMan(ctx, man.gift, g.dist / 9 + i * 1.3, false);
      }, 0.12);
      continue;
    }
    at(ctx, mx, v.ground - y, () => wiseMan(ctx, man.gift, g.phase === 'arrived' ? 0 : g.dist / 9 + GIFTS.indexOf(man.gift) * 1.3, inAir));
  }
  ctx.globalAlpha = 1;
  if (g.push && pushed < 1) {
    ctx.strokeStyle = `rgb(255 241 196 / ${0.8 * (1 - pushed)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x(g.push.x), v.ground - g.push.y, 8 + 26 * pushed, 3 + 7 * pushed, 0, 0, TAU);
    ctx.stroke();
  }
  g.given.forEach((kind, i) => {
    const gx = x(HOUSE_X) - 16 + i * 17;
    glow(ctx, gx, v.ground - 7, 26, '255 236 180', 0.8);
    at(ctx, gx, v.ground - 7, () => gift(ctx, kind));
  });
  if (g.shield > 0 && (g.shield > 1.5 || Math.floor(g.shield * 8) % 2 === 0)) {
    for (const { slot } of g.men) {
      ctx.beginPath();
      ctx.arc(v.lead - slot * SPACING + 2, v.ground - heightAt(g, slot) - 23, 29, 0, TAU);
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
    ctx.globalAlpha = g.men.some((man) => man.gift === kind) ? 1 : 0.18;
    at(ctx, 24 + i * 27, 28, () => {
      ctx.scale(1.35, 1.35);
      gift(ctx, kind);
    });
  });
  ctx.globalAlpha = 1;
}
