"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { openBugReport } from "./open";

const PAGE = "/tracker/bug";

/** "Report a bug": opens the form on top of this page. As a plain link it leads to the form's own page. */
export function ReportBugLink({ className, onClick, children }: { className?: string; onClick?: () => void; children: ReactNode }) {
  const onItsPage = usePathname() === PAGE;
  return (
    <a
      href={PAGE}
      className={className}
      onClick={(e) => {
        onClick?.();
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        if (!onItsPage) openBugReport();
      }}
    >
      {children}
    </a>
  );
}
