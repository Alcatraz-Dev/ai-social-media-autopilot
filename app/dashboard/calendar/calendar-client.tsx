"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ExternalLink,
  GripVertical,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import { PlatformIcon } from "@/components/platform-badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmForm } from "@/components/confirm-form";
import { getPlatform, PLATFORM_LIST } from "@/lib/platforms";
import { cancelPost, deletePost, retryPost } from "@/app/dashboard/actions/posts";
import { reschedulePost } from "@/app/dashboard/actions/calendar";

export interface CalendarTarget {
  id: string;
  platform: string;
  status: string;
  error: string | null;
  permalink: string | null;
}

export interface CalendarPost {
  id: string;
  title: string;
  excerpt: string;
  status: string;
  scheduledAt: string | null;
  createdAt: string;
  targets: CalendarTarget[];
}

type View = "month" | "week" | "day";

const STATUS_TONE: Record<
  string,
  { border: string; tint: string; dot: string; label: string }
> = {
  published: {
    border: "border-l-[var(--success-ink)]",
    tint: "bg-[var(--success-soft)] hover:bg-[var(--success-soft)]/80",
    dot: "bg-[var(--success-ink)]",
    label: "Published",
  },
  scheduled: {
    border: "border-l-[var(--accent-ink)]",
    tint: "bg-[var(--accent-soft)] hover:bg-[var(--accent-soft)]/80",
    dot: "bg-[var(--accent-ink)]",
    label: "Scheduled",
  },
  publishing: {
    border: "border-l-[var(--chart-3)]",
    tint: "bg-[var(--warn-soft)] hover:bg-[var(--warn-soft)]/80",
    dot: "bg-[var(--chart-3)]",
    label: "Publishing",
  },
  partial: {
    border: "border-l-[var(--warn-ink)]",
    tint: "bg-[var(--warn-soft)] hover:bg-[var(--warn-soft)]/80",
    dot: "bg-[var(--warn-ink)]",
    label: "Partial",
  },
  failed: {
    border: "border-l-[var(--danger-ink)]",
    tint: "bg-[var(--danger-soft)] hover:bg-[var(--danger-soft)]/80",
    dot: "bg-[var(--danger-ink)]",
    label: "Failed",
  },
  draft: {
    border: "border-l-border",
    tint: "bg-muted/60 hover:bg-muted",
    dot: "bg-muted-foreground/50",
    label: "Draft",
  },
  cancelled: {
    border: "border-l-border",
    tint: "bg-muted/40 hover:bg-muted/60",
    dot: "bg-muted-foreground/40",
    label: "Cancelled",
  },
};

function toneFor(status: string) {
  return STATUS_TONE[status] ?? STATUS_TONE.draft;
}

