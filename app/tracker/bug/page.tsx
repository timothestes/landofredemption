import BugReportForm from "@/components/bug-report/BugReportForm";

export const metadata = { title: "Report a Bug" };

/** The form on a page of its own, for links from elsewhere. On the site itself it opens on top of the page (ReportBugLink). */
export default function BugPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-10">
      <h1 className="font-cinzel text-3xl font-bold tracking-tight sm:text-4xl">Report a Bug</h1>
      <div className="mt-6 max-w-lg">
        <BugReportForm />
      </div>
    </div>
  );
}
