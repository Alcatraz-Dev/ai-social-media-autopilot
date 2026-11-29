"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Per-browser template usage: which templates were saved, and which were used
 * most recently. Kept in localStorage rather than the database because it is a
 * working preference, not project data — and because it has to survive a reload
 * without a round trip.
 *
 * The same ids are shared across the post studio, the video studio and the ad
 * creator, so saving a layout in one place shows it in the others.
 *
 * Read through `useSyncExternalStore` so every gallery stays in step without an
 * effect writing state after mount. The snapshot is cached because React
 * compares it by reference; a fresh object on every read would loop.
 */

const KEY = "studio:template-usage:v1";
const CHANGED = "studio:template-usage";

interface TemplateUsage {
  saved: string[];
  recent: string[];
}

const EMPTY: TemplateUsage = { saved: [], recent: [] };

let cache: TemplateUsage | null = null;

function read(): TemplateUsage {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<TemplateUsage>;
    return {
      saved: Array.isArray(parsed.saved) ? parsed.saved.filter((id) => typeof id === "string") : [],
      recent: Array.isArray(parsed.recent) ? parsed.recent.filter((id) => typeof id === "string") : [],
    };
  } catch {
    // A privacy mode or a corrupt value should never break the gallery.
    return EMPTY;
  }
}

function snapshot(): TemplateUsage {
  if (cache === null) cache = read();
  return cache;
}

function subscribe(onChange: () => void) {
  const sync = () => {
    cache = null;
    onChange();
  };
  window.addEventListener(CHANGED, sync);
  window.addEventListener("storage", sync);
  return () => {
    window.removeEventListener(CHANGED, sync);
    window.removeEventListener("storage", sync);
  };
}

function write(value: TemplateUsage) {
  cache = value;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the session still works, it just will not persist.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function useTemplateUsage() {
  const usage = useSyncExternalStore(subscribe, snapshot, () => EMPTY);

  const toggleSaved = useCallback((id: string) => {
    const current = read();
    const saved = current.saved.includes(id)
      ? current.saved.filter((entry) => entry !== id)
      : [id, ...current.saved].slice(0, 24);
    write({ ...current, saved });
  }, []);

  const markUsed = useCallback((id: string) => {
    const current = read();
    write({ ...current, recent: [id, ...current.recent.filter((entry) => entry !== id)].slice(0, 12) });
  }, []);

  return { saved: usage.saved, recent: usage.recent, toggleSaved, markUsed };
}