export function CalendarBoard({
  posts,
  schedulerConfigured,
}: {
  posts: CalendarPost[];
  schedulerConfigured: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [platformFilter, setPlatformFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<CalendarPost | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(
    () =>
      posts.filter((post) => {
        if (platformFilter !== "all" && !post.targets.some((target) => target.platform === platformFilter)) {
          return false;
        }
        if (statusFilter !== "all" && post.status !== statusFilter) return false;
        return true;
      }),
    [posts, platformFilter, statusFilter],
  );

  const postsOn = (day: Date) =>
    filtered
      .filter((post) => {
        const date = post.scheduledAt ?? post.createdAt;
        return isSameDay(new Date(date), day);
      })
      .sort((a, b) =>
        (a.scheduledAt ?? a.createdAt).localeCompare(b.scheduledAt ?? b.createdAt),
      );

  const move = (postId: string, day: Date, keepTime = true) => {
    const existing = posts.find((post) => post.id === postId);
    const base = existing?.scheduledAt ? new Date(existing.scheduledAt) : new Date();
    const target = new Date(day);
    if (keepTime) {
      target.setHours(base.getHours(), base.getMinutes(), 0, 0);
    } else {
      target.setHours(9, 0, 0, 0);
    }

    startTransition(async () => {
      const result = await reschedulePost(postId, target.toISOString());
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      if (result.warning) toast.warning(result.warning);
      router.refresh();
    });
  };

  const monthStart = startOfMonth(cursor);
  const monthEnd = endOfMonth(cursor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days: Date[] = [];
  for (let day = gridStart; day <= gridEnd; day = addDays(day, 1)) days.push(day);

  const weekStart = startOfWeek(cursor, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border border-border">
          <button
            type="button"
            onClick={() => setCursor(view === "month" ? subMonths(cursor, 1) : addDays(cursor, view === "week" ? -7 : -1))}
            className="p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Previous period"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date())}
            className="border-x border-border px-2.5 py-1 text-[11.5px] hover:bg-muted"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setCursor(view === "month" ? addMonths(cursor, 1) : addDays(cursor, view === "week" ? 7 : 1))}
            className="p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Next period"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>

        <p className="text-[14px] font-medium capitalize">
          {view === "month"
            ? format(cursor, "MMMM yyyy")
            : view === "week"
              ? `Week of ${format(weekStart, "d MMM")}`
              : format(cursor, "EEEE, d MMMM yyyy")}
        </p>

        <div className="ml-auto flex items-center gap-1.5">
          <select
            value={platformFilter}
            onChange={(event) => setPlatformFilter(event.target.value)}
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-[11.5px]"
            aria-label="Filter by platform"
          >
            <option value="all">All platforms</option>
            {PLATFORM_LIST.map((platform) => (
              <option key={platform.key} value={platform.key}>
                {platform.label}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-[11.5px]"
            aria-label="Filter by status"
          >
            {["all", "draft", "scheduled", "published", "failed", "cancelled"].map((status) => (
              <option key={status} value={status}>
                {status === "all" ? "All statuses" : status}
              </option>
            ))}
          </select>
          <div className="flex overflow-hidden rounded-lg border border-border">
            {(["month", "week", "day"] as View[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setView(option)}
                aria-pressed={view === option}
                className={cn(
                  "px-2 py-1 text-[11.5px] capitalize",
                  view === option ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted",
                )}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5">
        <span
          className={cn(
            "size-1.5 rounded-full",
            schedulerConfigured ? "bg-[var(--success-ink)]" : "bg-[var(--warn-ink)]",
          )}
          aria-hidden
        />
        <span className="text-[11px] text-muted-foreground">
          {schedulerConfigured
            ? "Automatic publishing is on. Due posts are dispatched by the background scheduler every minute, even when this page is closed."
            : "Automatic publishing is off. Add INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY to run the queue in the background."}
        </span>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Status
        </span>
        {["draft", "scheduled", "publishing", "published", "partial", "failed"].map((status) => (
          <span key={status} className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
            <span className={cn("size-1.5 rounded-full", toneFor(status).dot)} aria-hidden />
            {toneFor(status).label}
          </span>
        ))}
      </div>

      {view === "month" && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="grid grid-cols-7 border-b border-border bg-muted/40">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => (
              <div key={label} className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {label}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const dayPosts = postsOn(day);
              return (
                <div
                  key={day.toISOString()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragging) move(dragging, day);
                    setDragging(null);
                  }}
                  className={cn(
                    "min-h-[116px] border-b border-r border-border p-1.5 last:border-r-0",
                    !isSameMonth(day, cursor) && "bg-muted/25",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={cn(
                        "flex size-5 items-center justify-center rounded-full text-[10.5px] numeral",
                        isToday(day) ? "bg-foreground font-semibold text-background" : "text-muted-foreground",
                      )}
                    >
                      {format(day, "d")}
                    </span>
                    {dayPosts.length > 2 && (
                      <span className="text-[9.5px] text-muted-foreground">+{dayPosts.length - 2}</span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {dayPosts.slice(0, 2).map((post) => (
                      <button
                        key={post.id}
                        type="button"
                        draggable
                        onDragStart={() => setDragging(post.id)}
                        onDragEnd={() => setDragging(null)}
                        onClick={() => setSelected(post)}
                        className={cn(
                          "w-full cursor-grab rounded border-l-2 px-1.5 py-1 text-left text-[10px] leading-tight transition-colors active:cursor-grabbing",
                          toneFor(post.status).border,
                          toneFor(post.status).tint,
                        )}
                        title={`${post.title || post.excerpt} · ${toneFor(post.status).label} · ${post.targets
                          .map((target) => `${getPlatform(target.platform)?.label ?? target.platform} (${target.status})`)
                          .join(", ")}`}
                      >
                        <span className="flex items-center gap-1">
                          <span className={cn("size-1 shrink-0 rounded-full", toneFor(post.status).dot)} aria-hidden />
                          <span className="numeral text-muted-foreground">
                            {post.scheduledAt ? format(new Date(post.scheduledAt), "HH:mm") : "—"}
                          </span>
                          <span className="truncate font-medium">
                            {post.title || post.excerpt || "Untitled"}
                          </span>
                        </span>
                        {post.targets.length > 0 && (
                          <span className="mt-1 flex items-center gap-1">
                            {post.targets.slice(0, 4).map((target) => (
                              <span key={target.id} className="relative" title={`${getPlatform(target.platform)?.label ?? target.platform} · ${target.status}`}>
                                <PlatformIcon platform={target.platform} size={13} className="rounded-[3px]" />
                                <span
                                  className={cn(
                                    "absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full ring-1 ring-card",
                                    target.status === "published"
                                      ? "bg-[var(--success-ink)]"
                                      : target.status === "failed"
                                        ? "bg-[var(--danger-ink)]"
                                        : target.status === "scheduled"
                                          ? "bg-[var(--accent-ink)]"
                                          : "bg-muted-foreground/50",
                                  )}
                                  aria-hidden
                                />
                              </span>
                            ))}
                            {post.targets.length > 4 && (
                              <span className="ml-0.5 text-[8.5px] text-muted-foreground">
                                +{post.targets.length - 4}
                              </span>
                            )}
                          </span>
                        )}
                      </button>
                    ))}

                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === "week" && (
        <div className="grid gap-2 sm:grid-cols-7">
          {weekDays.map((day) => (
            <div
              key={day.toISOString()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (dragging) move(dragging, day);
                setDragging(null);
              }}
              className={cn(
                "min-h-[220px] rounded-lg border border-border bg-card p-2",
                isToday(day) && "ring-1 ring-[var(--accent-ink)]/40",
              )}
            >
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  {format(day, "EEE")}
                </p>
                <span className={cn("text-[11px] numeral", isToday(day) && "font-semibold")}>
                  {format(day, "d")}
                </span>
              </div>
              <div className="space-y-1.5">
                {postsOn(day).map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    draggable
                    onDragStart={() => setDragging(post.id)}
                    onDragEnd={() => setDragging(null)}
                    onClick={() => setSelected(post)}
                    className={cn(
                      "w-full cursor-grab rounded-md border border-l-2 border-border p-1.5 text-left transition-colors active:cursor-grabbing",
                      toneFor(post.status).border,
                      toneFor(post.status).tint,
                    )}
                    title={`${post.title || post.excerpt} · ${toneFor(post.status).label}`}
                  >
                    <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      <GripVertical className="size-2.5" aria-hidden />
                      {post.scheduledAt ? format(new Date(post.scheduledAt), "HH:mm") : "—"}
                      <span className={cn("ml-auto size-1.5 rounded-full", toneFor(post.status).dot)} aria-hidden />
                    </span>
                    <p className="mt-0.5 line-clamp-2 text-[10.5px] font-medium leading-tight">
                      {post.title || post.excerpt || "Untitled"}
                    </p>
                    <div className="mt-1 flex -space-x-1">
                      {post.targets.slice(0, 3).map((target) => (
                        <PlatformIcon
                          key={target.id}
                          platform={target.platform}
                          size={15}
                          className="ring-2 ring-card"
                        />
                      ))}
                    </div>
                  </button>
                ))}
                {postsOn(day).length === 0 && (
                  <p className="py-6 text-center text-[10px] text-muted-foreground/70">Drop here</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {view === "day" && (
        <div className="rounded-xl border border-border bg-card">
          {postsOn(cursor).length === 0 ? (
            <div className="px-6 py-16 text-center">
              <CalendarDays className="mx-auto mb-2 size-5 text-muted-foreground" aria-hidden />
              <p className="text-[13px] font-medium">No posts on this day</p>
              <p className="mt-1 text-[11.5px] text-muted-foreground">
                Drag a post here from the month view, or compose something new.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {postsOn(cursor).map((post) => (
                <li key={post.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(post)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/40"
                  >
                    <span className="w-12 shrink-0 text-[11px] numeral text-muted-foreground">
                      {post.scheduledAt ? format(new Date(post.scheduledAt), "HH:mm") : "—"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{post.title || "Untitled post"}</p>
                      <p className="mt-0.5 line-clamp-1 text-[11.5px] text-muted-foreground">{post.excerpt}</p>
                      <div className="mt-1 flex items-center gap-1">
                        {post.targets.map((target) => (
                          <PlatformIcon key={target.id} platform={target.platform} size={16} />
                        ))}
                      </div>
                    </div>
                    <StatusBadge status={post.status} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3 text-[10.5px] text-muted-foreground">
        <span className="font-medium uppercase tracking-[0.1em]">Legend</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[var(--accent-ink)]/70" /> Scheduled</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[var(--success-ink)]/70" /> Published</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[var(--danger-ink)]/70" /> Failed</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-muted-foreground/40" /> Draft</span>
        <span className="ml-auto">Drag any card to another day to reschedule. The move is saved immediately.</span>
      </div>

      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="sm:max-w-md">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="text-[15px]">{selected.title || "Untitled post"}</DialogTitle>
              </DialogHeader>
              <div className="-mt-2 space-y-3">
                <div className="flex items-center gap-2">
                  <StatusBadge status={selected.status} />
                  <span className="text-[11px] text-muted-foreground">
                    {selected.scheduledAt
                      ? format(new Date(selected.scheduledAt), "d MMM yyyy, HH:mm")
                      : "No schedule"}
                  </span>
                </div>
                <p className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted/50 p-2.5 text-[12px] leading-relaxed scroll-thin">
                  {selected.excerpt || "No caption text."}
                </p>

                <div className="space-y-1.5">
                  {selected.targets.map((target) => (
                    <div key={target.id} className="flex items-start gap-2 rounded-md border border-border p-2">
                      <PlatformIcon platform={target.platform} size={20} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-medium">{getPlatform(target.platform)?.label}</p>
                        {target.error ? (
                          <p className="mt-0.5 text-[10.5px] leading-relaxed text-[var(--danger-ink)]">
                            {target.error}
                          </p>
                        ) : (
                          <p className="text-[10.5px] text-muted-foreground">
                            {target.status}
                            {target.permalink && (
                              <a
                                href={target.permalink}
                                target="_blank"
                                rel="noreferrer"
                                className="ml-1 inline-flex items-center gap-0.5 underline underline-offset-2"
                              >
                                open <ExternalLink className="size-2.5" />
                              </a>
                            )}
                          </p>
                        )}
                      </div>
                      <StatusBadge status={target.status} />
                    </div>
                  ))}
                  {selected.targets.length === 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      This draft has no platform targets yet.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <Link href={`/dashboard/publisher?post=${selected.id}`}>
                    <Button variant="outline" size="sm">
                      <Pencil className="size-3" aria-hidden /> Edit
                    </Button>
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => {
                      const input = document.getElementById("move-date") as HTMLInputElement | null;
                      if (!input?.value) {
                        toast.error("Pick a new date first.");
                        return;
                      }
                      move(selected.id, new Date(`${input.value}T12:00:00`), false);
                      setSelected(null);
                    }}
                  >
                    Move…
                  </Button>
                  <input
                    id="move-date"
                    type="date"
                    className="h-7 rounded-md border border-input bg-transparent px-1.5 text-[11px]"
                    aria-label="New date"
                  />
                  {selected.targets.some((target) => target.status === "failed") && (
                    <form
                      action={async (formData) => {
                        await retryPost(formData);
                        router.refresh();
                        setSelected(null);
                      }}
                    >
                      <input type="hidden" name="postId" value={selected.id} />
                      <Button type="submit" variant="outline" size="sm">
                        <RotateCcw className="size-3" aria-hidden /> Retry failed
                      </Button>
                    </form>
                  )}
                  <div className="ml-auto flex items-center gap-1">
                    {selected.status !== "published" && (
                      <ConfirmForm
                        action={async (formData) => {
                          await cancelPost(formData);
                          router.refresh();
                          setSelected(null);
                        }}
                        fields={{ postId: selected.id }}
                        title="Cancel this post?"
                        description="Scheduled targets are cancelled. The text stays in the calendar as a cancelled post you can reschedule."
                        confirmLabel="Cancel post"
                        className="inline-flex h-7 items-center rounded-md px-2 text-[11px] text-[var(--warn-ink)] hover:bg-[var(--warn-soft)]"
                      >
                        Cancel
                      </ConfirmForm>
                    )}
                    <ConfirmForm
                      action={async (formData) => {
                        await deletePost(formData);
                        router.refresh();
                        setSelected(null);
                      }}
                      fields={{ postId: selected.id }}
                      title="Delete this post?"
                      description="The post and its schedule are removed permanently. Published posts cannot be deleted here."
                      confirmLabel="Delete"
                      destructive
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="size-3" aria-hidden /> Delete
                    </ConfirmForm>
                  </div>
                </div>

                {selected.status === "failed" && (
                  <p className="flex items-start gap-1.5 rounded-md bg-[var(--danger-soft)] px-2.5 py-2 text-[10.5px] leading-relaxed text-[var(--danger-ink)]">
                    <CircleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
                    The provider rejected at least one target. The exact provider message is shown on
                    each target above.
                  </p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
