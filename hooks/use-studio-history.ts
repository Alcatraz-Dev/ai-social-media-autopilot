"use client";

import { useCallback, useState } from "react";

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

/**
 * Undo/redo with an explicit snapshot hook: continuous pointer drags call
 * `snapshot()` once, then `replace()` for every frame, so one drag is one
 * undo step instead of a hundred.
 */
export function useStudioHistory<T>(initial: T) {
  const [state, setState] = useState<HistoryState<T>>({
    past: [],
    present: initial,
    future: [],
  });
  const commit = useCallback((updater: T | ((prev: T) => T)) => {
    setState((current) => {
      const next =
        typeof updater === "function" ? (updater as (prev: T) => T)(current.present) : updater;
      if (next === current.present) return current;
      return {
        past: [...current.past.slice(-59), current.present],
        present: next,
        future: [],
      };
    });
  }, []);

  const snapshot = useCallback(() => {
    setState((current) => ({
      past: [...current.past.slice(-59), current.present],
      present: current.present,
      future: [],
    }));
  }, []);

  const replace = useCallback((updater: T | ((prev: T) => T)) => {
    setState((current) => {
      const next =
        typeof updater === "function" ? (updater as (prev: T) => T)(current.present) : updater;
      return { ...current, present: next };
    });
  }, []);

  const undo = useCallback(() => {
    setState((current) => {
      if (current.past.length === 0) return current;
      const previous = current.past[current.past.length - 1];
      return {
        past: current.past.slice(0, -1),
        present: previous,
        future: [current.present, ...current.future].slice(0, 60),
      };
    });
  }, []);

  const redo = useCallback(() => {
    setState((current) => {
      if (current.future.length === 0) return current;
      const [next, ...rest] = current.future;
      return {
        past: [...current.past, current.present],
        present: next,
        future: rest,
      };
    });
  }, []);

  const reset = useCallback((value: T) => {
    setState({ past: [], present: value, future: [] });
  }, []);

  return {
    present: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    commit,
    replace,
    snapshot,
    undo,
    redo,
    reset,
    setPresent: replace,
  };
}
