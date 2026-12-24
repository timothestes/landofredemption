import type { TimVariant } from './baboonyTimFrames';
import { ART_SIZE, HEAD_ART } from './baboonyTimGaze';

/** In the questioning drawings his head leans, and the head-alone crop starts further left (see HEAD_CROP_LEFT in convert-baboony-tim.mjs). */
const LEAN = 'translate(-17 0) rotate(-8 500 340)';
const LEANING_HEAD_LEFT = 172.5;

/** Worn lopsided: slid round his head to one side. */
const LOPSIDED = 'rotate(15 500 325)';

const BRIM = 'M 350 207 Q 500 128 650 207';
const LINE = 7;

/**
 * A santa hat laid over any drawing of BaboonyTim, over his tuft (see
 * lib/christmas.ts). `leaning` is for the questioning face; `flip` mirrors it
 * with the drawing. It stands a little above the frame.
 */
export default function BaboonyTimSantaHat({ variant, leaning, flip }: { variant: TimVariant; leaning: boolean; flip: boolean }) {
  return (
    <svg
      viewBox={
        variant === 'head'
          ? `${leaning ? LEANING_HEAD_LEFT : HEAD_ART.left} ${HEAD_ART.top} ${HEAD_ART.width} ${HEAD_ART.height}`
          : `0 0 ${ART_SIZE} ${ART_SIZE}`
      }
      aria-hidden
      data-tim-santa-hat
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        overflow: 'visible',
        pointerEvents: 'none',
        transform: flip ? 'scaleX(-1)' : undefined,
      }}
    >
      <g transform={leaning ? `${LEAN} ${LOPSIDED}` : LOPSIDED} stroke="#000" strokeWidth={LINE} strokeLinecap="round" strokeLinejoin="round">
        <path d="M 366 190 C 372 70 440 -22 540 -22 C 650 -22 716 50 730 140 C 700 98 664 84 628 88 C 640 120 642 150 636 190 Z" fill="#C8262C" />
        <path d="M 628 88 C 612 66 590 52 562 46" fill="none" />
        <circle cx={732} cy={152} r={35} fill="#fff" />
        {/* The brim: a thick black line with a thinner white one on it. */}
        <path d={BRIM} fill="none" strokeWidth={62 + LINE * 2} />
        <path d={BRIM} fill="none" stroke="#fff" strokeWidth={62} />
      </g>
    </svg>
  );
}
