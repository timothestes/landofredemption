"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import ToastNotification from "@/components/ui/toast-notification";
import ArticleBody from "@/app/articles/components/ArticleBody";
import { EMPTY_REFS, type ArticleRefs } from "@/app/articles/lib/refTypes";
import { excerptFromMarkdown, opensCardPicker, slugify } from "@/app/articles/lib/markdown";
import {
  createDraftAction,
  updatePostAction,
  publishPostAction,
  unpublishPostAction,
  schedulePostAction,
  cancelScheduleAction,
  deletePostAction,
  createPreviewLinkAction,
  deletePreviewLinkAction,
  listTagsAction,
  resolveArticleRefsAction,
  searchCardsAction,
  type PostRow,
} from "../actions";
import { ACCEPT, altFromFileName, validateMediaFile, type UploadKind } from "../lib/media";
import { uploadPostMedia } from "../lib/uploadMedia";
import { toDatetimeLocalValue, fromDatetimeLocalValue, isFutureIso, formatScheduled } from "../lib/schedule";
import { clearDraftStash, peekDraftStash, putDraftStash } from "../lib/draftStash";
import {
  continueList,
  insertBlock,
  minimalEdit,
  normalizeHref,
  prefixLines,
  replaceOnce,
  toggleReveal,
  wrapSelection,
  type EditResult,
} from "../lib/textarea";
import { MAX_EXCERPT, MAX_TITLE } from "../lib/validate";
import { wordStats } from "../lib/wordStats";
import MarkdownToolbar, { type ToolbarAction } from "./MarkdownToolbar";
import TagInput from "./TagInput";
import CardPicker from "@/components/ui/CardPicker";
import DeckPicker from "./DeckPicker";
import InsertLinkDialog from "./InsertLinkDialog";
import CoverCropDialog from "./CoverCropDialog";
import LocalDateTime from "./LocalDateTime";

type Toast = { message: string; type: "success" | "error" } | null;
type Busy = null | "save" | "publish" | "schedule" | "unpublish" | "delete" | "preview";

const LABEL = "block text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground";

// Saves are serialized module-wide, not per instance: the draft-creation
// remount (lib/draftStash.ts) swaps instances while an autosave can still be
// in flight, and the next instance's first save must land after it.
let saveChain: Promise<boolean> = Promise.resolve(true);
// Uploads started by an instance that has since remounted. The next instance
// re-attaches on mount so the result still lands in its state; keyed by the
// body placeholder, plus one slot for the cover.
const pendingBodyUploads = new Map<string, Promise<string>>();
let pendingCoverUpload: Promise<string | null> | null = null;

