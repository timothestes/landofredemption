import type { Card } from "../../decklist/card-search/utils";
import { parseDeckText } from "../../decklist/card-search/utils/deckImportExport";
import { foilOf, isFoil, stripFoil } from "@/lib/cards/foil";
import { RENAMED_CARDS } from "@/lib/cards/renamedCards";

export interface CollectionCsvRow {
  card: Card;
  quantity: number;
}

export interface CsvImportResult {
  rows: CollectionCsvRow[];
  errors: string[];
  warnings: string[];
}

/** Normalize apostrophe variants so smart quotes match standard ones, and an old spelling to the corrected name. */
function normalizeCardName(name: string): string {
  const n = name.replace(/[‘’‛′]/g, "'");
  return RENAMED_CARDS[n] ?? n;
}

/** RFC-4180 style parser: handles quoted fields, escaped quotes, commas and newlines in fields. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

const QUANTITY_HEADERS = ["quantity", "qty", "count", "amount", "owned"];
const NAME_HEADERS = ["name", "card", "card name", "card_name", "cardname"];
const SET_HEADERS = ["set", "set code", "set_code", "card_set", "edition"];
const IMG_HEADERS = ["imgfile", "img file", "img_file", "image", "card_img_file"];

function findColumn(headers: string[], candidates: string[]): number {
  return headers.findIndex((h) => candidates.includes(h));
}

/**
 * Parse a collection import file, auto-detecting the format:
 *  - Tab-separated → the deck builder's .txt format (shared interchange). Main
 *    and Reserve cards both count as owned; the Tokens/maybeboard section is
 *    ignored. This lets any deck .txt be imported straight into a collection.
 *  - Otherwise → legacy comma CSV (still accepted for older exports).
 */
export function parseCollectionFile(text: string, allCards: Card[]): CsvImportResult {
  if (text.includes("\t")) {
    const result = parseDeckText(text, allCards);
    const map = new Map<string, CollectionCsvRow>();
    for (const dc of result.deck?.cards ?? []) {
      if (dc.zone === "maybeboard") continue; // tokens / scratchpad aren't owned cards
      const key = `${dc.card.name}|${dc.card.set}|${dc.card.imgFile}`;
      const existing = map.get(key);
      if (existing) existing.quantity += dc.quantity;
      else map.set(key, { card: dc.card, quantity: dc.quantity });
    }
    splitFoils(text, allCards, map);
    return { rows: Array.from(map.values()), errors: result.errors, warnings: result.warnings };
  }
  return parseCollectionCsv(text, allCards);
}

/**
 * The deck parser ignores the image column, which is where our export marks a
 * foil, so it counts foil lines as regular copies. Move those to their foil.
 */
function splitFoils(text: string, allCards: Card[], map: Map<string, CollectionCsvRow>) {
  for (const line of text.split("\n")) {
    const [qty, rawName, set, imgFile] = line.split("\t").map((f) => f.trim());
    if (!imgFile || !isFoil(imgFile)) continue;
    const name = normalizeCardName(rawName);
    const card = allCards.find((c) => c.hasFoil && c.name === name && c.set === set);
    const regular = card && map.get(card.dataLine);
    const quantity = parseInt(qty, 10);
    if (!card || !regular || !(quantity > 0)) continue;
    regular.quantity -= quantity;
    if (regular.quantity <= 0) map.delete(card.dataLine);
    const foil = foilOf(card);
    const existing = map.get(foil.dataLine);
    if (existing) existing.quantity += quantity;
    else map.set(foil.dataLine, { card: foil, quantity });
  }
}

/**
 * Parse a collection CSV. Expects a header row; columns are matched by name
 * (Quantity/Name required, Set/ImgFile optional). Card resolution order:
 * name+set+imgFile → name+set → name+officialSet → name only (warns when
 * several printings match).
 */
