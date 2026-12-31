import { notFound } from "next/navigation";
import TopNav from "@/components/top-nav";
import { getPosterContext } from "../lib/auth";
import { canEditPost } from "../lib/validate";
import PostEditor from "../components/PostEditor";
import type { PostRow } from "../actions";

export const metadata = { title: "Edit article" };
export const dynamic = "force-dynamic";

const ROW =
  "id, slug, title, excerpt, body_md, cover_image_url, tags, status, author_id, published_at, scheduled_at, created_at, updated_at";

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getPosterContext();
  if (!ctx) notFound();
  const { id } = await params;
  // posts_select_published lets ANY authenticated user read ANY published
  // row, so visibility alone doesn't prove editability — gate on canEditPost.
  const { data } = await ctx.supabase.from("posts").select(ROW).eq("id", id).maybeSingle();
  if (!data || !canEditPost({ userId: ctx.user.id, isSuperuser: ctx.isSuperuser }, data)) notFound();
  const { data: preview } = await ctx.supabase.from("post_preview_links").select("token").eq("post_id", id).maybeSingle();
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TopNav />
      <PostEditor initial={data as PostRow} previewToken={preview?.token ?? null} />
    </div>
  );
}
