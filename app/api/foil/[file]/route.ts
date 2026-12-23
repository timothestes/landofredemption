import { NextResponse } from 'next/server';
import { getCardImageUrl, sanitizeImgFile } from '@/app/shared/utils/cardImageUrl';
import { foilPicture } from '@/lib/cards/foilLook';
import { CARDS } from '@/lib/cards/lookup';

export const runtime = 'nodejs';

// Only cards that come in foil, so the route can't be made to process anything else.
const FOIL_FILES = new Map(
  CARDS.filter((c) => c.hasFoil || c.foilOnly).map((c) => [sanitizeImgFile(c.imgFile), c.imgFile]),
);

/** The picture of a foil copy (getCardImageUrl points here). Public card art, no auth. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const imgFile = FOIL_FILES.get((await params).file.replace(/\.jpg$/, ''));
  if (!imgFile) return NextResponse.json({ error: 'not a foil card' }, { status: 404 });

  const regular = getCardImageUrl(imgFile);
  try {
    const res = await fetch(encodeURI(regular));
    if (!res.ok) throw new Error(`card image ${res.status}`);
    const picture = await foilPicture(Buffer.from(await res.arrayBuffer()));
    return new NextResponse(new Uint8Array(picture), {
      headers: {
        'Content-Type': 'image/jpeg',
        // The address changes with the art (?v=) and the look (?look=).
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      },
    });
  } catch (e) {
    console.error('[foil] could not make', imgFile, e);
    // The regular card beats a missing one. Not cached, so the next request tries again.
    return NextResponse.redirect(regular, { status: 302, headers: { 'Cache-Control': 'no-store' } });
  }
}