function parseCollectionCsv(text: string, allCards: Card[]): CsvImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows: CollectionCsvRow[] = [];

  const parsed = parseCsv(text.trim());
  if (parsed.length === 0) {
    return { rows, errors: ["File is empty"], warnings };
  }

  const headers = parsed[0].map((h) => h.trim().toLowerCase());
  const qtyCol = findColumn(headers, QUANTITY_HEADERS);
  const nameCol = findColumn(headers, NAME_HEADERS);
  const setCol = findColumn(headers, SET_HEADERS);
  const imgCol = findColumn(headers, IMG_HEADERS);

  if (qtyCol === -1 || nameCol === -1) {
    return {
      rows,
      errors: [
        'Could not find required columns. The CSV needs a header row with at least "Quantity" and "Name" columns.',
      ],
      warnings,
    };
  }

  // Index the catalog once so large imports stay fast
  const byFullKey = new Map<string, Card>();
  const bySetKey = new Map<string, Card>();
  const byOfficialSetKey = new Map<string, Card>();
  const byName = new Map<string, Card[]>();
  for (const card of allCards) {
    const name = normalizeCardName(card.name).toLowerCase();
    byFullKey.set(`${name}|${card.set}|${card.imgFile}`, card);
    if (!bySetKey.has(`${name}|${card.set}`)) bySetKey.set(`${name}|${card.set}`, card);
    if (!byOfficialSetKey.has(`${name}|${card.officialSet}`)) {
      byOfficialSetKey.set(`${name}|${card.officialSet}`, card);
    }
    const list = byName.get(name);
    if (list) list.push(card);
    else byName.set(name, [card]);
  }

  for (let i = 1; i < parsed.length; i++) {
    const lineNo = i + 1;
    const cols = parsed[i];
    const rawName = (cols[nameCol] || "").trim();
    const rawQty = (cols[qtyCol] || "").trim();
    if (!rawName) {
      errors.push(`Line ${lineNo}: Missing card name`);
      continue;
    }
    const quantity = parseInt(rawQty, 10);
    if (isNaN(quantity) || quantity < 1) {
      errors.push(`Line ${lineNo}: Invalid quantity "${rawQty}" for "${rawName}"`);
      continue;
    }

    const name = normalizeCardName(rawName).toLowerCase();
    const set = setCol !== -1 ? (cols[setCol] || "").trim() : "";
    const imgFile = imgCol !== -1 ? (cols[imgCol] || "").trim().replace(/\.(jpe?g|png)$/i, "") : "";

    let card: Card | undefined;
    if (set && imgFile) card = byFullKey.get(`${name}|${set}|${stripFoil(imgFile)}`);
    if (!card && set) card = bySetKey.get(`${name}|${set}`) || byOfficialSetKey.get(`${name}|${set}`);
    if (!card) {
      const candidates = byName.get(name);
      if (!candidates || candidates.length === 0) {
        errors.push(`Line ${lineNo}: Card not found: "${rawName}"${set ? ` (${set})` : ""}`);
        continue;
      }
      card = candidates[0];
      if (candidates.length > 1) {
        warnings.push(
          `Line ${lineNo}: Multiple printings of "${rawName}" found, using ${card.set}`
        );
      } else if (set) {
        warnings.push(
          `Line ${lineNo}: Set "${set}" not found for "${rawName}", using ${card.set}`
        );
      }
    }

    rows.push({ card: card.hasFoil && isFoil(imgFile) ? foilOf(card) : card, quantity });
  }

  return { rows, errors, warnings };
}

/**
 * Generate a collection .txt in the deck builder's tab-separated format:
 * `Quantity\tName\tSet\tImgFile`, sorted by name then set. No header row, so
 * the file imports directly into the deck builder (and back into a collection).
 */
export function generateCollectionTxt(
  entries: { card: Card; quantity: number }[]
): string {
  const sorted = [...entries].sort(
    (a, b) =>
      a.card.name.localeCompare(b.card.name) || a.card.set.localeCompare(b.card.set)
  );
  return sorted
    .map(({ card, quantity }) =>
      [quantity, normalizeCardName(card.name), card.set, card.imgFile].join("\t")
    )
    .join("\n");
}

/**
 * A spreadsheet of the collection with YTG prices, for selling. The header
 * names are ones parseCollectionCsv reads, so it can be imported again.
 */
export function generatePricedCsv(
  entries: { card: Card; quantity: number }[],
  priceOf: (card: Card) => number | null
): string {
  const field = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = ["Quantity", "Name", "Set Name", "Foil", "YTG Price", "Total", "Set Code", "ImgFile"];
  const rows = [...entries]
    .sort((a, b) => a.card.name.localeCompare(b.card.name) || a.card.set.localeCompare(b.card.set))
    .map(({ card, quantity }) => {
      const price = priceOf(card);
      return [
        String(quantity),
        normalizeCardName(card.name),
        card.officialSet || card.set,
        isFoil(card.imgFile) ? "Yes" : "",
        price === null ? "" : price.toFixed(2),
        price === null ? "" : (price * quantity).toFixed(2),
        card.set,
        card.imgFile,
      ];
    });
  return [header, ...rows].map((r) => r.map(field).join(",")).join("\n");
}

export function downloadPricedCsv(
  entries: { card: Card; quantity: number }[],
  priceOf: (card: Card) => number | null
) {
  // The byte order mark makes Excel read accented names correctly.
  download(`\ufeff${generatePricedCsv(entries, priceOf)}`, "text/csv", "redemption-collection-prices.csv");
}

export function downloadCollectionTxt(entries: { card: Card; quantity: number }[]) {
  download(generateCollectionTxt(entries), "text/plain", "redemption-collection.txt");
}

function download(content: string, type: string, filename: string) {
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
