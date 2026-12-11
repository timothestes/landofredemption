import { ART_SIZE } from './baboonyTimGaze';
import {
  CREASE_LINE,
  FACE_MIDDLE,
  HAND,
  HAND_COLOURS,
  HAND_LINE,
  armTransform,
  partingTransform,
  type HandPiece,
  type TimCover,
} from './baboonyTimCover';

const { skin, fur, line } = HAND_COLOURS;

/** Up over his eyes a little slower than they part: the hands have further to go. */
const ARM_EASE = 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)';
const FINGER_EASE = 'transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)';

const pieces = (list: HandPiece[], inked: boolean) =>
  list.map((piece, i) => (
    <path
      key={i}
      d={piece.d}
      transform={piece.transform}
      {...(inked ? { fill: line, stroke: line, strokeWidth: HAND_LINE * 2, strokeLinejoin: 'round' as const } : { fill: skin })}
    />
  ));

const crease = (d: string) => <path key={d} d={d} fill="none" stroke={line} strokeWidth={CREASE_LINE} strokeLinecap="round" />;

/** One hand and its arm (see HAND for the order it is drawn in). */
function Hand({ cover, eased }: { cover: TimCover | null; eased: boolean }) {
  const parting = { transform: partingTransform(cover), transition: eased ? FINGER_EASE : undefined };
  return (
    <g style={{ transform: armTransform(cover), transition: eased ? ARM_EASE : undefined }}>
      {pieces(HAND.hand, true)}
      <g style={parting}>{pieces(HAND.parting, true)}</g>
      <g style={parting}>{pieces(HAND.parting, false)}</g>
      {pieces(HAND.hand, false)}
      {HAND.creases.map(crease)}
      <g style={parting}>{crease(HAND.partingCrease)}</g>
      <path d={HAND.arm} fill={fur} stroke={line} strokeWidth={HAND_LINE} strokeLinejoin="round" />
    </g>
  );
}

/**
 * BaboonyTim's hands, laid over a full-body frame of him: over his eyes for
 * `eyes`, two fingers parted over one eye for `peek`, and down out of the
 * frame for null. They are cut off at the frame's edge, so they come up from
 * below it.
 */
export default function BaboonyTimHands({ cover, eased }: { cover: TimCover | null; eased: boolean }) {
  return (
    <svg
      viewBox={`0 0 ${ART_SIZE} ${ART_SIZE}`}
      aria-hidden
      data-tim-hands={cover ?? 'down'}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', pointerEvents: 'none' }}
    >
      <Hand cover={cover} eased={eased} />
      {/* The other hand is the same one mirrored. It never parts its fingers. */}
      <g transform={`translate(${FACE_MIDDLE * 2} 0) scale(-1 1)`}>
        <Hand cover={cover ? 'eyes' : null} eased={eased} />
      </g>
    </svg>
  );
}
