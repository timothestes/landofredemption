import { useId, type CSSProperties, type ReactNode } from 'react';
import type { TimVariant } from './baboonyTimFrames';
import { ART_SIZE, HEAD_ART } from './baboonyTimGaze';
import { SNOWMAN_AT } from './baboonyTimTease';

const LINE = 7;
const SHADE = '#C9DDEF';
/** How long the snow takes to drop off him. */
const SHED_MS = 480;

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

/** The part of the drawing below `y`, with a lumpy top edge. Always as many points, so that one glides to the next. */
function below(y: number, variant: TimVariant): string {
  const art = variant === 'head' ? HEAD_ART : { top: 0, height: ART_SIZE };
  const top = Array.from({ length: 61 }, (_, i) => {
    const lump = Math.abs(Math.sin((i * Math.PI) / 6)) * (i % 12 < 6 ? 34 : 22);
    return `${(i / 60) * 100}% ${(((y - lump - art.top) / art.height) * 100).toFixed(2)}%`;
  });
  return `polygon(${top.join(', ')}, 100% 101%, 0% 101%)`;
}

/**
 * BaboonyTim made of snow: the frame he is showing, in snow colours, over the
 * frame itself. It climbs up him as `hits` go up, and drops off him at 0.
 */
export function BaboonyTimSnowCoat({ hits, src, variant, style }: { hits: number; src: string; variant: TimVariant; style: CSSProperties }) {
  const id = `tim-snow-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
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
          clipPath: below(y, variant),
          // Not painted at all while there is no snow on him.
          visibility: hits > 0 ? 'visible' : 'hidden',
          transition: `clip-path ${SHED_MS}ms ease-in-out, visibility 0s ${hits > 0 ? 0 : SHED_MS}ms`,
        }}
      />
    </>
  );
}

/** A heap of snow: white, in shade along the bottom, with an ink line round it. */
function Heap({ d, shade }: { d: string; shade: string }) {
  return (
    <>
      <path d={d} fill="#fff" />
      <path d={shade} fill={SHADE} />
      <path d={d} fill="none" stroke="#000" strokeWidth={LINE} />
    </>
  );
}

/**
 * What goes on and around him, from the back to the front. Each comes with the
 * hit numbered `at`, and grows out of `from`.
 */
const PIECES: { at: number; from: string; art: ReactNode }[] = [
  // His arms: two twigs.
  {
    at: SNOWMAN_AT,
    from: '500px 716px',
    art: [LINE * 2 + 13, 13].map((width, i) => (
      <path
        key={width}
        d="M 322 716 C 262 684 206 636 142 578 M 200 630 L 196 562 M 174 606 L 112 612 M 678 716 C 738 688 798 642 862 584 M 806 630 L 808 564 M 832 610 L 892 620"
        fill="none"
        stroke={i ? '#7A4A24' : '#000'}
        strokeWidth={width}
      />
    )),
  },
  // His body: a ball of snow.
  {
    at: SNOWMAN_AT - 4,
    from: '500px 930px',
    art: (
      <Heap
        d="M 500 612 C 590 606 660 640 690 700 C 716 756 708 830 672 880 C 650 906 620 916 590 918 L 410 918 C 380 916 350 906 328 880 C 292 830 284 756 310 700 C 340 640 410 606 500 612 Z"
        shade="M 328 880 C 306 850 294 812 294 776 C 350 890 640 910 706 770 C 706 812 694 850 672 880 C 650 906 620 916 590 918 L 410 918 C 380 916 350 906 328 880 Z"
      />
    ),
  },
  // The drift he sits in, up over his feet at both ends.
  {
    at: SNOWMAN_AT - 7,
    from: '500px 940px',
    art: (
      <Heap
        d="M 34 934 C 10 896 20 850 50 830 C 34 776 66 716 116 708 C 146 676 204 680 224 716 C 268 716 296 752 290 792 C 330 800 352 836 346 866 C 380 858 410 868 422 888 C 448 868 552 868 578 888 C 590 868 620 858 654 866 C 648 836 670 800 710 792 C 704 752 732 716 776 716 C 796 680 854 676 884 708 C 934 716 966 776 950 830 C 980 850 990 896 966 934 C 700 952 300 952 34 934 Z"
        shade="M 34 934 C 24 916 20 896 23 878 C 120 930 330 922 500 922 C 670 922 880 930 977 878 C 980 896 976 916 966 934 C 700 952 300 952 34 934 Z"
      />
    ),
  },
  // Coal buttons, a scarf and a carrot.
  {
    at: SNOWMAN_AT,
    from: '500px 600px',
    art: (
      <>
        {[720, 776, 832].map((y) => (
          <g key={y}>
            <circle cx={500} cy={y} r={17} fill="#16181D" />
            <circle cx={495} cy={y - 6} r={4} fill="#8A93A3" />
          </g>
        ))}
        <g stroke="#000" strokeWidth={LINE} fill="#2F7D4F">
          <path d="M 560 628 C 590 650 606 700 600 762 L 648 756 C 656 700 640 640 612 612 Z" />
          <path d="M 603 724 L 648 718" stroke="#fff" strokeWidth={10} strokeLinecap="butt" />
          <path d="M 338 594 C 420 640 580 640 662 594 C 684 606 684 640 660 652 C 570 694 430 694 340 652 C 316 640 316 606 338 594 Z" />
          <path d="M 400 622 L 393 670 M 470 632 L 468 680 M 540 632 L 544 680 M 604 620 L 614 666" stroke="#fff" strokeWidth={10} strokeLinecap="butt" />
        </g>
        <path d="M 474 446 C 488 424 520 424 530 446 C 560 464 596 492 622 530 C 576 524 520 512 486 490 C 470 478 466 460 474 446 Z" fill="#F07F1E" stroke="#000" strokeWidth={LINE} />
        <path d="M 532 466 L 516 478 M 564 490 L 552 501" fill="none" stroke="#A84E0C" strokeWidth={5} />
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
