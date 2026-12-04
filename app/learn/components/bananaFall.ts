// Bananas falling on BaboonyTim, the easter egg for when he has been tapped
// too often. A small 2D simulation in shares of his (square) drawing: 0,0 is
// its top-left and 1,1 its bottom-right. Gravity pulls them down, they bounce
// off his head and then off the ground he sits on, and they rock to rest
// there. No React and no DOM here, so it is tested in node.

import { ART_SIZE, HEAD_ART } from './baboonyTimGaze';

/** A banana's width, as a share of his. Drawn in a square (public/learn/banana.svg). */
export const BANANA_SIZE = 0.22;
export const BANANA_SRC = '/learn/banana.svg';

/** The ground he sits on: the bottom of his feet in the drawing. */
export const FLOOR = 0.92;
/** His head, as a circle (without the ears and the tuft of hair), measured from the drawing. */
export const HEAD = { x: 0.5, y: 0.325, r: 0.2 };

/** From a banana's middle down to its belly lying flat, and out to a tip. */
const HALF_THICK = 0.22 * BANANA_SIZE;
const HALF_LONG = 0.45 * BANANA_SIZE;

/**
 * The ground under the head alone (a phone's lessons): one banana's thickness
 * below its drawing, so those at rest do not hide his mouth.
 */
export const HEAD_FLOOR = (HEAD_ART.top + HEAD_ART.height) / ART_SIZE + 2 * HALF_THICK;

/** His widths per second, per second. Gravity, taking him as about 70 cm tall. */
const GRAVITY = 14;
/** How much speed a bounce keeps. */
const HEAD_BOUNCE = 0.45;
const FLOOR_BOUNCE = 0.22;
/** A bounce off the ground slower than this would be too small to see: the banana stays down. */
const SETTLE_SPEED = 0.25;
/** A hit on his head slower than this is a banana sliding off him, not a bonk. */
const BONK_SPEED = 0.8;
/** Pushes a banana off his head sideways, so none balances on top. */
const ROLL_OFF = 0.35;
/** Lying on the ground it rocks on its belly: a damped spring towards lying flat. */
const ROCK_STIFFNESS = 90;
const ROCK_DAMPING = 7;
/** How fast it stops sliding along the ground, per second. */
const GROUND_FRICTION = 6;
/** It stays between these, so it never leaves his box sideways. */
const WALLS = [0.06, 0.94];

export interface Banana {
  /** Its middle. */
  x: number;
  y: number;
  /** Per second. */
  vx: number;
  vy: number;
  /** Degrees clockwise. At 0 it lies curve down, as drawn. */
  angle: number;
  /** Degrees per second. */
  spin: number;
  /** Down on the ground for good: done bouncing, it only rocks and slides to a stop. */
  grounded: boolean;
}

/** How far below its middle a banana reaches, at an angle: its belly lying flat, a tip on its end. */
export function reachBelow(angle: number): number {
  const s = Math.sin((angle * Math.PI) / 180);
  return HALF_THICK + (HALF_LONG - HALF_THICK) * s * s;
}

/** The nearest way to lie still: curve down (0) or curve up on its tips (180), give or take turns. */
const restAngle = (angle: number) => Math.round(angle / 180) * 180;

/** A banana let go at height `fromY`, somewhere over him, turning as it falls. */
export function dropBanana(fromY: number, random: () => number = Math.random): Banana {
  return {
    x: 0.12 + random() * 0.76,
    y: fromY,
    vx: (random() - 0.5) * 0.4,
    vy: 0,
    angle: random() * 360,
    spin: (random() - 0.5) * 720,
    grounded: false,
  };
}

/** A banana let go straight over his head, so it is sure to bonk him. */
export function dropOnHead(fromY: number, random: () => number = Math.random): Banana {
  return { ...dropBanana(fromY, random), x: HEAD.x + (random() - 0.5) * 0.1, vx: 0 };
}

/** Where the banana is `dt` seconds on, and whether it bonked him on the head on the way. */
export function stepBanana(was: Banana, dt: number, floor = FLOOR): { banana: Banana; bonked: boolean } {
  let { x, y, vx, vy, angle, spin, grounded } = was;
  let bonked = false;
  x += vx * dt;

  if (grounded) {
    // It rocks on its belly towards lying still, and follows the ground as it rocks.
    spin += (-ROCK_STIFFNESS * (angle - restAngle(angle)) - ROCK_DAMPING * spin) * dt;
    angle += spin * dt;
    vx *= Math.exp(-GROUND_FRICTION * dt);
    y = floor - reachBelow(angle);
  } else {
    vy += GRAVITY * dt;
    y += vy * dt;
    angle += spin * dt;

    // His head.
    const dx = x - HEAD.x;
    const dy = y - HEAD.y;
    const distance = Math.hypot(dx, dy) || 1e-6;
    const touching = HEAD.r + HALF_THICK;
    if (distance < touching) {
      const nx = dx / distance;
      const ny = dy / distance;
      const into = vx * nx + vy * ny;
      if (into < 0) {
        vx -= (1 + HEAD_BOUNCE) * into * nx;
        vy -= (1 + HEAD_BOUNCE) * into * ny;
        const side = Math.abs(nx) > 0.05 ? Math.sign(nx) : Math.sign(spin) || 1;
        vx += side * ROLL_OFF;
        spin += side * 240;
        bonked = -into > BONK_SPEED;
      }
      x = HEAD.x + nx * touching;
      y = HEAD.y + ny * touching;
    }

    // The ground.
    const ground = floor - reachBelow(angle);
    if (y >= ground) {
      y = ground;
      vx *= 0.7;
      const rebound = vy * FLOOR_BOUNCE;
      if (rebound > SETTLE_SPEED) {
        vy = -rebound;
        spin *= 0.5;
      } else {
        vy = 0;
        grounded = true;
      }
    }
  }

  // The sides of his box.
  if (x < WALLS[0] || x > WALLS[1]) {
    x = Math.min(WALLS[1], Math.max(WALLS[0], x));
    vx = -vx * 0.4;
  }

  return { banana: { x, y, vx, vy, angle, spin, grounded }, bonked };
}

/** Lying still on the ground: nothing left to move. */
export function atRest(b: Banana): boolean {
  return (
    b.grounded &&
    Math.abs(b.vx) < 0.005 &&
    Math.abs(b.spin) < 3 &&
    Math.abs(b.angle - restAngle(b.angle)) < 0.5
  );
}
