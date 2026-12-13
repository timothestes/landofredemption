import { CARD_SETS, setBySlug } from "@/lib/cards/sets";
import { setCardList } from "@/lib/cards/setCardList";

// One plain-text card list per set, built once: the catalog only changes on deploy.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return CARD_SETS.map((s) => ({ slug: s.slug }));
}

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  const { slug } = await params;
  const set = setBySlug(slug);
  if (!set) return new Response("Not Found", { status: 404 });
  return new Response(setCardList(set), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-card-list.txt"`,
    },
  });
}
