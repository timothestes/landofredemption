import { cn } from "@/lib/utils";

const PANEL_BUTTON =
  "min-h-11 rounded-md px-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8D9AE]";
export const MAIN = cn(PANEL_BUTTON, "bg-[#FFF1C4] text-[#0A1230] hover:bg-white");
export const QUIET = cn(PANEL_BUTTON, "border border-[#E8D9AE]/50 bg-[#0A1230]/70 text-[#FFF1C4] hover:bg-[#1A2657]");

/** Words over the game once the walk is over. */
export function Panel({ dark = false, children }: { dark?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "absolute inset-0 flex flex-col items-center justify-center px-6 text-center transition-colors duration-700 animate-in fade-in",
        dark ? "bg-[#040817]/85" : "bg-[#040817]/65",
      )}
      style={{ textShadow: "0 1px 12px #040817" }}
    >
      {children}
    </div>
  );
}
