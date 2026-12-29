import { useId, type CSSProperties, type ReactNode } from 'react';
import type { TimVariant } from './baboonyTimFrames';
import { ART_SIZE, HEAD_ART } from './baboonyTimGaze';
import { SNOWMAN_AT } from './baboonyTimTease';

const LINE = 7;
const SHADE = '#BFD5EA';
const HALF_SHADE = '#DFEBF6';
/** How long the snow takes to drop off him. */
const SHED_MS = 480;

/** The hit that makes his body a ball of snow. */
const SNOW_BODY_AT = SNOWMAN_AT - 4;
/** Whether his own body is gone, inside that ball. His drawing is then cut to HEAD_ONLY. */
export const inSnowBody = (hits: number) => hits >= SNOW_BODY_AT;
/** The full drawing down to his chin. */
export const HEAD_ONLY = 'inset(0 0 38.6% 0)';

/**
 * How high up him the snow has got after each hit, as a height in the drawing.
 * Below it he is snow himself. The last height is over the top of his head.
 */
const SNOW_LINE: { at: number; y: number }[] = [
  { at: SNOWMAN_AT - 6, y: 770 },
  { at: SNOWMAN_AT - 5, y: 640 },
  { at: SNOWMAN_AT - 3, y: 500 },
  { at: SNOWMAN_AT - 2, y: 340 },
  { at: SNOWMAN_AT - 1, y: -40 },
];

/** The part of the drawing from `y` down to `foot` percent of its height, with a lumpy top edge. Always as many points, so that one glides to the next. */
function below(y: number, variant: TimVariant, foot: number): string {
  const art = variant === 'head' ? HEAD_ART : { top: 0, height: ART_SIZE };
  const top = Array.from({ length: 61 }, (_, i) => {
    const lump = Math.abs(Math.sin((i * Math.PI) / 6)) * (i % 12 < 6 ? 34 : 22);
    return `${(i / 60) * 100}% ${(((y - lump - art.top) / art.height) * 100).toFixed(2)}%`;
  });
  return `polygon(${top.join(', ')}, 100% ${foot}%, 0% ${foot}%)`;
}

/**
 * BaboonyTim made of snow: the frame he is showing, in snow colours, over the
 * frame itself. It climbs up him as `hits` go up, and drops off him at 0.
 */
export function BaboonyTimSnowCoat({ hits, src, variant, style }: { hits: number; src: string; variant: TimVariant; style: CSSProperties }) {
  const id = `tim-snow-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const inBody = variant === 'body' && inSnowBody(hits);
  const y = SNOW_LINE.findLast(({ at }) => hits >= at)?.y ?? ART_SIZE + 60;
  return (
    <>
      <svg width={0} height={0} aria-hidden style={{ position: 'absolute' }}>
        {/* His black stays black. His brown fur turns to snow in shade, and his skin to snow in light. */}
        <filter id={id} colorInterpolationFilters="sRGB" x="0" y="0" width="1" height="1">
          <feColorMatrix type="matrix" values=".33 .5 .17 0 0 .33 .5 .17 0 0 .33 .5 .17 0 0 0 0 0 1 0" />
          <feComponentTransfer>
            <feFuncR type="table" tableValues="0 .27 .8 .87 .99 1 1" />
            <feFuncG type="table" tableValues="0 .33 .88 .93 1 1 1" />
            <feFuncB type="table" tableValues="0 .4 .95 .97 1 1 1" />
          </feComponentTransfer>
        </filter>
      </svg>
      <img
        src={src}
        alt=""
        aria-hidden
        draggable={false}
        decoding="sync"
        style={{
          ...style,
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          filter: `url(#${id})`,
          clipPath: below(y, variant, inBody ? 61.4 : 101),
          // Not painted at all while there is no snow on him.
          visibility: hits > 0 ? 'visible' : 'hidden',
          transition: `clip-path ${SHED_MS}ms ease-in-out, visibility 0s ${hits > 0 ? 0 : SHED_MS}ms`,
        }}
      />
    </>
  );
}

/** His glasses, from outside. His head of snow is open here: his own eyes look out. */
const GLASSES =
  'M 262 322 C 340 312 440 322 500 342 C 560 322 660 312 738 322 L 734 372 L 712 390 C 708 450 690 502 624 502 C 566 502 538 480 528 404 Q 500 366 472 404 C 462 480 434 502 376 502 C 310 502 292 450 288 390 L 266 372 Z';

/** The outline of a ball of snow patted into shape by hand, so not quite round. */
function patted(cx: number, cy: number, rx: number, ry: number, seed: number): string {
  const points = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const k = 1 + 0.012 * Math.sin(a * 5 + seed) + 0.008 * Math.sin(a * 9 + seed * 2.3);
    return `${(cx + Math.cos(a) * rx * k).toFixed(1)} ${(cy + Math.sin(a) * ry * k).toFixed(1)}`;
  });
  return `M ${points.join(' L ')} Z`;
}

