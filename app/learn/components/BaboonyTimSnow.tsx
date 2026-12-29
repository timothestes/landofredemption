import type { ReactNode } from 'react';
import type { TimVariant } from './baboonyTimFrames';
import { ART_SIZE, HEAD_ART } from './baboonyTimGaze';
import { SNOWMAN_AT } from './baboonyTimTease';

const LINE = 7;
const SHADE = '#C9DDEF';

/** His glasses, from outside: the snow on his head leaves them clear, and his eyes look out through them. */
const GLASSES =
  'M 272 335 C 340 330 440 336 500 354 C 560 336 660 330 728 335 L 727 366 L 706 386 C 704 446 688 498 624 498 C 568 498 540 478 530 404 Q 500 366 470 404 C 460 478 432 498 376 498 C 312 498 296 446 294 386 L 273 366 Z';

/** A heap of snow: white, in shade along the bottom, with an ink line round it. */
function Heap({ d, shade }: { d: string; shade: string }) {
  return (
    <>
      <path d={d} fill="#fff" fillRule="evenodd" />
      <path d={shade} fill={SHADE} />
      <path d={d} fill="none" stroke="#000" strokeWidth={LINE} />
    </>
  );
}

const HEAD_BALL =
  'M 500 136 C 572 130 640 158 684 214 C 728 262 744 322 738 392 C 734 470 700 536 640 576 C 598 606 548 618 496 616 C 440 618 392 602 352 570 C 296 530 264 464 262 390 C 258 318 276 258 318 210 C 364 160 430 134 500 136 Z';

/**
 * The snow that has piled up on him, in the order it does: each heap comes
 * with the hit numbered `at`, and grows out of `from`. The last one makes him
 * a snowman.
 */
