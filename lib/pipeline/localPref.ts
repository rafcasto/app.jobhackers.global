import { useSyncExternalStore } from "react";

// A preference kept in this browser (localStorage), as career-ops' web UI keeps its inbox sort and saved views: the
// server renders the default, the browser reads what it remembered, every hook on the page sees a change at once.
const listeners = new Map<string, Set<() => void>>();

export function useLocalPref<T>(key: string, parse: (raw: string | null) => T, serialize: (v: T) => string, fallback: string | null = null): [T, (next: T) => void] {
  const raw = useSyncExternalStore(
    (l) => { const set = listeners.get(key) ?? new Set(); set.add(l); listeners.set(key, set); return () => { set.delete(l); }; },
    () => { try { return window.localStorage.getItem(key); } catch { return null; } },
    () => fallback,
  );
  const set = (next: T) => {
    try { window.localStorage.setItem(key, serialize(next)); } catch { /* private mode */ }
    listeners.get(key)?.forEach((l) => l());
  };
  return [parse(raw), set];
}
