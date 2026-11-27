"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Heart,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/status-badge";
import { PlatformIcon } from "@/components/platform-badge";
import { EmptyState } from "@/components/empty-state";
import { relativeTime, truncate } from "@/lib/format";
import { PLATFORM_LIST, canLikeComments, getPlatform, isPlatform } from "@/lib/platforms";
import {
  likeComment,
  markSpam,
  sendReply,
  suggestReply,
  syncComments,
} from "@/app/dashboard/actions/inbox";

export interface InboxReply {
  id: string;
  body: string;
  status: string;
  mode: string;
  error: string | null;
  createdAt: string;
}

export interface InboxComment {
  id: string;
  platform: string;
  authorName: string;
  authorHandle: string;
  body: string;
  sentiment: string;
  category: string;
  engine: string;
  confidence: number | null;
  likeStatus: string;
  replyStatus: string;
  aiSuggestion: string | null;
  receivedAt: string;
  postUrl: string | null;
  permalink: string | null;
  replies: InboxReply[];
}

const FILTERS = [
  { id: "all", label: "All" },
  { id: "unanswered", label: "Unanswered" },
  { id: "answered", label: "Answered" },
  { id: "question", label: "Questions" },
  { id: "positive", label: "Positive" },
  { id: "negative", label: "Negative" },
  { id: "spam", label: "Spam" },
] as const;

type Filter = (typeof FILTERS)[number]["id"];

