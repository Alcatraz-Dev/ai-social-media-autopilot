"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import { NAV_ITEMS } from "@/components/app-shell/nav-config";
import { cn } from "cn";

const ACTIONS = [
  { label: "New post", href: "/dashboard/publisher", hint: "Compose" },
  { label: "Generate with AI", href: "/dashboard/studio", hint: "Studio" },
  { label: "Connect a social account", href: "/dashboard/accounts/connect", hint: "Accounts" },
  { label: "Upload media", href: "/dashboard/media", hint: "Library" },
  { label: "Create automation rule", href: "/dashboard/automation", hint: "Automation" },
  { label: "AI & brand settings", href: "/dashboard/settings/ai", hint: "Settings" },
];

interface Entry {
  label: string;
  href: string;
  hint: string;
  keywords: string;
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const isOpen = useRef(false);

  const entries = useMemo<Entry[]>(() => {
    const nav = NAV_ITEMS.map((item) => ({
      label: item.label,
      href: item.href,
      hint: "Go to",
      keywords: `${item.label} ${item.group} ${item.keywords}`.toLowerCase(),
    }));
    const actions = ACTIONS.map((action) => ({
      ...action,
      keywords: `${action.label} ${action.hint}`.toLowerCase(),
    }));
    return [...nav, ...actions];
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return entries;
    return entries.filter((entry) => entry.keywords.includes(needle));
  }, [entries, query]);

  const openPalette = useCallback(() => {
    isOpen.current = true;
    setQuery("");
    setActive(0);
    setOpen(true);
  }, []);

  const closePalette = useCallback(() => {
    isOpen.current = false;
    setOpen(false);
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (isOpen.current) closePalette();
        else openPalette();
      }
      if (event.key === "Escape") closePalette();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [closePalette, openPalette]);

  const go = (entry: Entry) => {
    closePalette();
    router.push(entry.href);
  };

  return (
    <>
      <button
        type="button"
        onClick={openPalette}
        className="group flex h-8 items-center gap-2 rounded-lg border border-border bg-background/60 px-2.5 text-[12.5px] text-muted-foreground transition-colors hover:border-input hover:text-foreground"
        aria-label="Open command palette"
      >
        <Search className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">Search or jump to…</span>
        <kbd className="ml-2 hidden items-center gap-0.5 rounded border border-border bg-muted px-1 py-0.5 font-sans text-[10px] text-muted-foreground sm:inline-flex">
          ⌘K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/25 px-4 pt-[12vh] backdrop-blur-[2px]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePalette();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            className="w-full max-w-lg overflow-hidden rounded-xl bg-popover shadow-xl ring-1 ring-foreground/10"
          >
            <div className="flex items-center gap-2 border-b border-border px-3">
              <Search className="size-4 text-muted-foreground" aria-hidden />
              <input
                autoFocus
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setActive((index) => Math.min(index + 1, filtered.length - 1));
                  }
                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setActive((index) => Math.max(index - 1, 0));
                  }
                  if (event.key === "Enter" && filtered[active]) {
                    event.preventDefault();
                    go(filtered[active]);
                  }
                }}
                placeholder="Search pages and actions"
                aria-label="Search pages and actions"
                className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
            <div ref={listRef} className="max-h-[320px] overflow-y-auto p-1.5 scroll-thin">
              {filtered.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  Nothing matches “{query}”.
                </p>
              )}
              {filtered.map((entry, index) => (
                <button
                  key={`${entry.href}-${entry.label}`}
                  type="button"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => go(entry)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm",
                    index === active ? "bg-accent text-accent-foreground" : "text-foreground/80",
                  )}
                >
                  <span className="truncate">{entry.label}</span>
                  <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    {entry.hint}
                    {index === active && <CornerDownLeft className="size-3" aria-hidden />}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
              <span>↑↓ to move · Enter to open</span>
              <span>Esc to close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
