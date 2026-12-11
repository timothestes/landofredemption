// The Forge card frame as one <svg viewBox="0 0 750 1050">: chrome (text box, window outline,
// frame border, icon boxes, class icons, title) and the card's text, drawn from the live
// DesignCard. No "use client" and no hooks, so the server renderer (app/forge/lib/renderCard.ts)
// can render it: a route handler cannot call a client module's export.
//
// Two uses:
//  * ForgeCardPreview (browser) passes `rasters={null}`. The wash and art layers stay lazy HTML
//    <img>s under this overlay, and CSS font stacks name forge-fonts.css's @font-face families.
//  * renderCard (server) passes `rasters={{ art }}`. The svg becomes a standalone document that
//    also draws the washes and the art as <image>s underneath, for resvg.
//
// Rendered play cards are cached under RENDER_VERSION (app/forge/lib/renderVersion.ts). Bump it
// whenever this file's output changes.
//
// Coordinates: everything is laid out in the 750x1050 canvas from frameGeometry. Text must not be
// sized in container units (cqw): WebKit multiplies those by the page-zoom factor a second time,
// so a Safari reader with a remembered per-site zoom saw the ability run off the text box.

import { printedName, isFullArt, type DesignCard } from "@/app/forge/lib/designCard";
import {
  washColumns, washBands, iconBox, classIcons, isPreviewApproximate, artRect, type IconBox,
} from "@/app/forge/lib/frameAssets";
import { textFit, textWidth, TEXT_WIDTH, TEXT_METRICS as TM } from "@/app/forge/lib/textFit";
import { CANVAS, RECTS, BORDER_STROKE } from "@/app/forge/lib/frameGeometry";

const { w: CW, h: CH } = CANVAS;
// Strokes, the text box's dark floor and the text ink all measure pure black on the design
// team's finished cards (their export of the template's 100% K), not the #231f20 the SWOP
// profile gives it.
export const INK = "#000";
// Title: Symphony Black at 9 pt (37.5 px at 300 dpi), never smaller. The finished End of Times
// cards set every name at that size, the longest (457 px of ink) running from the icon box to
// the art window's edge; a name that would overrun the frame is squeezed (textLength), which
// the face's real advance widths decide. The ink stops TITLE_INSET px inside the art window's
// right edge and the baseline sits TITLE_BASELINE below the frame's top (finished cards: ink
// right edge 672, baseline 89.4).
const TITLE_SIZE = 37.5;
const TITLE_BASELINE = 37.5;
const TITLE_INSET = 4;
// The advance widths do not know the face's kerning, which the renderers apply: on the 147
// finished cards the drawn name is 0-4.5% narrower than its advances add up to (comma-heavy
// names kern the most), so only a name wider than that allowance is really over the frame.
const TITLE_KERN = 0.955;
// Printed titles: a black contour all the way around the letter, plus a hard shadow offset to
// the lower right (canvas px). The contour is a fixed width in the print template, not a share
// of the type size, so it reads heavier on the smaller type a long name shrinks to — which is
// what the printed cards show. TITLE_PAD keeps the contour and the shadow out of the clip.
const TITLE_SHADOW = { dx: 3, dy: 3, spread: 1.0 };
const TITLE_EDGE = 3;
const TITLE_PAD = 6;
// Arimo's ascent and descent (hhea, per em). A CSS line box puts its baseline half-leading
// plus ascent below its top; the printed text metrics were measured against line boxes laid
// out that way, so the SVG lines use the same arithmetic to land where they always have.
const FONT_ASC = 1854 / 2048, FONT_DESC = 434 / 2048;
const baselineIn = (top: number, lineHeight: number, size: number) =>
  top + (lineHeight - (FONT_ASC + FONT_DESC) * size) / 2 + FONT_ASC * size;
// The fit / approximate annotations, which are ours and not on the printed card.
const PILL = { size: 16, padX: 8, h: 22, gap: 4, r: 6, x: CW * 0.025, bottom: CH * 0.988 };

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly r?: number };

export type CardSvgFonts = { title: string; stat: string; body: string };
export type CardSvgProps = {
  card: DesignCard;
  /** Prefix for clip/gradient/mask/filter ids; must be alphanumeric. */
  idPrefix: string;
  fonts: CardSvgFonts;
  /** Maps a frame-kit public path (/forge/frames/...) to the href to draw it from. */
  assetHref: (publicPath: string) => string;
  /** Label the art window NO ART. */
  noArt: boolean;
  /** Draw the Forge's own "doesn't fit" / "preview approximate" pills. */
  annotations: boolean;
  year: number;
  /** null: overlay only (browser). Otherwise a standalone document with washes and art. */
  rasters: null | { art: string | null };
};

