// Where BaboonyTim's eyes are in his drawings, and how far they turn towards a
// pointer. No React here so it can be tested in node. The numbers were measured
// from the drawings; if one is drawn again, a test says whether they still fit.

import { POINTING_FRAME, frameSetFor } from './baboonyTimFrames';

/** The square the numbers are measured in. A body frame is this shape. */
export const ART_SIZE = 1000;

/**
 * The part of the drawing the head-alone frames show, in drawing units. Half of
 * HEAD_CROP in scripts/learn/convert-baboony-tim.mjs, for the faces that do not
 * lean (all but `question`).
 */
export const HEAD_ART = { left: 207.5, top: 79, width: 585, height: (585 * 536) / 582 };

interface Oval {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface Eye {
  pupil: Oval;
  /** The white spot on the pupil. */
  glint: Oval;
  /** What shows of the eye through the glasses, as SVG polygon points. */
  outline: string;
}

const HAPPY: Eye[] = [
  {
    pupil: { cx: 437.5, cy: 416.5, rx: 28, ry: 35 },
    glint: { cx: 438.5, cy: 394, rx: 10.5, ry: 6.6 },
    outline:
      '383,412 385,401 390,389 397,381 401,378 409,374 419,371 430,371 441,374 454,382 461,390 462,394 462,404 449,448 447,452 444,455 438,456 426,456 410,453 398,447 391,441 388,437 385,431 383,421',
  },
  {
    pupil: { cx: 565, cy: 416.5, rx: 27, ry: 34.5 },
    glint: { cx: 561.5, cy: 394, rx: 10.5, ry: 6.6 },
    outline:
      '538,394 539,390 546,382 553,377 565,372 570,371 581,371 591,374 599,378 608,386 613,395 616,405 617,412 617,421 615,431 612,437 606,444 595,451 582,455 574,456 562,456 556,455 553,452 551,448 538,404',
  },
];

const POINTING: Eye[] = [
  {
    pupil: { cx: 446, cy: 417.5, rx: 27, ry: 34.5 },
    glint: { cx: 448.5, cy: 395, rx: 10.5, ry: 6.8 },
    outline:
      '403,408 406,396 410,388 414,383 426,375 434,372 439,371 450,371 460,374 471,380 480,389 488,403 492,416 492,426 487,439 485,442 478,449 468,454 457,456 445,456 433,454 427,452 416,446 409,439 404,429 403,425',
  },
  {
    pupil: { cx: 586, cy: 417.5, rx: 27, ry: 34.5 },
    glint: { cx: 583.5, cy: 395.5, rx: 10.5, ry: 6.5 },
    outline:
      '574,385 584,376 596,371 606,371 614,374 620,378 627,385 631,393 634,404 635,411 635,422 633,432 631,437 627,443 617,451 606,455 600,456 590,456 585,455 583,453 574,398',
  },
];

const happy = frameSetFor('body', 'happy');

const BY_FRAME: Record<string, Eye[]> = {
  [happy.rest]: HAPPY,
  [happy.talk!]: HAPPY,
  [POINTING_FRAME]: POINTING,
};

/** The eyes to draw over a frame, or null: eyes shut, or a face not measured. */
export function eyesFor(frame: string): Eye[] | null {
  return BY_FRAME[frame] ?? null;
}

/** Between his eyes, as a share of the frame's width and height. */
export const LOOK_FROM = { x: 0.5, y: 0.415 };

/** How far a pupil travels, in drawing units. */
export const TRAVEL = { x: 15, y: 13 };
/** How far off the pointer is, in screen pixels, when his eyes are turned all the way. */
const REACH = 260;

/** How far to move both pupils for a pointer `dx`, `dy` screen pixels from LOOK_FROM. */
export function gazeOffset(dx: number, dy: number): { x: number; y: number } {
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return { x: 0, y: 0 };
  const turn = Math.min(1, distance / REACH);
  return { x: (dx / distance) * turn * TRAVEL.x, y: (dy / distance) * turn * TRAVEL.y };
}

/**
 * The bridge of his glasses and the top of his nose, an oval around LOOK_FROM
 * (its radii a share of the frame's width and height). With the pointer on it
 * each eye turns in to look at it, and he goes cross-eyed.
 */
const BRIDGE = { ...LOOK_FROM, rx: 0.05, ry: 0.065 };
/** How far each pupil turns in when he is cross-eyed, in drawing units: further than a gaze goes. */
const CROSS = { x: 20, y: 8 };

/**
 * How far to move each pupil, in the order eyesFor lists the eyes (the
 * viewer's left first), for a pointer at `x`, `y` on screen, with the frame
 * drawn in `box`.
 */
export function pupilOffsets(
  x: number,
  y: number,
  box: { left: number; top: number; width: number; height: number },
): Array<{ x: number; y: number }> {
  const across = (x - box.left) / box.width - BRIDGE.x;
  const down = (y - box.top) / box.height - BRIDGE.y;
  if ((across / BRIDGE.rx) ** 2 + (down / BRIDGE.ry) ** 2 <= 1) {
    return [
      { x: CROSS.x, y: CROSS.y },
      { x: -CROSS.x, y: CROSS.y },
    ];
  }
  const gaze = gazeOffset(across * box.width, down * box.height);
  return [gaze, gaze];
}