/** A ball of snow, lit from the upper left. `hole` is left open in it. */
function Ball({ cx, cy, rx, ry, seed, hole = '' }: { cx: number; cy: number; rx: number; ry: number; seed: number; hole?: string }) {
  const id = `tim-ball-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const d = `${patted(cx, cy, rx, ry, seed)} ${hole}`;
  return (
    <>
      <clipPath id={id}>
        <path d={d} clipRule="evenodd" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path d={d} fill={SHADE} />
        <ellipse cx={cx - rx * 0.1} cy={cy - ry * 0.15} rx={rx * 1.02} ry={ry} fill={HALF_SHADE} />
        <ellipse cx={cx - rx * 0.14} cy={cy - ry * 0.22} rx={rx * 0.98} ry={ry * 0.96} fill="#fff" />
      </g>
      <path d={patted(cx, cy, rx, ry, seed)} fill="none" stroke="#000" strokeWidth={LINE} />
    </>
  );
}

/** Loose snow lying on something: overlapping balls, as [x, y, radius], with one line round them all. */
function Loose({ balls }: { balls: [number, number, number][] }) {
  return (
    <>
      {balls.map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r + LINE} fill="#000" />
      ))}
      {balls.map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill={SHADE} />
      ))}
      {balls.map(([x, y, r]) => (
        <circle key={x} cx={x - 1.5} cy={y - 4} r={r - 3} fill="#fff" />
      ))}
    </>
  );
}

/** Marks left in the snow by the hands that patted it: short curves, as [x, y, half width], and dots, as [x, y]. */
function Marks({ dents, dots }: { dents: [number, number, number][]; dots: [number, number][] }) {
  return (
    <>
      {dents.map(([x, y, w]) => (
        <path key={x} d={`M ${x - w} ${y} Q ${x} ${y + w * 0.75} ${x + w} ${y}`} fill="none" stroke={SHADE} strokeWidth={6} />
      ))}
      {dots.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={5} fill={SHADE} />
      ))}
    </>
  );
}

/** His ears, kept out of his glasses. */
function Ears() {
  const id = `tim-ears-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <g clipPath={`url(#${id})`}>
      <clipPath id={id}>
        <path d={`M 0 0 H 1000 V 1000 H 0 Z ${GLASSES}`} clipRule="evenodd" />
      </clipPath>
      {['', 'translate(1000 0) scale(-1 1)'].map((side) => (
        <g key={side} transform={side}>
          <Ball cx={268} cy={396} rx={74} ry={102} seed={1} />
          <ellipse cx={256} cy={400} rx={36} ry={56} fill={SHADE} stroke="#000" strokeWidth={LINE} />
        </g>
      ))}
    </g>
  );
}

