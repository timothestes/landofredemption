import { NextResponse } from "next/server";
import { setCollectionCardQuantityAction } from "@/app/collection/actions";
import { saveTradeItemAction } from "@/app/trades/actions";
import type { TradeItem } from "@/app/trades/lib/tradeList";

/**
 * The last changes on /collection, sent with navigator.sendBeacon as the page
 * goes away: a server action started then is dropped by the browser.
 */
export async function POST(req: Request) {
  let body: {
    cards?: { name: string; set: string; imgFile: string; quantity: number }[];
    trades?: TradeItem[];
  };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const results = await Promise.all([
    ...(body.cards ?? []).map((c) => setCollectionCardQuantityAction(c.name, c.set, c.imgFile, c.quantity)),
    ...(body.trades ?? []).map((item) => saveTradeItemAction(item)),
  ]);
  return NextResponse.json({ success: results.every((r) => r.success) });
}
