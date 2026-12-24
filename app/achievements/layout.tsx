import HeaderServer from "../../components/header-server";
import TopNav from "../../components/top-nav";
import SiteFooter from "../../components/site-footer";

export default function AchievementsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <HeaderServer />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-10">{children}</main>
      <SiteFooter />
    </div>
  );
}
