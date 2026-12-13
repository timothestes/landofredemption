import Link from "next/link";
import TopNav from "@/components/top-nav";
import SiteFooter from "@/components/site-footer";
import { CARD_SETS, setBrowseHref, setGroup, setYear, ytgUrl, type CardSet } from "@/lib/cards/sets";
import SetPicture from "./SetPicture";

export const metadata = {
  title: "Card Sets",
  description:
    "Every Redemption CCG card set, newest first. Open a set to see all of its cards.",
  alternates: { canonical: "/sets" },
};

// The site's small-caps label, minus `uppercase`: it would print "2020S".
const LABEL = "text-[11px] font-medium tracking-[0.1em] text-muted-foreground";

/** CARD_SETS is already newest first, so groups come out in order. */
function byDecade(sets: readonly CardSet[]) {
  const groups: { label: string; sets: CardSet[] }[] = [];
  for (const set of sets) {
    const label = setGroup(set);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.sets.push(set);
    else groups.push({ label, sets: [set] });
  }
  return groups;
}

export default function SetsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-10">
        <h1 className="font-cinzel text-3xl font-bold tracking-tight sm:text-4xl">Card Sets</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Every Redemption set, newest first. Open one to see its cards in the deck builder.
        </p>

        {byDecade(CARD_SETS).map((group) => (
          <section key={group.label} aria-label={group.label} className="mt-8">
            <h2 className={`border-b border-border/60 pb-2 ${LABEL}`}>{group.label}</h2>
            <ul className="mt-2 grid grid-cols-3 gap-x-2 gap-y-2 sm:grid-cols-4 md:grid-cols-6">
              {group.sets.map((set) => {
                const year = setYear(set);
                return (
                  <li key={set.slug} className="flex flex-col items-center text-center">
                    {/* No prefetch: the deck builder route bundles the whole card catalog. */}
                    <Link
                      href={setBrowseHref(set.slug)}
                      prefetch={false}
                      className="group flex w-full flex-col items-center gap-2 rounded-md px-1 pb-1 pt-4 transition-colors hover:bg-muted/40"
                    >
                      <SetPicture picture={set.picture} />
                      <span className="text-sm font-medium leading-tight transition-colors group-hover:text-primary">
                        {set.name}
                      </span>
                      {year !== null && (
                        <span className="text-xs tabular-nums text-muted-foreground">{year}</span>
                      )}
                    </Link>
                    {set.ytg && (
                      <a
                        href={ytgUrl(set.ytg)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center text-xs text-muted-foreground transition-colors hover:text-foreground"
                      >
                        Buy at YTG ↗
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  );
}
