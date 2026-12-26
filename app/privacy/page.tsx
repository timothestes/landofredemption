import TopNav from "@/components/top-nav";
import { DECK_COPY } from "@/app/decklist/scan/copy";
import SiteFooter from "@/components/site-footer";

export const metadata = {
  title: "Privacy",
  description: "How Land of Redemption handles your data, including photos sent to the card scanner.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="flex flex-col min-h-screen">
      <TopNav />
      <main className="flex-1 max-w-3xl mx-auto px-4 pt-8 pb-16 w-full">
        <h1 className="font-cinzel text-3xl font-bold tracking-tight text-foreground">Privacy</h1>

        <section className="mt-8">
          <h2 className="text-xl font-semibold text-foreground">Card scanner</h2>
          <p className="mt-3 text-base leading-relaxed text-foreground">
            Photos are sent to Anthropic to read the cards. Anthropic deletes them within 30 days
            unless its safety systems flag them (then up to two years) and does not train on them.
            We keep the text we read from each card, not the photo.
          </p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-foreground">
            <li>For each scan we also keep token counts and cost, and the text read from each card stays with your account.</li>
            <li>Text read from photos where no card matched is deleted after 30 days, in a monthly cleanup, so it can take up to two months.</li>
            <li>Scanning requires an account and is limited per user.</li>
            <li>{DECK_COPY.privacy}</li>
          </ul>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-semibold text-foreground">Online games</h2>
          <p className="mt-3 text-base leading-relaxed text-foreground">
            We keep a private record of games played online: the decks, the moves (with any notes written on cards),
            how the game ended, and which accounts played. We use it to improve the site, including to build a computer opponent. Chat
            is not kept in it, and neither are display names. If your account is deleted, its link to your games is removed.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
