"use client";

import { useSyncExternalStore } from "react";

// Whether this window is editing text in place. Turned on from the sidebar or the Editor page, off by a reload.
let on = false;
const heard = new Set<() => void>();
export function setEditMode(next: boolean) { on = next; for (const f of heard) f(); }
const subscribe = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
export const useEditMode = () => useSyncExternalStore(subscribe, () => on, () => false);