/** Trim `text` to `width` with an ellipsis, the way `text-overflow: ellipsis` would. */
function clampText(text: string, size: number, width: number): string {
  if (textWidth(text, "bold", size) <= width) return text;
  let s = text;
  while (s && textWidth(`${s}…`, "bold", size) > width) s = s.slice(0, -1);
  return `${s}…`;
}

// Icon box: a rounded tab in the frame corner, drawn over the border the way printed boxes
// are (they overhang it by a hair). The outer corner follows the card corner; the other
// three are tighter. On a full-art card there is no border to follow, and the promos round
// all four corners alike. Fill is the brigade color (banded top to bottom, one band per
// brigade) or a badge; stats sit in the top band, the type icon at the template's slot.
const BOX_R = 22, BOX_OUTER_R = 42;
function tabPath({ x, y, w, h }: Rect, side: "left" | "right", fullArt: boolean): string {
  const outer = fullArt ? BOX_R : BOX_OUTER_R;
  const [tl, tr] = side === "left" ? [outer, BOX_R] : [BOX_R, outer];
  const r = BOX_R;
  return `M${x + tl} ${y}H${x + w - tr}A${tr} ${tr} 0 0 1 ${x + w} ${y + tr}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}`
    + `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + tl}A${tl} ${tl} 0 0 1 ${x + tl} ${y}Z`;
}

function IconBoxG({ id, box, side, fullArt, statFont, assetHref }: {
  id: string; box: IconBox; side: "left" | "right"; fullArt: boolean;
  statFont: string; assetHref: (publicPath: string) => string;
}) {
  const { x, y, w, h } = box.rect;
  const d = tabPath(box.rect, side, fullArt);
  const stat = box.stats;
  // Each band below the first runs to the bottom over the one before, in equal heights: two
  // brigades split the box 50 / 50 on every Roots, IR, Roots 2, II and T2C card checked, three
  // into thirds.
  const n = box.bands.length + 1;
  const bandTop = (i: number) => y + (h * (i + 1)) / n;
  // Printed stats: Grail Light at 10 pt, one size whether "9/6" or "10/11" (digits ~29 px
  // tall, tops 3 px below the box top, bottoms at 65, centred), no outline; only an unusually
  // long value gives ground.
  const statSize = stat && stat.length > 6 ? 30 : 41.7;
  return (
    <g>
      <clipPath id={id}><path d={d} /></clipPath>
      <path d={d} fill={box.fill} />
      {box.bands.map((fill, i) => (
        <rect key={i} x={x} y={bandTop(i)} width={w} height={y + h - bandTop(i)} fill={fill} clipPath={`url(#${id})`} />
      ))}
      {box.badge && (
        <image href={assetHref(box.badge)} x={x} y={y} width={w} height={h} preserveAspectRatio={`${box.badgeAlign} slice`} clipPath={`url(#${id})`} />
      )}
      {box.icon && box.iconRect && (
        <image href={assetHref(box.icon)} x={box.iconRect.x} y={box.iconRect.y} width={box.iconRect.w} height={box.iconRect.h} preserveAspectRatio="xMidYMid meet" />
      )}
      <path d={d} fill="none" stroke={INK} strokeWidth={4} />
      {stat && (
        <text
          x={x + w / 2 + (side === "left" ? -2 : 2)} y={y + 32} textAnchor="middle"
          fontFamily={statFont} fontSize={statSize}
          fill={box.darkText ? INK : "#fff"}
        >
          {stat}
        </text>
      )}
    </g>
  );
}

