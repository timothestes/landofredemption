import type { Metadata } from "next";
import { createClient } from "@/utils/supabase/server";
import JudgeInvite from "./JudgeInvite";

// The judge invite link: /invite/judge#<token>. The token is in the fragment, so this request never carries it; the
// client reads it (design 2026-12-06 §6.6). Outside /tracker so the middleware doesn't send a signed-out visitor
// away before the fragment is read.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Judge invite",
  robots: { index: false, follow: false },
};

export default async function JudgeInvitePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return <JudgeInvite signedIn={!!user} />;
}
