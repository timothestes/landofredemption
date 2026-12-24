import Link from "next/link";
import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { createAnonClient } from "@/utils/supabase/anon";
import { resolveLegacyWpParams } from "@/lib/wp/legacyParams";
import TopNav from "@/components/top-nav";
import SiteFooter from "@/components/site-footer";
import LogoStar from "@/components/christmas/logo-star";
import { loadPublishedPosts } from "@/app/articles/lib/queries";
import PostCard from "@/app/articles/components/PostCard";

export const metadata: Metadata = {
  title: { absolute: "Land of Redemption – Redemption CCG Strategy, Deck Building, and Tournaments" },
  alternates: { canonical: "/" },
};

const LINKS = [
  { href: "/decklist", title: "Deck Builder", desc: "Build, validate, and share Redemption decks." },
  { href: "/sets", title: "Card Sets", desc: "Browse every set, newest first." },
  { href: "/tournaments", title: "Tournaments", desc: "Events, standings, and live pairings." },
  { href: "/play", title: "Play Online", desc: "Play Redemption in your browser." },
  { href: "/rulings", title: "Rulings", desc: "Search official card rulings." },
  { href: "/resources", title: "Resources", desc: "Rulebooks, guides, and player documents." },
] as const;

export default async function Index(props: {
  searchParams: Promise<{
    code?: string;
    error?: string;
    error_description?: string;
    p?: string;
    page_id?: string;
    cat?: string;
  }>;
}) {
  const searchParams = await props.searchParams;

  if (searchParams.code) {
    redirect(
      `/auth/callback?code=${encodeURIComponent(searchParams.code)}&redirect_to=/tracker/reset-password`,
    );
  }

  if (searchParams.error) {
    // Token expired or invalid — send back to forgot-password with a message
    redirect(
      `/forgot-password?${new URLSearchParams({ error: searchParams.error_description ?? "The reset link has expired. Please request a new one." }).toString()}`,
    );
  }

  const legacy = await resolveLegacyWpParams(searchParams, async (id) => {
    const { data } = await createAnonClient()
      .from("posts").select("slug").eq("wp_post_id", id).maybeSingle();
    return data?.slug ?? null;
  });
  if (legacy.kind === "not-found") notFound();
  if (legacy.kind === "redirect") permanentRedirect(legacy.to);

  const { posts } = await loadPublishedPosts({ page: 1 });
  const [lead, ...rest] = posts.slice(0, 5);

  return (
    <div className="flex min-h-screen flex-col bg-background [.custom_&]:bg-transparent">
      <TopNav />
      {/* Masthead. The archived splash art, re-inked per theme: a pen drawing on
          the light page, only the face lit in dark, stained-glass light in Custom.
          The band is the theme's own background, and each art file is baked onto
          that colour (scripts/hero-art/build.sh), so it needs no blend mode. (The
          exception is a Custom theme in someone's own colours: a grey file, tinted
          by the inner div. Without bg-background under it, that tint flashes as a
          bright gradient until the file arrives.) The file comes from the
          --hero-art variable in globals.css, so only the active theme's file
          downloads. The source plate is a crushed near-black render (grey
          17-41/255): never filter it at runtime, rebuild the files.
          From `md`: the figure fills the right of the band, faded in from the left
          and from the top, so the cropped cape doesn't run into the nav's line.
          Below `md`: a head-and-shoulders crop of the same file sits beside a
          narrower wordmark and fades out before the subtitle. */}
      <section className="relative overflow-hidden border-b border-border bg-background">
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 top-0 h-[150px] w-[188px] bg-background bg-[image:var(--hero-art)] bg-[length:484px_auto] bg-[position:-121px_-16px] bg-no-repeat [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,black_38%),linear-gradient(to_bottom,black_50%,transparent)] md:bottom-0 md:h-full md:w-[42%] md:bg-cover md:bg-[position:50%_30%] md:[mask-image:linear-gradient(to_right,transparent_12%,black_45%),linear-gradient(to_bottom,transparent,black_6rem)] lg:w-[min(60%,52rem)]"
        >
          <div className="absolute inset-0 bg-[image:var(--hero-tint,none)] mix-blend-multiply" />
        </div>
        <div className="relative mx-auto w-full max-w-5xl px-4 py-10 sm:py-14 lg:py-20">
          <h1 className="sr-only">
            Land of Redemption – Redemption CCG Strategy, Deck Building, and Tournaments
          </h1>
          <div className="relative max-w-[56%] sm:max-w-md">
            <img
              src="/brand/lor-wordmark-dark.webp"
              alt=""
              width={450}
              height={122}
              className="h-auto w-full dark:hidden"
            />
            <img
              src="/brand/lor-wordmark.webp"
              alt=""
              width={450}
              height={122}
              className="hidden h-auto w-full dark:block"
            />
            <span aria-hidden className="logo-shine" />
            <LogoStar className="h-[90%]" />
          </div>
          <p className="mt-10 max-w-lg text-muted-foreground sm:mt-5 sm:text-lg">
            Strategy, deck building, and tournaments for Redemption — the collectible card
            game based on the Bible.
          </p>
          {/* Learning is the one green action: a newcomer's first step. Returning
              players still have Build a deck here and in the nav. */}
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/learn"
                prefetch={false}
                className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Learn to play
              </Link>
              <Link
                href="/decklist/card-search"
                prefetch={false}
                className="inline-flex min-h-11 items-center rounded-md border border-border px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted/40"
              >
                Build a deck
              </Link>
            </div>
            <Link
              href="/tournaments"
              className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Upcoming tournaments →
            </Link>
          </div>
        </div>
      </section>
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-8">
        {/* Section index, newspaper-style: hairlines instead of six identical boxes.
            Six items: three rows of two on phones, two of three on tablets, one row from lg. */}
        <nav
          aria-label="Site sections"
          className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6 lg:gap-x-0 lg:divide-x lg:divide-border/60"
        >
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="group min-w-0 lg:px-5 lg:first:pl-0 lg:last:pr-0"
            >
              <div className="font-semibold transition-colors group-hover:text-primary">{l.title}</div>
              <p className="mt-1 text-sm text-muted-foreground">{l.desc}</p>
            </Link>
          ))}
        </nav>

        <section className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-semibold">Latest articles</h2>
            <Link href="/articles" className="text-sm text-muted-foreground hover:text-foreground">
              All articles →
            </Link>
          </div>
          {lead && (
            <div className="grid gap-6 md:grid-cols-2">
              <PostCard post={lead} priority headingLevel={3} />
              <div className="flex flex-col divide-y divide-border/60">
                {rest.map((post) => (
                  <PostCard key={post.slug} post={post} variant="compact" headingLevel={3} />
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
      <SiteFooter />
    </div>
  );
}