// One editor for /admin/articles/new (initial = null) and /admin/articles/[id].
// The draft row is created lazily by ensureId() on the first save or upload;
// the URL is then rewritten in place with history.replaceState so the
// component keeps its state (a router.replace would remount it).
export default function PostEditor({
  initial,
  previewToken: initialPreviewToken = null,
}: {
  initial: PostRow | null;
  previewToken?: string | null;
}) {
  const router = useRouter();
  // State parked by the instance this one replaces (lib/draftStash.ts); it
  // beats `initial`, which the server read before that instance's last save.
  const [stash] = useState(() => (initial && typeof window !== "undefined" ? peekDraftStash(initial.id) : null));
  const [id, setId] = useState<string | null>(initial?.id ?? null);
  const [status, setStatus] = useState<"draft" | "published">(stash?.status ?? initial?.status ?? "draft");
  const [title, setTitle] = useState(stash?.title ?? initial?.title ?? "");
  const [slug, setSlug] = useState(stash?.slug ?? initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(stash?.slugTouched ?? initial !== null);
  const [tags, setTags] = useState<string[]>(stash?.tags ?? initial?.tags ?? []);
  const [excerpt, setExcerpt] = useState(stash?.excerpt ?? initial?.excerpt ?? "");
  const [cover, setCover] = useState<string | null>(stash ? stash.cover : (initial?.cover_image_url ?? null));
  const [body, setBody] = useState(stash?.body ?? initial?.body_md ?? "");
  // datetime-local string for the "Publish date" field. Pre-fills from a
  // pending schedule first (so reopening a scheduled draft shows the target
  // time), else the actual published_at.
  const [publishAt, setPublishAt] = useState(
    stash?.publishAt ?? toDatetimeLocalValue(initial?.scheduled_at ?? initial?.published_at ?? null),
  );
  // The server-persisted schedule, separate from `publishAt`: it only
  // changes via an explicit Schedule/Cancel action, never by editing the
  // field or by autosave, so a half-typed future date can't silently
  // schedule a post out from under the poster.
  const [scheduledAt, setScheduledAt] = useState<string | null>(stash ? stash.scheduledAt : (initial?.scheduled_at ?? null));
  // Secret proofreading link for a draft (/articles/preview/<token>).
  const [previewToken, setPreviewToken] = useState<string | null>(stash ? stash.previewToken : initialPreviewToken);
  // Filled after mount: the server render has no window to read it from.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const [dirty, setDirty] = useState(stash?.dirty ?? false);
  const [busy, setBusy] = useState<Busy>(null);
  // Drafts autosave silently (no busy, so the toolbar stays enabled); this is
  // the side channel the status text reads. Published posts never autosave:
  // updatePostAction revalidates the public page, so they keep explicit Update.
  const [autosave, setAutosave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [confirmLeave, setConfirmLeave] = useState(false);
  // Target of a leave-confirmation triggered by the generic nav-intercept
  // below (any internal link, not just "← Articles"); defaults to the articles
  // list since that's what the dialog always navigated to before.
  const pendingHrefRef = useRef("/admin/articles");
  // Set before every navigation this editor starts itself, so the unmount it
  // causes does not park state for a remount that is not coming.
  const leavingRef = useRef(false);
  // In-flight uploads. A counter, not a boolean: paste/drop bypass the locked
  // toolbar, so two uploads can overlap and must not clear each other's flag.
  const [uploadCount, setUploadCount] = useState(0);
  const uploading = uploadCount > 0;
  const [toast, setToast] = useState<Toast>(null);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  // Card picker: opened by the toolbar (the selection becomes the query) or
  // by typing "[[" (the two brackets are the range the pick replaces).
  const [cardPicker, setCardPicker] = useState<{ open: boolean; query: string; from: number; to: number }>({
    open: false,
    query: "",
    from: 0,
    to: 0,
  });
  const [deckPickerOpen, setDeckPickerOpen] = useState(false);
  // Link / YouTube dialog. The selection is captured on open: the textarea
  // loses it once the dialog takes focus (why cardPicker stores from/to too).
  const [linkDialog, setLinkDialog] = useState<{ open: boolean; mode: "link" | "youtube"; from: number; to: number }>({
    open: false,
    mode: "link",
    from: 0,
    to: 0,
  });
  // Cover crop dialog: an object URL of a just-picked file, or (file null)
  // the existing cover's URL for a re-crop.
  const [coverCrop, setCoverCrop] = useState<{ src: string; file: File | null } | null>(null);
  // Resolved card mentions and deck embeds for the preview — the same
  // resolution the public page runs (app/articles/lib/refs.ts).
  const [refs, setRefs] = useState<ArticleRefs>(EMPTY_REFS);
  const refsSeq = useRef(0);

  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const spoilerInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const coverZone = useRef<HTMLDivElement>(null);
  const idRef = useRef<string | null>(id);
  // Coalesces concurrent ensureId() callers (e.g. picking an image and
  // clicking Save before the first createDraftAction round trip lands) onto
  // a single in-flight draft-creation promise so we never insert two rows.
  const creatingRef = useRef<Promise<{ id: string; slug: string } | null> | null>(null);
  // Bumped by every field change. save() snapshots it before the request and
  // only echoes the server's tags/slug back if nothing changed in flight.
  const editVersion = useRef(0);
  // ensureId() resolves asynchronously and is memoized, so it must read the
  // CURRENT slug state rather than whatever was captured when it was built.
  const slugRef = useRef(slug);
  const slugTouchedRef = useRef(slugTouched);
  slugRef.current = slug;
  slugTouchedRef.current = slugTouched;
  // The slug createDraftAction actually assigned, which may be suffixed
  // ("hello-2") when the derived one was already taken. onTitle clears it
  // whenever it re-derives the slug locally so it can never go stale.
  const serverSlugRef = useRef<string | null>(null);
  const savingRef = useRef(false);
  // Queues save() calls so their requests reach the server in the same order
  // they were made. Without this, a manual Save/Leave/Publish click while a
  // silent autosave is still in flight (the toolbar stays enabled during
  // autosave — see `uploading`/`locked` below) fires a second updatePostAction
  // concurrently; if that earlier autosave's request happens to reach
  // Postgres AFTER the later one (slow function instance, cold start), it
  // overwrites newer content/an uploaded image with what it captured a moment
  // earlier. Chaining onto the prior save's promise guarantees each call only
  // starts once the previous one's write has already landed. The chain is
  // the module-level `saveChain`, so it survives a remount.
  // The editVersion a failed save was built from. Autosave doesn't retry
  // until an edit moves past it, so a persistent error can't loop every 1.5s.
  const failedVersion = useRef<number | null>(null);
  // Numbers upload placeholders so two concurrent replaceOnce calls can't cross-resolve.
  const uploadSeq = useRef(0);
  // Render-assigned snapshot for the flush-on-unmount effect below save().
  const patch = {
    title,
    slug,
    excerpt: excerpt || null,
    body_md: body,
    cover_image_url: cover,
    tags,
    published_at: fromDatetimeLocalValue(publishAt),
  };
  const latest = useRef({ dirty, status, patch, slugTouched, publishAt, scheduledAt });
  latest.current = { dirty, status, patch, slugTouched, publishAt, scheduledAt };

  useEffect(() => {
    listTagsAction()
      .then((r) => {
        if (r.success !== false) setSuggestions(r.tags);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  useEffect(() => {
    if (!body.includes("[[") && !body.includes("/decklist/")) {
      setRefs(EMPTY_REFS);
      return;
    }
    const id = ++refsSeq.current;
    const t = window.setTimeout(async () => {
      try {
        const r = await resolveArticleRefsAction(body);
        if (id === refsSeq.current && r.success !== false) setRefs(r.refs);
      } catch {
        // The preview keeps the last good refs; the next edit retries.
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [body]);

  const fail = (message: string) => setToast({ message, type: "error" });

  const onTitle = (v: string) => {
    setTitle(v);
    // Once published the slug field is disabled (slugTouched can never flip
    // true), so this must not re-derive after publish or it silently poisons
    // the locked slug on the next save.
    if (status === "draft" && !slugTouched) {
      setSlug(slugify(v));
      serverSlugRef.current = null;
    }
    editVersion.current += 1;
    setDirty(true);
  };

  // Resolves the draft's id and its SERVER slug. createDraftAction may
  // suffix the slug on collision (e.g. "hello-2"), or fill in a derived slug
  // that came out empty (a CJK/emoji-only title), so the row's slug can
  // differ from the client-derived one still sitting in state. Reconciling
  // here rather than in save() means EVERY entry point gets it — the media
  // and cover pickers create the draft too, and a picker-created draft whose
  // slug was never reconciled made the next save fail with "That slug is
  // already taken" (or the slug regex, for the empty case).
  // The picker takes names, not an ActionResult; a failure keeps the list showing.
  const searchCards = useCallback(async (q: string) => {
    const r = await searchCardsAction(q);
    return r.success === false ? [] : r.cards;
  }, []);

  const ensureId = useCallback((): Promise<{ id: string; slug: string } | null> => {
    if (idRef.current) return Promise.resolve({ id: idRef.current, slug: serverSlugRef.current ?? slugRef.current });
    if (creatingRef.current) return creatingRef.current;
    const promise = (async (): Promise<{ id: string; slug: string } | null> => {
      try {
        const r = await createDraftAction({ title });
        if (r.success === false) {
          fail(r.error);
          return null;
        }
        idRef.current = r.post.id;
        setId(r.post.id);
        serverSlugRef.current = r.post.slug;
        // Lock the server's slug in when it differs, so a later title edit
        // doesn't re-derive the one that just collided.
        if (!slugTouchedRef.current) {
          setSlug(r.post.slug);
          if (r.post.slug !== slugRef.current) setSlugTouched(true);
        }
        window.history.replaceState(null, "", `/admin/articles/${r.post.id}`);
        router.refresh();
        return { id: r.post.id, slug: r.post.slug };
      } finally {
        creatingRef.current = null;
      }
    })();
    creatingRef.current = promise;
    return promise;
  }, [title]);

  const selection = () => {
    const el = bodyRef.current;
    return { start: el?.selectionStart ?? body.length, end: el?.selectionEnd ?? body.length };
  };

  const applyEdit = (res: EditResult) => {
    const el = bodyRef.current;
    const d = minimalEdit(body, res.value);
    if (!d) return; // e.g. prefixLines on an already-prefixed line
    // insertText/delete over just the changed range keeps the browser's undo
    // stack; the textarea's onChange fires synchronously inside the command
    // and updates body/editVersion/dirty exactly as if the text had been
    // typed. Fall back to replacing the controlled value when it is unavailable.
    if (el) {
      el.focus();
      el.setSelectionRange(d.start, d.end);
      // Firefox treats an empty insertText as a no-op, so deletions use "delete".
      const done = d.text === "" ? document.execCommand("delete") : document.execCommand("insertText", false, d.text);
      if (done && el.value === res.value) {
        // Set the selection now, not in a rAF: DOM and state already agree so
        // React leaves the value alone, and a deferred move would yank the
        // caret back from under a fast typist's next keystroke.
        el.setSelectionRange(res.selectionStart, res.selectionEnd);
        return;
      }
    }
    setBody(res.value);
    editVersion.current += 1;
    setDirty(true);
    requestAnimationFrame(() => {
      const el = bodyRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(res.selectionStart, res.selectionEnd);
    });
  };

  const onToolbar = (action: ToolbarAction) => {
    const sel = selection();
    switch (action) {
      case "bold":
        return applyEdit(wrapSelection(body, sel, "**"));
      case "italic":
        return applyEdit(wrapSelection(body, sel, "_"));
      case "heading":
        return applyEdit(prefixLines(body, sel, "## "));
      case "quote":
        return applyEdit(prefixLines(body, sel, "> "));
      case "list":
        return applyEdit(prefixLines(body, sel, "- "));
      case "link":
        return setLinkDialog({ open: true, mode: "link", from: sel.start, to: sel.end });
      case "youtube":
        return setLinkDialog({ open: true, mode: "youtube", from: sel.start, to: sel.end });
      case "card":
        return setCardPicker({ open: true, query: body.slice(sel.start, sel.end).trim(), from: sel.start, to: sel.end });
      case "deck":
        return setDeckPickerOpen(true);
      case "image":
        return imageInput.current?.click();
      case "spoiler": {
        // On an image's line: hide or show that image. Anywhere else: upload one hidden.
        const r = toggleReveal(body, sel);
        return r ? applyEdit(r) : spoilerInput.current?.click();
      }
      case "audio":
        return audioInput.current?.click();
    }
  };

  const refocusBody = () => {
    requestAnimationFrame(() => bodyRef.current?.focus());
  };

  const onPickCard = (name: string) => {
    const { from, to } = cardPicker;
    const text = `[[${name}]]`;
    const caret = from + text.length;
    setCardPicker((p) => ({ ...p, open: false }));
    applyEdit({ value: body.slice(0, from) + text + body.slice(to), selectionStart: caret, selectionEnd: caret });
  };

  const onPickDeck = (url: string) => {
    setDeckPickerOpen(false);
    applyEdit(insertBlock(body, selection(), url));
  };

  const onInsertLink = ({ href, text }: { href: string; text: string }) => {
    const { mode, from, to } = linkDialog;
    setLinkDialog((p) => ({ ...p, open: false }));
    if (mode === "youtube") return applyEdit(insertBlock(body, { start: from, end: to }, href));
    const md = `[${text.trim() || "link text"}](${normalizeHref(href)})`;
    const caret = from + md.length;
    applyEdit({ value: body.slice(0, from) + md + body.slice(to), selectionStart: caret, selectionEnd: caret });
  };

  // Both attach an instance to an upload promise: this one on start, and the
  // next one on mount when a remount cut this one off mid-upload.
  const attachBodyUpload = (placeholder: string, done: Promise<string>) => {
    setUploadCount((n) => n + 1);
    void done
      .then((md) => {
        setBody((b) => replaceOnce(b, placeholder, md));
        editVersion.current += 1;
      })
      .finally(() => setUploadCount((n) => n - 1));
  };
  const attachCoverUpload = (done: Promise<string | null>) => {
    setUploadCount((n) => n + 1);
    void done
      .then((url) => {
        if (url === null) return;
        setCover(url);
        editVersion.current += 1;
        setDirty(true);
      })
      .finally(() => setUploadCount((n) => n - 1));
  };

  const onPickMedia = async (kind: UploadKind, files: FileList | null, reveal = false) => {
    const file = files?.[0];
    if (!file) return;
    // Before ensureId(): a bad file on a new post must not create a draft row.
    const problem = validateMediaFile(file, kind);
    if (problem) return fail(problem);
    let postId: string;
    try {
      const draft = await ensureId();
      if (!draft) return;
      postId = draft.id;
    } catch {
      fail("Something went wrong. Check your connection and try again.");
      return;
    }
    const seq = ++uploadSeq.current;
    const placeholder = kind === "image" ? `![Uploading ${file.name} ${seq}…]()` : `[Uploading ${file.name} ${seq}…]()`;
    setBody((b) => insertBlock(b, selection(), placeholder).value);
    editVersion.current += 1;
    setDirty(true);
    // Resolves to the markdown that replaces the placeholder ("" on failure).
    const done = uploadPostMedia(postId, file, kind).then(
      ({ url }) => {
        // A camera name ("IMG_4821") would ship as the published alt text.
        const label = kind === "image" ? altFromFileName(file.name) : file.name.replace(/\.[^.]+$/, "");
        return kind === "image" ? `![${label}](${url}${reveal ? ' "reveal"' : ""})` : `[${label}](${url})`;
      },
      (e: unknown) => {
        fail(e instanceof Error ? e.message : "Upload failed");
        return "";
      },
    );
    pendingBodyUploads.set(placeholder, done);
    void done.finally(() => pendingBodyUploads.delete(placeholder));
    attachBodyUpload(placeholder, done);
  };

  const uploadCover = async (file: File) => {
    let postId: string;
    try {
      const draft = await ensureId();
      if (!draft) return;
      postId = draft.id;
    } catch {
      fail("Something went wrong. Check your connection and try again.");
      return;
    }
    const done = uploadPostMedia(postId, file, "image").then(
      ({ url }) => url,
      (e: unknown) => {
        fail(e instanceof Error ? e.message : "Upload failed");
        return null;
      },
    );
    pendingCoverUpload = done;
    void done.finally(() => {
      if (pendingCoverUpload === done) pendingCoverUpload = null;
    });
    attachCoverUpload(done);
  };

  // The crop dialog runs BEFORE uploadCover (and so before ensureId), so
  // cancelling on a new post leaves no draft row behind. GIFs skip it: a
  // canvas would freeze the animation.
  const onPickCover = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const problem = validateMediaFile(file, "image");
    if (problem) return fail(problem);
    if (file.type === "image/gif") return void uploadCover(file);
    setCoverCrop({ src: URL.createObjectURL(file), file });
  };

  const closeCoverCrop = () => {
    if (coverCrop?.file) URL.revokeObjectURL(coverCrop.src);
    setCoverCrop(null);
  };

  // `silent` is the autosave path: it reports through `autosave` instead of
  // busy/toast, so the toolbar never locks and errors don't spam toasts.
  const save = (opts: { silent?: boolean } = {}): Promise<boolean> => {
    const run = saveChain.then(() => runSave(opts));
    saveChain = run;
    return run;
  };

  const runSave = async (opts: { silent?: boolean } = {}): Promise<boolean> => {
    savingRef.current = true;
    if (opts.silent) setAutosave("saving");
    else setBusy("save");
    const v = editVersion.current;
    try {
      const draft = await ensureId();
      if (!draft) {
        if (opts.silent) setAutosave("error");
        failedVersion.current = v;
        return false;
      }
      // On the very first save, ensureId() may have just created the draft
      // with a server-suffixed slug (title collision) that differs from the
      // client-derived one still in state — send the server's slug instead,
      // and lock it in so a later title edit doesn't re-derive the collision.
      let patchSlug = slug;
      if (!slugTouched) {
        patchSlug = draft.slug;
        setSlug(draft.slug);
        if (draft.slug !== slug) setSlugTouched(true);
      }
      const r = await updatePostAction(draft.id, {
        title,
        slug: patchSlug,
        excerpt: excerpt || null,
        body_md: body,
        cover_image_url: cover,
        tags,
        published_at: fromDatetimeLocalValue(publishAt),
      });
      if (r.success === false) {
        if (opts.silent) setAutosave("error");
        else fail(r.error);
        failedVersion.current = v;
        return false;
      }
      // Only echo the server's tags/slug and clear dirty if nothing changed
      // while the request was in flight — otherwise we'd stomp a newer edit
      // and falsely tell the poster there's nothing left to save.
      if (editVersion.current === v) {
        setTags(r.post.tags);
        setSlug(r.post.slug);
        setDirty(false);
        setAutosave("saved");
      } else {
        setAutosave("idle");
      }
      return true;
    } catch {
      if (opts.silent) setAutosave("error");
      else fail("Something went wrong. Check your connection and try again.");
      failedVersion.current = v;
      return false;
    } finally {
      savingRef.current = false;
      if (!opts.silent) setBusy(null);
    }
  };

  // Autosave (drafts only). Every field is a dep so the fired closure is the
  // latest; `autosave` is a dep so a save that finished while the writer kept
  // typing re-arms. The title gate keeps ensureId() from creating "Untitled"
  // rows on the first keystrokes of a new post, and `!uploading` keeps an
  // "Uploading…" placeholder out of the saved body.
  useEffect(() => {
    if (status !== "draft" || !dirty || busy !== null || uploading || !title.trim()) return;
    if (failedVersion.current === editVersion.current) return;
    const t = window.setTimeout(() => {
      if (!savingRef.current) void save({ silent: true });
    }, 1500);
    return () => window.clearTimeout(t);
    // `save` is intentionally omitted: it is recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, title, slug, excerpt, tags, cover, publishAt, dirty, status, busy, uploading, autosave]);

  // Last-resort fallback for unmounts this component never sees a click for
  // (e.g. browser back/forward). Not relied on for the common case below: a
  // fetch kicked off from an unmount cleanup routinely loses the race against
  // the navigation that triggered it and comes back net::ERR_ABORTED, so this
  // alone silently drops the edit far more often than it saves it.
  useEffect(
    () => () => {
      const l = latest.current;
      const id = idRef.current;
      if (id && l.dirty && l.status === "draft") {
        saveChain = saveChain.then(() =>
          updatePostAction(id, l.patch).then(
            (r) => r.success !== false,
            () => false,
          ),
        );
      }
    },
    [],
  );

  // The draft-creation remount (lib/draftStash.ts). Parked after EVERY
  // commit, not at unmount: React renders the replacement instance before it
  // cleans this one up, so an unmount-time write comes too late to seed the
  // replacement's state, while the last commit's write is exactly what its
  // initializers find. Cheap: one small object per render.
  useEffect(() => {
    const id = idRef.current;
    if (!id) return;
    const el = bodyRef.current;
    const focused = el !== null && document.activeElement === el;
    putDraftStash({
      id,
      title,
      slug,
      slugTouched,
      tags,
      excerpt,
      cover,
      body,
      publishAt,
      scheduledAt,
      status,
      previewToken,
      dirty,
      selection: focused ? { start: el.selectionStart, end: el.selectionEnd } : null,
    });
  });
  useEffect(() => {
    // Uploads the previous instance started finish in this one.
    if (stash) {
      for (const [placeholder, done] of pendingBodyUploads) {
        if (stash.body.includes(placeholder)) attachBodyUpload(placeholder, done);
      }
      if (pendingCoverUpload) attachCoverUpload(pendingCoverUpload);
    }
    // A navigation this editor chose must not park state for a remount that
    // is not coming (the TTL covers unmounts it did not choose).
    return () => {
      if (leavingRef.current) clearDraftStash();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Focus and caret back where they were, before paint, so a keystroke
  // mid-remount still lands in the body. Once only: dev StrictMode re-runs
  // mount effects after a keystroke may already have moved the caret on.
  const caretRestored = useRef(false);
  useLayoutEffect(() => {
    const sel = stash?.selection;
    const el = bodyRef.current;
    if (caretRestored.current || !sel || !el) return;
    caretRestored.current = true;
    el.focus();
    el.setSelectionRange(sel.start, sel.end);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The real fix for "a nav-bar link unmounts the editor mid-debounce and the
  // edit vanishes": save BEFORE the navigation happens, not after, the same
  // way onLeave already does for "← Articles" (skipped here via
  // data-post-editor-back). Published posts keep the explicit-Update model —
  // leaving one with unsaved edits always asks instead of silently saving.
  //
  // Reads latest.current rather than calling save() directly: save() is
  // recreated every render and closes over that render's title/body/tags,
  // but this effect's own closure is fixed at mount (deps: [router]) —
  // calling the mount-time save() would ship a stale patch. It also waits
  // out any autosave already in flight (savingRef) before sending its own
  // update, so a slow earlier request can't land after this one and stomp
  // the just-added tag back out with what it captured a moment earlier.
  useEffect(() => {
    const onClickCapture = (e: MouseEvent) => {
      if (!latest.current.dirty) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement).closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.dataset.postEditorBack !== undefined) return;
      if (anchor.target === "_blank" || anchor.origin !== window.location.origin) return;
      e.preventDefault();
      const href = anchor.getAttribute("href")!;
      pendingHrefRef.current = href;
      if (latest.current.status === "draft" && idRef.current) {
        void (async () => {
          while (savingRef.current) await new Promise((res) => setTimeout(res, 50));
          const id = idRef.current;
          if (!id) return setConfirmLeave(true);
          const r = await updatePostAction(id, latest.current.patch).catch(() => null);
          if (r && r.success !== false) {
            leavingRef.current = true;
            router.push(href);
          }
          else setConfirmLeave(true);
        })();
      } else {
        setConfirmLeave(true);
      }
    };
    document.addEventListener("click", onClickCapture, true);
    return () => document.removeEventListener("click", onClickCapture, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const onSave = async () => {
    if (await save()) setToast({ message: status === "published" ? "Updated" : "Draft saved", type: "success" });
  };

  const onPublish = async () => {
    // save() first: it writes the field's published_at (if the poster
    // backdated it) before publishPostAction reads `current.published_at`.
    if (!(await save())) return;
    setBusy("publish");
    try {
      const r = await publishPostAction(idRef.current!);
      if (r.success === false) return fail(r.error);
      setStatus("published");
      setScheduledAt(null);
      setToast({ message: "Published", type: "success" });
    } catch {
      fail("Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const onSchedule = async () => {
    const iso = fromDatetimeLocalValue(publishAt);
    if (!iso) return;
    if (!(await save())) return;
    setBusy("schedule");
    try {
      const r = await schedulePostAction(idRef.current!, iso);
      if (r.success === false) return fail(r.error);
      setScheduledAt(iso);
      setToast({ message: `Scheduled for ${formatScheduled(iso)}`, type: "success" });
    } catch {
      fail("Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const onCancelSchedule = async () => {
    setBusy("schedule");
    try {
      const r = await cancelScheduleAction(idRef.current!);
      if (r.success === false) return fail(r.error);
      setScheduledAt(null);
      setToast({ message: "Schedule canceled", type: "success" });
    } catch {
      fail("Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const onUnpublish = async () => {
    setBusy("unpublish");
    try {
      const r = await unpublishPostAction(idRef.current!);
      if (r.success === false) return fail(r.error);
      setStatus("draft");
      setToast({ message: "Unpublished", type: "success" });
    } catch {
      fail("Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const onDelete = async () => {
    setBusy("delete");
    try {
      const r = await deletePostAction(idRef.current!);
      if (r.success === false) return fail(r.error);
      setDirty(false);
      latest.current.dirty = false;
      leavingRef.current = true;
      router.push("/admin/articles");
    } catch {
      fail("Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  // The link always shows the last SAVED draft, so save first: what the
  // proofreader opens should match what the poster is looking at.
  const onCreatePreview = async () => {
    if (!(await save())) return;
    setBusy("preview");
    try {
      const r = await createPreviewLinkAction(idRef.current!);
      if (r.success === false) return fail(r.error);
      setPreviewToken(r.token);
    } catch {
      fail("Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const onDeletePreview = async () => {
    setBusy("preview");
    try {
      const r = await deletePreviewLinkAction(idRef.current!);
      if (r.success === false) return fail(r.error);
      setPreviewToken(null);
      setToast({ message: "Preview link turned off", type: "success" });
    } catch {
      fail("Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const previewUrl = previewToken ? `${origin}/articles/preview/${previewToken}` : null;
  const onCopyPreview = () => {
    if (!previewUrl) return;
    navigator.clipboard.writeText(previewUrl).then(
      () => setToast({ message: "Link copied", type: "success" }),
      () => fail("Could not copy; select the link and copy it by hand"),
    );
  };

  const locked = busy !== null || uploading;
  const stats = useMemo(() => wordStats(body), [body]);
  const publishIso = fromDatetimeLocalValue(publishAt);
  const willSchedule = status === "draft" && isFutureIso(publishIso);

  // "← Articles" is a client-side navigation, which beforeunload never sees.
  // Save a draft and go; anything else (published edits, a failed save) asks.
  const onLeave = async (e: React.MouseEvent) => {
    if (!dirty || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (status === "draft" && !locked && (await save())) {
      leavingRef.current = true;
      router.push("/admin/articles");
      return;
    }
    pendingHrefRef.current = "/admin/articles";
    setConfirmLeave(true);
  };

  const saveState = uploading
    ? "Uploading…"
    : busy === "save" || autosave === "saving"
      ? "Saving\u2026"
      : autosave === "error"
        ? "Save failed"
        : dirty
          ? "Unsaved"
          : autosave === "saved"
            ? "Saved"
            : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 xl:max-w-[1400px]">
      {/* Sticky under the z-50 h-16 TopNav so Save/Publish stay reachable while
          writing on a phone; dialogs (z-50, portaled) and the toast still win. */}
      <div className="sticky top-16 z-40 -mx-4 mb-4 flex items-center justify-between gap-2 bg-background/95 px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/articles"
            onClick={onLeave}
            data-post-editor-back
            className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
          >
            ← Articles
          </Link>
          <span
            className={`hidden rounded-full px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider sm:inline-flex ${
              status === "published"
                ? "bg-primary/15 text-primary"
                : scheduledAt
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            {status === "published" ? "published" : scheduledAt ? "scheduled" : "draft"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span aria-live="polite" className={`text-xs ${saveState === "Save failed" ? "text-destructive" : "text-muted-foreground"}`}>
            {saveState}
          </span>
          {status === "published" && (
            <Button asChild variant="outline" className="min-h-11 px-3 sm:px-4">
              <a href={`/articles/${slug}`} target="_blank" rel="noreferrer">
                View
              </a>
            </Button>
          )}
          <Button variant="outline" className="min-h-11 px-3 sm:px-4" onClick={onSave} disabled={locked}>
            {busy === "save" ? "Saving\u2026" : status === "published" ? "Update" : "Save draft"}
          </Button>
          {status === "draft" ? (
            <Button className="min-h-11 px-3 sm:px-4" onClick={willSchedule ? onSchedule : onPublish} disabled={locked}>
              {busy === "publish"
                ? "Publishing\u2026"
                : busy === "schedule"
                  ? "Scheduling\u2026"
                  : willSchedule
                    ? "Schedule"
                    : "Publish"}
            </Button>
          ) : (
            <Button variant="outline" className="min-h-11 px-3 sm:px-4" onClick={onUnpublish} disabled={locked}>
              {busy === "unpublish" ? "Unpublishing\u2026" : "Unpublish"}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <div>
            <Input
              value={title}
              onChange={(e) => onTitle(e.target.value)}
              placeholder="Title"
              maxLength={MAX_TITLE}
              aria-label="Title"
              className="h-12 text-lg font-semibold"
            />
            {title.length >= MAX_TITLE - 20 && (
              <span className="mt-1 block text-right text-xs text-muted-foreground">
                {title.length}/{MAX_TITLE}
              </span>
            )}
          </div>

          <div className="rounded-md bg-card">
            <div role="tablist" aria-label="Editor view" className="m-2 inline-flex rounded-md bg-muted/40 p-0.5 lg:hidden">
              {(["write", "preview"] as const).map((t) => (
                <button
                  key={t}
                  role="tab"
                  type="button"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`min-h-11 rounded px-4 text-sm capitalize ${
                    tab === t ? "bg-background font-semibold text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="grid lg:grid-cols-2">
              {/* min-w-0: the pane sizes to its grid track, never to its content's min width. */}
              <div className={`min-w-0 ${tab === "write" ? "" : "hidden lg:block"}`}>
                <MarkdownToolbar onAction={onToolbar} disabled={locked} />
                {/* Always in view on desktop so nobody has to find a tooltip; phones
                    get the same two moves from the placeholder and the preview tip. */}
                <p className="hidden bg-muted/40 px-3 py-1 text-xs text-muted-foreground lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-3">
                  <span>
                    Type <kbd className="rounded bg-background px-1 font-mono text-[11px] text-foreground">[[</kbd> to mention
                    a card {"\u00b7"} a deck link on its own line embeds it
                  </span>
                  <span className="ml-auto shrink-0 tabular-nums">
                    {stats.words} words {"\u00b7"} {stats.minutes} min read
                  </span>
                </p>
                <textarea
                  ref={bodyRef}
                  value={body}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBody(v);
                    editVersion.current += 1;
                    setDirty(true);
                    // Typing "[[" opens the card picker; the pick replaces the brackets.
                    const caret = e.target.selectionStart;
                    if (opensCardPicker(v, caret, (e.nativeEvent as InputEvent).inputType)) {
                      setCardPicker({ open: true, query: "", from: caret - 2, to: caret });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    const mod = e.metaKey || e.ctrlKey;
                    if (mod && !e.altKey && !e.shiftKey) {
                      const k = e.key.toLowerCase();
                      const action = k === "b" ? "bold" : k === "i" ? "italic" : k === "k" ? "link" : null;
                      if (action) {
                        e.preventDefault();
                        if (!locked) onToolbar(action);
                      } else if (k === "s") {
                        e.preventDefault();
                        if (!locked) void onSave();
                      }
                      return;
                    }
                    if (e.key === "Enter" && !e.shiftKey) {
                      const r = continueList(body, selection());
                      if (r) {
                        e.preventDefault();
                        applyEdit(r);
                      }
                    }
                  }}
                  // Files only; plain text paste/drop keeps the browser default.
                  onPaste={(e) => {
                    const f = e.clipboardData.files;
                    if (f.length) {
                      e.preventDefault();
                      void onPickMedia("image", f);
                    }
                  }}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes("Files")) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    const f = e.dataTransfer.files;
                    if (f.length) {
                      e.preventDefault();
                      void onPickMedia("image", f);
                    }
                  }}
                  placeholder="Write in markdown… Type [[ to mention a card. A deck link on its own line embeds the deck."
                  aria-label="Body"
                  spellCheck
                  className="min-h-[50vh] w-full resize-y bg-transparent p-3 font-mono text-base leading-relaxed outline-none lg:min-h-[70vh] lg:text-sm"
                />
              </div>
              <div className={`${tab === "preview" ? "" : "hidden lg:block"} rounded-b-md bg-muted/20 p-4 lg:rounded-r-md`}>
                {/* The tabs name the pane on phones, but nothing there says it can't be typed in. */}
                <div className="mb-2 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <span className="hidden text-[11px] font-medium uppercase tracking-[0.1em] lg:inline">Preview</span>
                  <span className="hidden lg:inline">{"·"}</span>
                  <span>
                    Read-only <span className="hidden lg:inline">{"— edit the markdown on the left"}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab("write")}
                    className="min-h-11 font-medium text-foreground underline underline-offset-2 lg:hidden"
                  >
                    Switch to Write
                  </button>
                </div>
                {body.trim() ? (
                  <ArticleBody markdown={body} refs={refs} draft />
                ) : (
                  <p className="flex min-h-[40vh] items-center justify-center px-6 text-center text-sm text-muted-foreground">
                    Nothing to preview yet. Card mentions show the card on hover; a deck link on its own line becomes the
                    deck.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* content-start: at xl the aside shares a grid row with the editor, whose
            preview can be thousands of px tall for a long article; without it the
            grid's default align-content:stretch spreads the five fields over that
            whole height. */}
        <aside className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <label className={LABEL}>
            Slug
            <Input
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase());
                editVersion.current += 1;
                setDirty(true);
              }}
              disabled={status === "published"}
              className="mt-1 h-12 font-mono text-sm normal-case tracking-normal"
            />
            {status === "published" && <span className="mt-1 block normal-case tracking-normal">Locked after publishing</span>}
          </label>

          <label className={LABEL}>
            Publish date
            <Input
              type="datetime-local"
              value={publishAt}
              onChange={(e) => {
                setPublishAt(e.target.value);
                editVersion.current += 1;
                setDirty(true);
              }}
              disabled={locked}
              className="mt-1 h-12 text-sm normal-case tracking-normal"
            />
            <span className="mt-1 block normal-case tracking-normal">
              {willSchedule ? (
                <>
                  Publishes automatically <LocalDateTime iso={publishIso!} />.
                </>
              ) : status === "published" ? (
                "Shown as this article's publish date."
              ) : (
                "Leave blank to use today. A past date backdates the article."
              )}
            </span>
            {scheduledAt && (
              <button
                type="button"
                onClick={onCancelSchedule}
                disabled={locked}
                className="mt-1 text-xs normal-case tracking-normal text-muted-foreground underline hover:text-foreground"
              >
                Cancel schedule
              </button>
            )}
          </label>

          {status === "draft" && id && (
            <div>
              <span className={LABEL}>Preview link</span>
              {previewUrl ? (
                <>
                  <div className="mt-1 flex gap-2">
                    <Input
                      readOnly
                      value={previewUrl}
                      aria-label="Preview link"
                      onFocus={(e) => e.target.select()}
                      className="h-11 min-w-0 font-mono text-xs"
                    />
                    <Button variant="outline" className="min-h-11 shrink-0" onClick={onCopyPreview}>
                      Copy
                    </Button>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Anyone with this link can read the last saved draft.{" "}
                    <button
                      type="button"
                      onClick={onCreatePreview}
                      disabled={locked}
                      className="underline hover:text-foreground"
                    >
                      New link
                    </button>
                    {" \u00b7 "}
                    <button
                      type="button"
                      onClick={onDeletePreview}
                      disabled={locked}
                      className="underline hover:text-foreground"
                    >
                      Turn off
                    </button>
                  </p>
                </>
              ) : (
                <>
                  <Button variant="outline" className="mt-1 min-h-11 w-full" onClick={onCreatePreview} disabled={locked}>
                    {busy === "preview" ? "Creating\u2026" : "Share preview"}
                  </Button>
                  <p className="mt-1 text-xs text-muted-foreground">
                    A secret link for proofreaders. No login needed; it stops working when you turn it off.
                  </p>
                </>
              )}
            </div>
          )}

          <div>
            <span className={LABEL}>Tags</span>
            <div className="mt-1">
              <TagInput
                value={tags}
                onChange={(t) => {
                  setTags(t);
                  editVersion.current += 1;
                  setDirty(true);
                }}
                suggestions={suggestions}
                disabled={locked}
              />
            </div>
          </div>

          <div>
            <span className={LABEL}>Cover image</span>
            {/* Focusable so a click-then-paste can replace or set the cover
                without opening the file picker; drop works the same as the
                body textarea's image drop. */}
            <div
              ref={coverZone}
              tabIndex={0}
              aria-label="Cover image drop zone. Click, then paste or drop an image."
              onPaste={(e) => {
                const f = e.clipboardData.files;
                if (f.length) {
                  e.preventDefault();
                  onPickCover(f);
                }
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) e.preventDefault();
              }}
              onDrop={(e) => {
                const f = e.dataTransfer.files;
                if (f.length) {
                  e.preventDefault();
                  onPickCover(f);
                }
              }}
              className="mt-1 rounded-md outline-none"
            >
              {cover ? (
                <div className="space-y-2">
                  <p className="normal-case tracking-normal text-[11px] text-muted-foreground">Article cards crop to this 16:9 frame</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={cover} alt="" className="w-full rounded-sm object-cover" style={{ aspectRatio: "16 / 9" }} />
                  <div className="flex flex-wrap gap-2">
                    {/* Not for a GIF: the canvas would freeze the animation. */}
                    {!/\.gif(\?|$)/i.test(cover) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11"
                        onClick={() => setCoverCrop({ src: cover, file: null })}
                        disabled={locked}
                      >
                        Adjust crop
                      </Button>
                    )}
                    {/* Through the file input, so the new file gets the crop dialog too. */}
                    <Button variant="outline" size="sm" className="min-h-11" onClick={() => coverInput.current?.click()} disabled={locked}>
                      Replace
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="min-h-11"
                      onClick={() => {
                        setCover(null);
                        editVersion.current += 1;
                        setDirty(true);
                      }}
                      disabled={locked}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="outline" className="min-h-11" onClick={() => coverInput.current?.click()} disabled={locked}>
                  Upload cover
                </Button>
              )}
              <p className="mt-1 normal-case tracking-normal text-[11px] text-muted-foreground">
                {cover ? "Paste or drop an image to replace it" : "Click here, then paste (⌘V) or drop an image"}
              </p>
            </div>
          </div>

          <label className={LABEL}>
            Excerpt ({excerpt.length}/{MAX_EXCERPT})
            <textarea
              value={excerpt}
              onChange={(e) => {
                setExcerpt(e.target.value);
                editVersion.current += 1;
                setDirty(true);
              }}
              maxLength={MAX_EXCERPT}
              rows={4}
              placeholder="Optional. Shown on article cards, in the feed and in link previews."
              className="mt-1 w-full rounded-md bg-muted/40 p-2 text-sm normal-case tracking-normal text-foreground outline-none"
            />
            {!excerpt.trim() && body.trim() !== "" && (
              <span className="mt-1 line-clamp-2 text-xs normal-case tracking-normal text-muted-foreground">
                Readers will see: {excerptFromMarkdown(body)}
              </span>
            )}
          </label>

          {id && (
            <Button
              variant="ghost"
              className="min-h-11 justify-self-start text-muted-foreground hover:text-destructive sm:col-span-2 xl:col-span-1"
              onClick={() => setConfirmDelete(true)}
              disabled={locked}
            >
              Delete
            </Button>
          )}
        </aside>
      </div>

      <input
        ref={imageInput}
        type="file"
        accept={ACCEPT.image}
        className="hidden"
        onChange={(e) => {
          void onPickMedia("image", e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={spoilerInput}
        type="file"
        accept={ACCEPT.image}
        className="hidden"
        onChange={(e) => {
          void onPickMedia("image", e.target.files, true);
          e.target.value = "";
        }}
      />
      <input
        ref={audioInput}
        type="file"
        accept={ACCEPT.audio}
        className="hidden"
        onChange={(e) => {
          void onPickMedia("audio", e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={coverInput}
        type="file"
        accept={ACCEPT.image}
        className="hidden"
        onChange={(e) => {
          onPickCover(e.target.files);
          e.target.value = "";
        }}
      />

      <CardPicker
        open={cardPicker.open}
        initialQuery={cardPicker.query}
        search={searchCards}
        onPick={onPickCard}
        onClose={() => {
          setCardPicker((p) => ({ ...p, open: false }));
          refocusBody();
        }}
      />
      <DeckPicker
        open={deckPickerOpen}
        onPick={onPickDeck}
        onClose={() => {
          setDeckPickerOpen(false);
          refocusBody();
        }}
      />
      <InsertLinkDialog
        open={linkDialog.open}
        mode={linkDialog.mode}
        initialText={body.slice(linkDialog.from, linkDialog.to)}
        onInsert={onInsertLink}
        onClose={() => {
          setLinkDialog((p) => ({ ...p, open: false }));
          refocusBody();
        }}
      />
      <CoverCropDialog
        open={coverCrop !== null}
        src={coverCrop?.src ?? null}
        file={coverCrop?.file ?? null}
        onConfirm={(f) => {
          closeCoverCrop();
          void uploadCover(f);
        }}
        onUseFull={() => {
          const f = coverCrop?.file;
          closeCoverCrop();
          if (f) void uploadCover(f);
        }}
        onCancel={() => {
          closeCoverCrop();
          // Back to the drop zone, not the body: that is where the poster was.
          requestAnimationFrame(() => coverZone.current?.focus());
        }}
      />
      <ConfirmationDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        onConfirm={onDelete}
        title="Delete this article?"
        description="This removes the article and its uploaded media. It cannot be undone."
        confirmLabel="Delete"
      />
      <ConfirmationDialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        variant="warning"
        title="Leave without saving?"
        description="Unsaved changes will be lost."
        confirmLabel="Leave"
        onConfirm={() => {
          setDirty(false);
          latest.current.dirty = false;
          leavingRef.current = true;
          router.push(pendingHrefRef.current);
        }}
      />
      <ToastNotification
        show={toast !== null}
        message={toast?.message ?? ""}
        type={toast?.type}
        onClose={() => setToast(null)}
      />
    </div>
  );
}