const HEAPS: { at: number; from: string; art: ReactNode }[] = [
  // His feet, right up over his toes.
  {
    at: SNOWMAN_AT - 7,
    from: '220px 930px',
    art: (
      <Heap
        d="M 50 926 C 28 884 34 838 62 818 C 40 770 58 712 106 702 C 134 660 204 660 230 700 C 280 696 310 738 300 780 C 350 788 394 846 390 928 C 290 940 140 940 50 926 Z"
        shade="M 50 926 C 36 900 34 872 42 850 C 90 900 290 930 390 890 C 391 902 391 916 390 928 C 290 940 140 940 50 926 Z"
      />
    ),
  },
  {
    at: SNOWMAN_AT - 6,
    from: '770px 930px',
    art: (
      <Heap
        d="M 940 926 C 962 884 956 838 928 818 C 950 770 932 712 884 702 C 856 660 786 660 760 700 C 710 696 680 738 690 780 C 640 788 596 846 600 928 C 700 940 850 940 940 926 Z"
        shade="M 940 926 C 954 900 956 872 948 850 C 900 900 700 930 600 890 C 599 902 599 916 600 928 C 700 940 850 940 940 926 Z"
      />
    ),
  },
  {
    at: SNOWMAN_AT - 5,
    from: '500px 930px',
    art: (
      <Heap
        d="M 316 926 C 300 880 336 838 384 848 C 396 800 456 782 500 806 C 548 780 606 800 618 846 C 666 838 700 880 684 926 C 580 940 420 940 316 926 Z"
        shade="M 316 926 C 310 908 312 892 320 878 C 400 922 600 922 680 878 C 688 892 690 908 684 926 C 580 940 420 940 316 926 Z"
      />
    ),
  },
  {
    at: SNOWMAN_AT - 4,
    from: '500px 930px',
    art: (
      <Heap
        d="M 500 560 C 590 554 668 596 706 662 C 742 726 736 812 696 868 C 672 904 640 926 604 930 C 536 938 462 938 396 930 C 358 926 326 902 304 868 C 264 812 260 726 294 662 C 332 596 410 556 500 560 Z"
        shade="M 304 868 C 288 846 278 822 272 798 C 340 900 620 926 724 776 C 722 812 712 844 696 868 C 672 904 640 926 604 930 C 536 938 462 938 396 930 C 358 926 326 902 304 868 Z"
      />
    ),
  },
  // His ears, in snow of the same shape.
  {
    at: SNOWMAN_AT - 3,
    from: '300px 400px',
    art: (
      <>
        <Heap
          d="M 268 300 C 264 268 246 260 229 280 C 209 282 195 320 202 352 C 187 384 192 430 212 448 C 215 490 246 516 264 502 C 288 510 290 494 288 466 Z"
          shade="M 212 448 C 201 438 194 420 193 400 C 220 460 255 478 287 452 L 288 466 C 290 494 288 510 264 502 C 246 516 215 490 212 448 Z"
        />
        <path d="M 264 334 C 247 312 226 330 225 374 C 225 420 241 452 264 446" fill={SHADE} stroke="#000" strokeWidth={LINE} />
      </>
    ),
  },
  {
    at: SNOWMAN_AT - 2,
    from: '690px 400px',
    art: (
      <>
        <Heap
          d="M 722 300 C 726 268 744 260 761 280 C 781 282 795 320 788 352 C 803 384 798 430 778 448 C 775 490 744 516 726 502 C 702 510 700 494 702 466 Z"
          shade="M 778 448 C 789 438 796 420 797 400 C 770 460 735 478 703 452 L 702 466 C 700 494 702 510 726 502 C 744 516 775 490 778 448 Z"
        />
        <path d="M 726 334 C 743 312 764 330 765 374 C 765 420 749 452 726 446" fill={SHADE} stroke="#000" strokeWidth={LINE} />
      </>
    ),
  },
  {
    at: SNOWMAN_AT - 1,
    from: '500px 640px',
    art: (
      <Heap
        d="M 316 560 C 318 524 366 510 396 534 C 424 508 470 512 486 536 C 520 508 568 514 584 540 C 616 512 672 522 682 560 C 704 590 684 626 650 626 C 628 656 580 656 558 638 C 528 662 476 660 452 638 C 422 656 374 652 358 624 C 324 626 300 592 316 560 Z"
        shade="M 358 624 C 330 626 312 606 310 584 C 400 634 600 636 692 588 C 692 610 676 626 650 626 C 628 656 580 656 558 638 C 528 662 476 660 452 638 C 422 656 374 652 358 624 Z"
      />
    ),
  },
  {
    at: SNOWMAN_AT,
    from: '500px 600px',
    art: (
      <>
        {/* His arms. */}
        {[LINE * 2 + 13, 13].map((width, i) => (
          <path
            key={width}
            d="M 306 716 C 250 690 200 640 142 574 M 196 632 L 196 566 M 172 606 L 116 612 M 694 716 C 752 694 806 648 862 588 M 812 636 L 812 572 M 834 616 L 892 624"
            fill="none"
            stroke={i ? '#7A4A24' : '#000'}
            strokeWidth={width}
          />
        ))}
        <Heap
          d={`${HEAD_BALL} ${GLASSES}`}
          shade="M 352 570 C 312 542 286 504 272 462 C 340 588 640 612 730 444 C 718 500 688 544 640 576 C 598 606 548 618 496 616 C 440 618 392 602 352 570 Z"
        />
        {/* His brow and his muzzle. */}
        <path d="M 282 322 C 286 262 330 226 392 232 C 440 236 478 258 500 296 C 522 258 560 236 608 232 C 670 226 714 262 718 322" fill="none" stroke="#000" strokeWidth={LINE} />
        <Heap
          d="M 372 552 C 366 516 408 506 446 492 C 470 470 530 470 554 492 C 592 506 634 516 628 552 C 622 600 562 616 500 616 C 438 616 378 600 372 552 Z"
          shade="M 372 552 C 371 546 371 542 373 537 C 400 604 600 604 627 537 C 629 542 629 546 628 552 C 622 600 562 616 500 616 C 438 616 378 600 372 552 Z"
        />
        {/* Coal: his smile and his buttons. */}
        {[[404, 524, 11], [434, 552, 12], [472, 568, 12], [514, 571, 12], [555, 559, 12], [590, 533, 11], [500, 672, 17], [502, 742, 18], [499, 814, 17]].map(
          ([x, y, r]) => (
            <g key={y}>
              <circle cx={x} cy={y} r={r} fill="#16181D" />
              <circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.24} fill="#8A93A3" />
            </g>
          ),
        )}
        {/* His carrot. */}
        <path d="M 478 440 C 492 418 524 420 532 442 C 560 462 590 492 612 528 C 570 520 520 506 488 486 C 472 474 470 454 478 440 Z" fill="#F07F1E" stroke="#000" strokeWidth={LINE} />
        <path d="M 534 462 L 518 474 M 562 486 L 550 496" fill="none" stroke="#A84E0C" strokeWidth={5} />
      </>
    ),
  },
];

/**
 * The snow left on BaboonyTim by `hits` snowballs, laid over any drawing of
 * him but under his santa hat. It builds up heap by heap until he is a
 * snowman. Back at 0, it all drops off him. `flip` mirrors it with the drawing.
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
      {HEAPS.map(({ at, from, art }) => {
        const on = hits >= at;
        return (
          <g
            key={at}
            style={{
              transformOrigin: from,
              opacity: on ? 1 : 0,
              transform: on ? 'none' : hits === 0 ? 'translateY(170px) scale(1.1, 0.6)' : 'scale(0.2)',
              transition: on
                ? 'transform 420ms cubic-bezier(0.3, 1.5, 0.5, 1), opacity 90ms linear'
                : 'transform 480ms cubic-bezier(0.5, 0, 0.9, 0.6), opacity 200ms linear 280ms',
            }}
          >
            {art}
          </g>
        );
      })}
    </svg>
  );
}
