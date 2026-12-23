/**
 * Shared card image URL utilities.
 *
 * Consolidates the many duplicate definitions of sanitizeImgFile() and
 * getCardImageUrl() that were scattered across the codebase.
 */

import { isFoil, stripFoil } from "@/lib/cards/foil";
import imgVersions from "@/lib/cards/generated/imgVersions.json";

const BLOB_BASE_URL = process.env.NEXT_PUBLIC_BLOB_BASE_URL || '';

/** CSS aspect-ratio of the card images getCardImageUrl points at: the blob
 *  store's cards are 345×495 (the size catalogRow.ts's CARD_IMAGE_WIDTH /
 *  CARD_IMAGE_HEIGHT normalize released art to). Set it on an <img> to reserve
 *  the card's height before the image loads. */
export const CARD_IMAGE_ASPECT_RATIO = '345 / 495';

// imgFile → replacement version (catalog editor). Keyed on SANITIZED names;
// non-empty entries append ?v= so a deploy busts every cached replaced image.
const IMG_VERSIONS = imgVersions as Record<string, number>;

function versionSuffix(sanitized: string): string {
  const v = IMG_VERSIONS[sanitized];
  return v ? `?v=${v}` : "";
}

/** Drop the foil mark, strip trailing .jpg / .jpeg and map path-breaking slashes, so we can append
 *  a canonical extension. Slash→underscore matches how the legacy deck-preview
 *  builders (and the blob store's actual filenames) always treated slashes. */
export function sanitizeImgFile(f: string): string {
  return stripFoil(f).replace(/\//g, "_").replace(/\.jpe?g$/i, "");
}

/** Raise when lib/cards/foilLook.ts changes: foil pictures are cached for a year. */
const FOIL_LOOK = 1;

function cardArtUrl(imgFile: string): string {
  const sanitized = sanitizeImgFile(imgFile);
  if (isFoil(imgFile)) {
    const v = IMG_VERSIONS[sanitized];
    return `/api/foil/${encodeURIComponent(sanitized)}.jpg?look=${FOIL_LOOK}${v ? `&v=${v}` : ""}`;
  }
  return `${BLOB_BASE_URL}/card-images/${sanitized}.jpg${versionSuffix(sanitized)}`;
}

/**
 * Build the full Vercel Blob URL for a card image.
 *
 * - A foil copy (`#foil`) gets its own picture, with the foil look already in it,
 *   from app/api/foil. That address is site-relative: server code that fetches the
 *   image, or puts it in a page's metadata, must pass stripFoil(imgFile).
 * - Paths that already start with `/` are returned as-is (local assets).
 * - Empty strings return `''`.
 */
export function getCardImageUrl(imgFile: string): string {
  if (!imgFile) return '';
  if (imgFile.startsWith('forge:')) return ''; // opaque Forge ref — resolved via the forge resolver, never the public CDN
  if (imgFile.startsWith('/')) return imgFile;
  return cardArtUrl(imgFile);
}

/**
 * Nullable variant — useful for optional preview-card fields.
 *
 * Returns `null` when `imgFile` is nullish or the blob base URL is missing.
 */
export function getCardImageUrlOrNull(imgFile: string | null | undefined): string | null {
  if (!imgFile) return null;
  if (imgFile.startsWith('forge:')) return null;
  if (imgFile.startsWith('/')) return imgFile; // local assets & same-origin proxy URLs
  if (!BLOB_BASE_URL) return null;
  return cardArtUrl(imgFile);
}
