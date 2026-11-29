// Lists catalog printings to borrow art from for a new Beginnings card: name, scan file
// (imgFile), type, brigade, stats, reference and artist. Tissot art is left out (Tim's rule
// for this set); pass --tissot to see it anyway.
//
//   npx tsx --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/find-art.ts \
//       [--name <regex>] [--ref <regex>] [--type <regex>] [--brigade <word>] [--tissot]
//
// e.g. --ref "^Genesis" --type "Evil|EE"   or   --name "\\b(Bow|Arrows?)\\b"
import { CARDS } from "@/lib/cards/lookup";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const name = arg("name"), ref = arg("ref"), type = arg("type"), brigade = arg("brigade");
const tissot = process.argv.includes("--tissot");
const rows = CARDS.filter((c) =>
  (!name || new RegExp(name, "i").test(c.name)) &&
  (!ref || new RegExp(ref, "i").test(c.reference)) &&
  (!type || new RegExp(type, "i").test(c.type)) &&
  (!brigade || c.brigade.split("/").some((b) => b.trim().toLowerCase() === brigade.toLowerCase())) &&
  (tissot || !/Tissot/i.test(c.artist)),
);
for (const c of rows) {
  console.log([c.name, c.imgFile, c.type, c.brigade, `${c.strength}/${c.toughness}`, c.reference, c.artist || "?"].join(" | "));
}
console.log(`${rows.length} printing(s)`);