function Coal({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r})`}>
      <path d="M -1 0.2 L -0.6 -0.8 L 0.3 -1 L 1 -0.3 L 0.8 0.7 L -0.1 1 Z" fill="#1B1E25" stroke="#000" strokeWidth={4 / r} />
      <path d="M -0.45 -0.35 L 0.15 -0.55" stroke="#8A93A3" strokeWidth={5 / r} />
    </g>
  );
}

const DRIFT =
  'M -10 946 C 40 930 60 890 118 882 C 150 846 226 842 258 872 C 290 856 334 860 356 886 C 420 874 470 900 520 896 C 570 872 632 870 664 884 C 700 846 776 838 812 866 C 862 856 900 884 916 906 C 956 912 976 936 1010 946 C 760 972 240 972 -10 946 Z';

const SMILE: [number, number, number][] = [
  [392, 522, 12], [423, 550, 12], [463, 568, 13], [508, 573, 13], [552, 563, 13], [590, 540, 12],
];

/**
 * What goes on and around him, from the back to the front. Each comes with the
 * hit numbered `at`, and grows out of `from`.
 */
const PIECES: { at: number; from: string; art: ReactNode }[] = [
  // His arms: two twigs.
  {
    at: SNOWMAN_AT,
    from: '500px 716px',
    art: ['', 'translate(1000 0) scale(-1 1)'].map((side) => (
      <g key={side} transform={side} fill="none">
        {[LINE * 2 + 13, 13].map((width, i) => (
          <path
            key={width}
            d="M 330 720 C 262 680 206 636 142 568 M 200 624 L 200 546 M 172 596 L 104 606"
            stroke={i ? '#7A4A24' : '#000'}
            strokeWidth={width}
          />
        ))}
      </g>
    )),
  },
  // His body.
  {
    at: SNOW_BODY_AT,
    from: '500px 940px',
    art: (
      <>
        <Ball cx={500} cy={774} rx={262} ry={180} seed={2} />
        <Marks dents={[[330, 760, 18], [672, 816, 16]]} dots={[[356, 786], [640, 840]]} />
      </>
    ),
  },
  // The drift he sits in.
  {
    at: SNOWMAN_AT - 7,
    from: '500px 946px',
    art: (
      <>
        <path d={DRIFT} fill="#fff" />
        <path d="M -10 946 C 60 926 120 924 200 932 C 420 950 640 946 800 930 C 880 922 950 930 1010 946 C 760 972 240 972 -10 946 Z" fill={SHADE} />
        <path d={DRIFT} fill="none" stroke="#000" strokeWidth={LINE} />
        <Marks dents={[[180, 886, 14], [760, 886, 16]]} dots={[[214, 904], [600, 908], [724, 910]]} />
      </>
    ),
  },
  // His head, and what a snowman wears.
  {
    at: SNOWMAN_AT,
    from: '500px 600px',
    art: (
      <>
        <Ears />
        <Ball cx={500} cy={384} rx={244} ry={236} seed={3} hole={GLASSES} />
        <path
          d="M 296 312 C 300 262 356 236 410 246 C 456 254 484 276 500 304 C 516 276 544 254 590 246 C 644 236 700 262 704 312"
          fill="none"
          stroke={SHADE}
          strokeWidth={9}
        />
        <Marks dents={[[346, 536, 13], [664, 520, 12]]} dots={[[668, 546]]} />
        <Loose balls={[[290, 318, 12], [310, 312, 17], [336, 307, 20], [364, 312, 16], [386, 319, 10]]} />
        <Loose balls={[[614, 319, 10], [636, 312, 16], [664, 307, 20], [690, 312, 17], [710, 318, 12]]} />
        {SMILE.map(([x, y, r]) => (
          <Coal key={x} x={x} y={y} r={r} />
        ))}
        {[726, 786, 846].map((y) => (
          <Coal key={y} x={500} y={y} r={20} />
        ))}
        <g stroke="#000" strokeWidth={LINE} fill="#2F7D4F">
          <path d="M 616 640 C 652 664 668 716 660 790 L 644 784 L 636 798 L 624 786 C 616 744 612 694 596 660 Z" />
          <path d="M 330 594 C 410 644 590 644 670 594 C 698 608 696 650 668 664 C 570 708 430 708 332 664 C 304 650 302 608 330 594 Z" />
          <path d="M 396 624 L 388 681 M 468 636 L 465 693 M 542 635 L 546 692 M 610 621 L 620 676" stroke="#fff" strokeWidth={13} strokeLinecap="butt" />
        </g>
        <path d="M 474 446 C 488 424 520 424 530 446 C 558 462 590 486 616 522 C 570 518 518 510 486 490 C 470 478 466 460 474 446 Z" fill="#F07F1E" />
        <path d="M 478 474 C 500 494 556 512 600 516 C 566 492 520 486 478 474 Z" fill="#CF5F0C" />
        <path d="M 474 446 C 488 424 520 424 530 446 C 558 462 590 486 616 522 C 570 518 518 510 486 490 C 470 478 466 460 474 446 Z" fill="none" stroke="#000" strokeWidth={LINE} />
        <path d="M 532 462 L 516 476 M 562 484 L 549 496" fill="none" stroke="#A84E0C" strokeWidth={5} />
      </>
    ),
  },
];

/**
 * The snowman's parts, laid over any drawing of BaboonyTim but under his santa
 * hat. With BaboonyTimSnowCoat, they make him a snowman by the hit numbered
 * SNOWMAN_AT. Back at 0, they drop off him. `flip` mirrors them with the drawing.
 */
export default function BaboonyTimSnow({ hits, variant, flip }: { hits: number; variant: TimVariant; flip: boolean }) {
  return (
    <svg
      viewBox={
        variant === 'head'
          ? `${HEAD_ART.left} ${HEAD_ART.top} ${HEAD_ART.width} ${HEAD_ART.height}`
          : `0 0 ${ART_SIZE} ${ART_SIZE}`
      }
      aria-hidden
      data-tim-snow={hits}
      strokeLinecap="round"
      strokeLinejoin="round"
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
      {PIECES.map(({ at, from, art }, i) => {
        const on = hits >= at;
        return (
          <g
            key={i}
            style={{
              transformOrigin: from,
              opacity: on ? 1 : 0,
              transform: on ? 'none' : hits === 0 ? 'translateY(170px) scale(1.1, 0.6)' : 'scale(0.2)',
              transition: on
                ? 'transform 420ms cubic-bezier(0.3, 1.5, 0.5, 1), opacity 90ms linear'
                : `transform ${SHED_MS}ms cubic-bezier(0.5, 0, 0.9, 0.6), opacity 200ms linear ${SHED_MS - 200}ms`,
            }}
          >
            {art}
          </g>
        );
      })}
    </svg>
  );
}
