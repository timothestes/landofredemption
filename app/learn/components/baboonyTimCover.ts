// BaboonyTim's hands, brought up over his eyes: drawn here, not by his artist,
// in the colours and line of his drawings. They are for a view of him that
// stops at his chest: the sitting figure seen through a round window (lower
// down, its own arms are drawn at its sides).
// No React and no imports here, so the shapes can be tested and drawn in node.

/** `eyes`: both hands over his eyes. `peek`: the same, with two fingers parted over one eye. */
export type TimCover = 'eyes' | 'peek';

export const HAND_COLOURS = { skin: '#F2CC99', fur: '#9F5525', line: '#000' };
/** The line around a hand, and the thinner ones between its fingers, in drawing units. */
export const HAND_LINE = 7;
export const CREASE_LINE = 5;

export interface HandPiece {
  d: string;
  /** An SVG `transform` attribute, for a piece drawn straight and then turned. */
  transform?: string;
}

/** Straight sides and a round tip, pointing up, from `base` to `tip`. */
function finger(left: number, right: number, tip: number, base: number): string {
  const r = (right - left) / 2;
  return `M ${left} ${base} L ${left} ${tip + r} A ${r} ${r} 0 0 1 ${right} ${tip + r} L ${right} ${base} Z`;
}

/** Where the knuckles are: fingers are hidden under the back of the hand below this. */
const KNUCKLES = -72;
const FINGER_BASE = -40;

/**
 * One hand, seen from the back, fingers up, its wrist at 0,0: the hand on the
 * viewer's left (the other is its mirror image). In drawing units.
 *
 * A hand is drawn in four layers so its pieces join into one shape with one
 * line around it: every piece in black with a thick line, then every piece in
 * skin. `parting` is the two fingers nearer his nose, which swing aside when
 * he peeks; they go between the two layers of `hand`, so the line around each
 * shows only where the other has moved away.
 */
export const HAND = {
  hand: [
    // Thumb.
    { d: finger(-16, 16, -66, 0), transform: 'translate(-50 -20) rotate(-44)' },
    // First and second fingers.
    { d: finger(-68, -34, -134, FINGER_BASE) },
    { d: finger(-34, 0, -156, FINGER_BASE) },
    // The back of the hand.
    { d: `M -68 ${KNUCKLES} L 64 ${KNUCKLES} C 66 -40, 56 -14, 46 12 L -46 12 C -56 -14, -70 -40, -68 ${KNUCKLES} Z` },
  ] as HandPiece[],
  parting: [
    { d: finger(0, 34, -150, FINGER_BASE) },
    { d: finger(34, 64, -126, FINGER_BASE) },
  ] as HandPiece[],
  /** The lines between the fingers that stay put. */
  creases: ['M -34 -116 C -36 -95, -36 -72, -32 -52', 'M 0 -132 C -2 -105, -2 -78, 2 -54'],
  /** The line between the two fingers that part. It goes with them. */
  partingCrease: 'M 34 -110 C 32 -92, 32 -74, 36 -56',
  /** The arm, down out of the frame, with a ragged edge of fur over the wrist. */
  arm: 'M -46 420 L -46 4 L -36 -9 L -26 5 L -14 -10 L -2 5 L 10 -10 L 22 5 L 34 -9 L 46 3 L 46 420 Z',
  /** The parting fingers turn about this point, between the knuckles. */
  hinge: { x: 4, y: -58 },
};

/** The middle of his face, which the two hands are mirrored about. */
export const FACE_MIDDLE = 501;

/** Where a hand's wrist goes when it is over an eye, and how far the hand leans in towards his nose. */
const OVER_EYE = { x: 359, y: 508, lean: 35, scale: 1.2 };
/** How far down its own arm a hand is drawn back, to be out of the frame: the sitting figure's frame goes down to his feet. */
const DRAWN_BACK = 830;
/** How far the two fingers part, in degrees. */
const PARTED = 38;
/**
 * The hand that peeks also moves out this far towards his ear: the white of
 * his eye is on that side of the pupil, and both show in the gap.
 */
const PEEK_SHIFT = { x: -30, y: 4 };

const css = (...parts: string[]) => parts.join(' ');

/**
 * The CSS transform that puts the hand on the viewer's left over his eye, or
 * draws it back down out of the frame. Always the same four functions, so
 * the browser eases from one to the other.
 */
export function armTransform(cover: TimCover | null): string {
  const shift = cover === 'peek' ? PEEK_SHIFT : { x: 0, y: 0 };
  return css(
    `translate(${OVER_EYE.x + shift.x}px, ${OVER_EYE.y + shift.y}px)`,
    `rotate(${OVER_EYE.lean}deg)`,
    `translate(0px, ${cover ? 0 : DRAWN_BACK}px)`,
    `scale(${OVER_EYE.scale})`,
  );
}

/** The CSS transform for the two fingers that part: turned aside about HAND.hinge when he peeks. */
export function partingTransform(cover: TimCover | null): string {
  const { x, y } = HAND.hinge;
  return css(`translate(${x}px, ${y}px)`, `rotate(${cover === 'peek' ? PARTED : 0}deg)`, `translate(${-x}px, ${-y}px)`);
}
