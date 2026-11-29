// Prints the KJV text of each verse from api.bible, so a Beginnings card's scripture is
// copied, not remembered. Verse ids are api.bible's: GEN.6.8, 1SA.17.45, LUK.15.16.
//
//   npx tsx --env-file=.env.local scripts/learn/beginnings/kjv.ts GEN.6.8 GEN.37.3
//
// The set writes "Lord" where the KJV prints LORD, straight apostrophes, no paragraph
// marks, and "..." where a verse stops mid-sentence; this prints the set's form.
const KJV = "de4e12af7f28f599-02";
const key = process.env.API_BIBLE_KEY;
if (!key) throw new Error("API_BIBLE_KEY is not set (run with --env-file=.env.local)");

async function main() {
  for (const id of process.argv.slice(2)) {
    const res = await fetch(
      `https://api.scripture.api.bible/v1/bibles/${KJV}/verses/${id}` +
        "?content-type=text&include-verse-numbers=false&include-titles=false&include-notes=false",
      { headers: { "api-key": key! } },
    );
    if (!res.ok) { console.log(`${id}\tHTTP ${res.status}`); continue; }
    const { data } = await res.json();
    const text = String(data.content)
      .replace(/¶/g, "").replace(/\s+/g, " ").trim()
      .replace(/\bLORD\b/g, "Lord").replace(/[‘’]/g, "'")
      .replace(/[:;,]$/, "...");
    console.log(`${id}\t${text}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
