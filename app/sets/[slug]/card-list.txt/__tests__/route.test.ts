import { describe, it, expect } from "vitest";
import { CARD_SETS } from "@/lib/cards/sets";
import { GET, generateStaticParams } from "../route";

const get = (slug: string) =>
  GET(new Request(`http://localhost/sets/${slug}/card-list.txt`), { params: Promise.resolve({ slug }) });

describe("/sets/[slug]/card-list.txt", () => {
  it("serves the set's card list as a text download", async () => {
    const res = await get("end-of-times");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="end-of-times-card-list.txt"');
    expect(await res.text()).toMatch(/^End of Times \(2026\)\n\n\d+ cards\n1\. Alpha and Omega\n/);
  });

  it("404s a set that does not exist", async () => {
    expect((await get("bogus")).status).toBe(404);
  });

  it("builds one file per set", () => {
    expect(generateStaticParams()).toEqual(CARD_SETS.map((s) => ({ slug: s.slug })));
  });
});