export function InboxClient({
  comments,
  composioConfigured,
  aiConfigured,
}: {
  comments: InboxComment[];
  composioConfigured: boolean;
  aiConfigured: boolean;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [platform, setPlatform] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(comments[0]?.id ?? null);
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncNotes, setSyncNotes] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return comments.filter((comment) => {
      if (platform !== "all" && comment.platform !== platform) return false;
      if (filter === "unanswered" && comment.replyStatus !== "none" && comment.replyStatus !== "suggested") return false;
      if (filter === "answered" && comment.replyStatus !== "replied") return false;
      if (["question", "positive", "negative", "spam"].includes(filter) && comment.sentiment !== filter) return false;
      if (needle) {
        const haystack = `${comment.authorName} ${comment.authorHandle} ${comment.body}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [comments, filter, platform, query]);

  const stats = useMemo(() => {
    const byPlatform = new Map<string, number>();
    let unanswered = 0;
    let replied = 0;
    let positive = 0;
    for (const comment of comments) {
      byPlatform.set(comment.platform, (byPlatform.get(comment.platform) ?? 0) + 1);
      if (comment.replyStatus === "none" || comment.replyStatus === "suggested") unanswered += 1;
      if (comment.replyStatus === "replied") replied += 1;
      if (comment.sentiment === "positive") positive += 1;
    }
    return { total: comments.length, unanswered, replied, positive, byPlatform };
  }, [comments]);

  const selected = comments.find((comment) => comment.id === selectedId) ?? null;
  const spec = selected ? getPlatform(selected.platform) : null;
  const likeSupported = selected && isPlatform(selected.platform) ? canLikeComments(selected.platform) : false;

  const run = async (key: string, task: () => Promise<{ ok: boolean; message: string; details?: string[] }>) => {
    setBusy(key);
    try {
      const result = await task();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      if (result.details?.length) setSyncNotes(result.details);
      router.refresh();
    } finally {
      setBusy(null);
    }
  };

  const sync = async () => {
    setSyncing(true);
    setSyncNotes([]);
    try {
      const result = await syncComments();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      setSyncNotes(result.details);
      router.refresh();
    } finally {
      setSyncing(false);
    }
  };

  const suggest = async () => {
    if (!selected) return;
    setBusy("suggest");
    try {
      const result = await suggestReply(selected.id);
      if (result.ok && result.text) {
        setReplyText(result.text);
        toast.success(result.message);
        router.refresh();
      } else {
        toast.error(result.message);
      }
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    if (!selected) return;
    setBusy("send");
    try {
      const result = await sendReply({ commentId: selected.id, body: replyText });
      if (result.ok) {
        toast.success(result.message);
        setReplyText("");
        router.refresh();
      } else {
        toast.error(result.message);
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Conversations", value: stats.total, hint: "Synced from connected accounts" },
          { label: "Needs a reply", value: stats.unanswered, hint: "Unanswered or waiting on approval" },
          { label: "Replied", value: stats.replied, hint: "Provider-confirmed replies" },
          {
            label: "Positive share",
            value: stats.total > 0 ? `${Math.round((stats.positive / stats.total) * 100)}%` : "—",
            hint: `${stats.positive} classified positive`,
          },
        ].map((card) => (
          <div key={card.label} className="surface p-3">
            <p className="label-caps">{card.label}</p>
            <p className="numeral mt-1 text-[22px] leading-none">{card.value}</p>
            <p className="mt-1 truncate text-[10.5px] text-muted-foreground">{card.hint}</p>
          </div>
        ))}
      </div>

      {stats.total > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-card px-3 py-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            By network
          </span>
          <div className="flex h-1.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-muted">
            {[...stats.byPlatform.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([key, value], index) => (
                <span
                  key={key}
                  style={{
                    width: `${(value / stats.total) * 100}%`,
                    background: `var(--chart-${(index % 5) + 1})`,
                  }}
                  title={`${getPlatform(key)?.label ?? key}: ${value}`}
                />
              ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {[...stats.byPlatform.entries()]
              .sort((a, b) => b[1] - a[1])
              .slice(0, 4)
              .map(([key, value], index) => (
                <span key={key} className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                  <span
                    className="size-1.5 rounded-full"
                    style={{ background: `var(--chart-${(index % 5) + 1})` }}
                    aria-hidden
                  />
                  <PlatformIcon platform={key} size={12} />
                  {value}
                </span>
              ))}
          </div>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setFilter(entry.id)}
              aria-pressed={filter === entry.id}
              className={cn(
                "rounded-md px-2 py-1 text-[11.5px] transition-colors",
                filter === entry.id
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <select
            value={platform}
            onChange={(event) => setPlatform(event.target.value)}
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-[11.5px]"
            aria-label="Filter by platform"
          >
            <option value="all">All platforms</option>
            {PLATFORM_LIST.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.label}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search comments"
              className="h-8 w-44 pl-8 text-[12px]"
              aria-label="Search comments"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={sync}
            disabled={syncing || !composioConfigured}
          >
            {syncing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}
            Sync comments
          </Button>
        </div>
      </div>

      {syncNotes.length > 0 && (
        <ul className="mb-3 space-y-1 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
          {syncNotes.map((note) => (
            <li key={note}>· {note}</li>
          ))}
        </ul>
      )}

      {!composioConfigured && (
        <p className="mb-3 rounded-lg border border-[var(--warn-ink)]/25 bg-[var(--warn-soft)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--warn-ink)]">
          Composio is not configured. You can browse comments already stored, but syncing, replying
          and liking require a real provider connection.
        </p>
      )}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="surface overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={MessageSquare}
                title={comments.length === 0 ? "No comments yet" : "No comments match these filters"}
                description={
                  comments.length === 0
                    ? "Once a post is published through a connected account, syncing pulls its comments here for classification and reply."
                    : "Clear the search or change the filter to see more."
                }
                compact
              />
            </div>
          ) : (
            <ul className="max-h-[calc(100svh-16rem)] divide-y divide-border overflow-y-auto scroll-thin">
              {filtered.map((comment) => {
                const active = comment.id === selectedId;
                const author = comment.authorName || comment.authorHandle || "Unknown";
                return (
                  <li key={comment.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(comment.id);
                        setReplyText(comment.aiSuggestion ?? "");
                      }}
                      className={cn(
                        "w-full px-3 py-2.5 text-left transition-colors",
                        active ? "bg-[var(--accent-soft)]/50" : "hover:bg-muted/50",
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <PlatformIcon platform={comment.platform} size={18} />
                        <span className="truncate text-[12px] font-medium">{author}</span>
                        <span className="text-[10.5px] text-muted-foreground">{relativeTime(comment.receivedAt)}</span>
                        <span className="ml-auto flex items-center gap-1">
                          <StatusBadge status={comment.sentiment} />
                          {comment.replyStatus === "replied" && (
                            <Check className="size-3 text-[var(--success-ink)]" aria-label="Replied" />
                          )}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-muted-foreground">
                        {comment.body}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="border-t border-border bg-muted/30 px-3 py-1.5 text-[10.5px] text-muted-foreground">
            {filtered.length} of {comments.length} comments · sentiment engine:{" "}
            {comments.some((comment) => comment.engine === "ai") ? "AI + heuristic" : "heuristic"}
          </div>
        </div>

        <div className={cn("surface p-4", !selected && "hidden lg:block")}>
          {!selected ? (
            <EmptyState
              icon={MessageSquare}
              title="Select a comment"
              description="Open a comment to see its classification, the original post, and reply with judgement."
              compact
            />
          ) : (
            <div>
              <div className="flex items-start gap-2.5">
                <PlatformIcon platform={selected.platform} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">
                    {selected.authorName || "Unknown author"}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {selected.authorHandle ? `@${selected.authorHandle.replace(/^@/, "")}` : spec?.label} ·{" "}
                    {relativeTime(selected.receivedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded p-1 text-muted-foreground hover:bg-muted lg:hidden"
                  aria-label="Close detail"
                >
                  <X className="size-4" />
                </button>
              </div>

              <p className="mt-3 whitespace-pre-wrap rounded-lg bg-muted/50 p-3 text-[12.5px] leading-relaxed">
                {selected.body}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <StatusBadge status={selected.sentiment} />
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10.5px] capitalize text-muted-foreground">
                  {selected.category.replace(/_/g, " ")}
                </span>
                <span className="text-[10.5px] text-muted-foreground">
                  {selected.engine === "ai" ? "AI classified" : "Heuristic classified"}
                  {selected.confidence ? ` · ${selected.confidence}%` : ""}
                </span>
                {selected.postUrl && (
                  <a
                    href={selected.postUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto text-[10.5px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
                  >
                    View post
                  </a>
                )}
              </div>

              {selected.sentiment === "negative" && (
                <p className="mt-2.5 flex items-start gap-1.5 rounded-md bg-[var(--danger-soft)] px-2.5 py-2 text-[11px] leading-relaxed text-[var(--danger-ink)]">
                  <ShieldAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
                  Negative or sensitive comment. Automations never auto-reply here; a human reply is
                  required.
                </p>
              )}

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="label-caps">Reply</p>
                  <span className="text-[10px] text-muted-foreground">
                    {spec?.actions.reply ? "Reply API available" : "No reply API"}
                  </span>
                </div>
                <Textarea
                  value={replyText}
                  onChange={(event) => setReplyText(event.target.value)}
                  rows={4}
                  placeholder="Write a reply in the brand voice. It is sent only after you press Send."
                  className="resize-y text-[12.5px] leading-relaxed"
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={send}
                    disabled={busy !== null || !replyText.trim()}
                  >
                    {busy === "send" ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
                    Send reply
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={suggest}
                    disabled={busy !== null || !aiConfigured}
                    title={aiConfigured ? "Draft with AI" : "AI is not configured"}
                  >
                    {busy === "suggest" ? (
                      <Loader2 className="size-3 animate-spin" aria-hidden />
                    ) : (
                      <Sparkles className="size-3" aria-hidden />
                    )}
                    Suggest with AI
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => run("like", () => likeComment(selected.id))}
                    disabled={busy !== null || !likeSupported || selected.likeStatus === "liked"}
                    title={
                      likeSupported
                        ? "Like this comment"
                        : `${spec?.label ?? "This platform"} has no comment-like API`
                    }
                  >
                    {busy === "like" ? (
                      <Loader2 className="size-3 animate-spin" aria-hidden />
                    ) : (
                      <Heart className="size-3" aria-hidden />
                    )}
                    {selected.likeStatus === "liked" ? "Liked" : "Like"}
                  </Button>
                  <button
                    type="button"
                    onClick={() => run("spam", () => markSpam(selected.id))}
                    className="ml-auto text-[10.5px] text-muted-foreground hover:text-destructive"
                    disabled={busy !== null}
                  >
                    Mark spam
                  </button>
                </div>
                {!likeSupported && (
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
                    Liking is disabled because {spec?.label ?? "this platform"} does not expose a
                    comment-like endpoint.
                  </p>
                )}
              </div>

              {selected.replies.length > 0 && (
                <div className="mt-4 border-t border-border pt-3">
                  <p className="label-caps mb-2">Reply history</p>
                  <ul className="space-y-2">
                    {selected.replies.map((reply) => (
                      <li key={reply.id} className="rounded-md border border-border p-2">
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={reply.status} />
                          <span className="text-[10px] text-muted-foreground">
                            {reply.mode} · {relativeTime(reply.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11.5px] leading-relaxed">{truncate(reply.body, 240)}</p>
                        {reply.error && (
                          <p className="mt-1 text-[10.5px] text-[var(--danger-ink)]">{reply.error}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
