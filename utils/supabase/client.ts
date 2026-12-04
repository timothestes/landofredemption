import { createBrowserClient } from "@supabase/ssr";
import { authLock } from "./authLock";

export const createClient = () =>
  createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { lock: authLock } },
  );