// Server-only layers, under the chrome: white card, the washes clipped to the border (each
// brigade after the first fades in through a luminance mask, black to white over washBands —
// the same bands as the browser preview's CSS masks; a dual-alignment card's evil column
// fades in over its good column the same way, left to right), and the art window
// (cover-cropped), which on a full-art card is the whole card.
function RasterLayers({ card, idPrefix, assetHref, art }: {
  card: DesignCard; idPrefix: string; assetHref: (publicPath: string) => string; art: string | null;
}) {
  const B = RECTS.border, A = artRect(card);
  // Every wash with its column's fade-in band; ids count across the columns.
  let k = 0;
  const columns = washColumns(card).map((col) => {
    const bands = washBands(col.length);
    return col.map((src, i) => ({ src, band: bands[i], k: k++ }));
  });
  const split = columns.length > 1 ? washBands(2)[1]! : null;
  return (
    <>
      <rect x={0} y={0} width={CW} height={CH} fill="#fff" />
      <defs>
        <clipPath id={`${idPrefix}wb`}><rect x={B.x} y={B.y} width={B.w} height={B.h} rx={B.r} /></clipPath>
        <clipPath id={`${idPrefix}wa`}><rect x={A.x} y={A.y} width={A.w} height={A.h} rx={A.r} /></clipPath>
        {split && (
          <>
            <linearGradient id={`${idPrefix}wx`} x1="0" y1="0" x2="1" y2="0">
              <stop offset={split.from / 100} stopColor="#000" />
              <stop offset={split.to / 100} stopColor="#fff" />
            </linearGradient>
            <mask id={`${idPrefix}wh`} maskUnits="userSpaceOnUse" x={B.x} y={B.y} width={B.w} height={B.h}>
              <rect x={B.x} y={B.y} width={B.w} height={B.h} fill={`url(#${idPrefix}wx)`} />
            </mask>
          </>
        )}
        {columns.flat().map((w) => w.band && (
          <g key={w.k}>
            <linearGradient id={`${idPrefix}wg${w.k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset={w.band.from / 100} stopColor="#000" />
              <stop offset={w.band.to / 100} stopColor="#fff" />
            </linearGradient>
            <mask id={`${idPrefix}wm${w.k}`} maskUnits="userSpaceOnUse" x={B.x} y={B.y} width={B.w} height={B.h}>
              <rect x={B.x} y={B.y} width={B.w} height={B.h} fill={`url(#${idPrefix}wg${w.k})`} />
            </mask>
          </g>
        ))}
      </defs>
      <g clipPath={`url(#${idPrefix}wb)`}>
        {columns.map((col, c) => (
          <g key={c} {...(c > 0 ? { mask: `url(#${idPrefix}wh)` } : {})}>
            {col.length === 0 && <rect x={B.x} y={B.y} width={B.w} height={B.h} fill="#b9b3aa" />}
            {col.map((w) => (
              <image
                key={w.k} href={assetHref(w.src)} x={B.x} y={B.y} width={B.w} height={B.h} preserveAspectRatio="xMidYMid slice"
                {...(w.band ? { mask: `url(#${idPrefix}wm${w.k})` } : {})}
              />
            ))}
          </g>
        ))}
      </g>
      <g clipPath={`url(#${idPrefix}wa)`}>
        {art ? (
          <>
            <rect x={A.x} y={A.y} width={A.w} height={A.h} fill="#fff" />
            <image href={art} x={A.x} y={A.y} width={A.w} height={A.h} preserveAspectRatio="xMidYMid slice" />
          </>
        ) : (
          <rect x={A.x} y={A.y} width={A.w} height={A.h} fill="rgba(35,31,32,.42)" />
        )}
      </g>
    </>
  );
}

export default function CardSvg({
  card, idPrefix, fonts, assetHref, noArt, annotations, year, rasters,
}: CardSvgProps) {
  const uid = idPrefix;
  const left = iconBox(card, "left");
  const right = iconBox(card, "right");
  const classes = classIcons(card);
  const fit = textFit(card);
  const approximate = isPreviewApproximate(card);
  const fullArt = isFullArt(card);

  const A = RECTS.art, B = RECTS.border, T = RECTS.textBox, I = RECTS.textInset;
  const name = printedName(card) || "Card Name";
  // Title: right-aligned into the art window's edge; centered between the boxes when there is
  // a right box (Covenants / Curses, dual-alignment cards); a Lost Soul, which has no box,
  // centers on the card with the art window's width to use, inset the same on both sides.
  // Fixed at 9 pt, squeezed only when its real width overruns the frame.
  const lostSoul = (card.cardType ?? []).includes("LostSoul");
  const titleEdge = RECTS.title.x + RECTS.title.w - TITLE_INSET;
  const titleLeft = lostSoul ? CW - titleEdge : RECTS.title.x;
  const titleRight = right ? right.rect.x - 12 : titleEdge;
  const titleAvail = titleRight - titleLeft;
  const titleSize = TITLE_SIZE;
  const titleSqueeze = textWidth(name, "title", titleSize) * TITLE_KERN > titleAvail;
  const titleX = lostSoul ? CW / 2 : right ? (titleLeft + titleRight) / 2 : titleRight;
  const titleAnchor = lostSoul || right ? "middle" : "end";
  const ids = card.identifiers ?? [];

  // Ability: the lines textFit wrapped, at the printed size, top-anchored and never shrunk,
  // so the picture and the fit verdict agree. A long one runs into the verse, and the pill
  // at the bottom says by how much.
  const abilityRows: { text: string; y: number }[] = [];
  let abilityTop = T.y + TM.ability.top;
  fit.paragraphs.forEach((lines, p) => {
    if (p) abilityTop += TM.ability.paragraphGap;
    for (const text of lines) {
      abilityRows.push({ text, y: baselineIn(abilityTop, TM.ability.pitch, TM.ability.size) });
      abilityTop += TM.ability.pitch;
    }
  });

  // Verse: stacked up from the fixed reference line on the dark part of the box, and
  // justified the way print does it — every line but the last stretches its word spaces.
  const verseRows = fit.verseLines.map((text, i) => {
    const top = T.y + fit.verseTop + i * TM.verse.pitch;
    const spaces = text.split(" ").length - 1;
    const slack = TEXT_WIDTH - textWidth(text, "italic", TM.verse.size);
    const last = i === fit.verseLines.length - 1;
    return {
      text,
      y: baselineIn(top, TM.verse.pitch, TM.verse.size),
      wordSpacing: !last && spaces > 0 && slack > 0 ? slack / spaces : 0,
    };
  });

  // Credits: two right-aligned lines, the illustrator at 5 pt and the copyright at 4 pt, on
  // the finished cards' baselines (979 and 999.5), their ink stopping TITLE_INSET inside the
  // art window's edge like the title.
  const C = RECTS.credits;
  const creditRight = C.x + C.w - TITLE_INSET;
  const creditRows = [
    { text: `Illus. ${card.artistCredit?.trim() || "Artist Unknown"}`, size: 20.8, y: C.y + 22.7 },
    { text: `© ${year} Cactus Game Design, Inc.`, size: 16.7, y: C.y + 43.2 },
  ].map((row) => ({ ...row, text: clampText(row.text, row.size, C.w) }));

  // Identifier bubble — a pill straddling the art window and the text box: an opaque mid
  // gray with a 2 px black outline on the finished cards, its bold text 18 px, 2 px above
  // the middle.
  const ID = RECTS.idBubble;
  const idSize = 18, idPadX = 15;
  const idText = ids.length ? clampText(ids.join(", "), idSize, ID.w - 2 * idPadX) : "";
  const idW = idText ? Math.min(ID.w, textWidth(idText, "bold", idSize) + 2 * idPadX) : 0;

  const pills = annotations ? [
    ...(fit.over > 0 ? [{ key: "over", text: `Ability doesn't fit · ${fit.over} line${fit.over === 1 ? "" : "s"} over`, fill: "rgba(179,38,30,.92)" }] : []),
    ...(approximate ? [{ key: "approximate", text: "preview approximate", fill: "rgba(0,0,0,.7)" }] : []),
  ] : [];

  return (
    <svg
      viewBox={`0 0 ${CW} ${CH}`} aria-hidden="true"
      {...(rasters
        ? { xmlns: "http://www.w3.org/2000/svg", width: CW, height: CH }
        : { style: { position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" } })}
    >
      {rasters && <RasterLayers card={card} idPrefix={uid} assetHref={assetHref} art={rasters.art} />}
      <defs>
        <linearGradient id={`${uid}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.8" />
          <stop offset={fit.gradient.light / T.h} stopColor="#fff" stopOpacity="0.8" />
          <stop offset={fit.gradient.dark / T.h} stopColor={INK} stopOpacity="1" />
          <stop offset="1" stopColor={INK} stopOpacity="1" />
        </linearGradient>
        <filter id={`${uid}s`} x="-20%" y="-40%" width="140%" height="180%">
          <feDropShadow dx="0" dy="2" stdDeviation="1" floodColor="#000" floodOpacity="0.8" />
        </filter>
      </defs>
      <rect x={T.x} y={T.y} width={T.w} height={T.h} rx={T.r} fill={`url(#${uid}g)`} stroke={INK} strokeWidth={4} />
      {/* A full-art card has no art window or border to outline. */}
      {!fullArt && <rect x={A.x} y={A.y} width={A.w} height={A.h} rx={A.r} fill="none" stroke={INK} strokeWidth={4} />}
      {!fullArt && <rect x={B.x} y={B.y} width={B.w} height={B.h} rx={B.r} fill="none" stroke={INK} strokeWidth={BORDER_STROKE} />}
      {left && <IconBoxG id={`${uid}l`} box={left} side="left" fullArt={fullArt} statFont={fonts.stat} assetHref={assetHref} />}
      {right && <IconBoxG id={`${uid}r`} box={right} side="right" fullArt={fullArt} statFont={fonts.stat} assetHref={assetHref} />}
      {classes.map((c, i) => (
        <image key={`${c.src}-${i}`} href={assetHref(c.src)} x={c.rect.x} y={c.rect.y} width={c.rect.w} height={c.rect.h} preserveAspectRatio="xMidYMid meet" />
      ))}
      <clipPath id={`${uid}t`}><rect x={titleLeft - TITLE_PAD} y={RECTS.title.y - 12} width={titleAvail + 2 * TITLE_PAD} height={RECTS.title.h + 24} /></clipPath>
      {/* Title: a white face carrying a black contour, over a dark copy of itself offset to
            the lower right — the two things that make printed names read on any wash. */}
      {[TITLE_SHADOW, null].map((shadow, i) => (
        <text
          key={i}
          x={titleX} y={RECTS.title.y + TITLE_BASELINE} textAnchor={titleAnchor}
          clipPath={`url(#${uid}t)`} fontFamily={fonts.title} fontSize={titleSize}
          fill={shadow ? INK : "#fff"} stroke={INK} strokeWidth={shadow ? TITLE_SHADOW.spread : TITLE_EDGE} paintOrder="stroke" style={{ paintOrder: "stroke" }}
          transform={shadow ? `translate(${shadow.dx} ${shadow.dy})` : undefined}
          {...(titleSqueeze ? { textLength: titleAvail, lengthAdjust: "spacingAndGlyphs" as const } : {})}
        >
          {name}
        </text>
      ))}

      <g fontFamily={fonts.body} style={{ fontKerning: "none" }}>
        {noArt && (
          <text
            x={A.x + A.w / 2} y={baselineIn(A.y + (A.h - 26 * 1.4) / 2, 26 * 1.4, 26)} textAnchor="middle"
            fontSize={26} letterSpacing={26 * 0.14} fill="rgba(255,255,255,.62)"
          >
            NO ART
          </text>
        )}

        {/* identifier bubble */}
        {idText && (
          <g>
            <rect
              x={ID.x + (ID.w - idW) / 2} y={ID.y} width={idW} height={ID.h} rx={ID.h / 2}
              fill="#646466" stroke={INK} strokeWidth={2}
            />
            <text
              x={ID.x + ID.w / 2} y={baselineIn(ID.y + (ID.h - idSize) / 2, idSize, idSize) - 2} textAnchor="middle"
              fontSize={idSize} fontWeight={700} fill="#fff"
            >
              {idText}
            </text>
          </g>
        )}

        {/* ability */}
        {abilityRows.map((row, i) => (
          <text key={i} x={I.x + I.w / 2} y={row.y} textAnchor="middle" fontSize={TM.ability.size} fontWeight={700} fill={INK}>
            {row.text}
          </text>
        ))}

        {/* verse and its reference */}
        {verseRows.map((row, i) => (
          <text
            key={i} x={I.x} y={row.y} fontSize={TM.verse.size} fontStyle="italic" fill="#f2efe4"
            {...(row.wordSpacing ? { wordSpacing: row.wordSpacing } : {})}
          >
            {row.text}
          </text>
        ))}
        {card.reference && (
          <text
            x={I.x + I.w} y={baselineIn(T.y + TM.reference.top, TM.reference.size, TM.reference.size)} textAnchor="end"
            fontSize={TM.reference.size} fontWeight={700} fill="#f2efe4"
          >
            {card.reference}
          </text>
        )}

        {/* credits */}
        <g filter={`url(#${uid}s)`} fill="#fff" fontWeight={700}>
          {creditRows.map((row, i) => (
            <text key={i} x={creditRight} y={row.y} textAnchor="end" fontSize={row.size}>{row.text}</text>
          ))}
        </g>

        {/* our own annotations, stacked up from the bottom-left corner */}
        {pills.map((pill, i) => {
          const w = textWidth(pill.text, "bold", PILL.size) + 2 * PILL.padX;
          const top = PILL.bottom - (pills.length - i) * PILL.h - (pills.length - 1 - i) * PILL.gap;
          return (
            <g key={pill.key} {...(pill.key === "over" ? { "data-fit": "over" } : {})}>
              <rect x={PILL.x} y={top} width={w} height={PILL.h} rx={PILL.r} fill={pill.fill} />
              <text
                x={PILL.x + PILL.padX} y={baselineIn(top, PILL.h, PILL.size)}
                fontSize={PILL.size} fontWeight={700} fill="#fff"
              >
                {pill.text}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
