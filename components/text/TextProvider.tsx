"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { sayFrom, textOf, type Say, type T, type TextDef, type TextMap } from "@/lib/text/types";

// Published wording for the screens below. Only components read it: prompts and logic use the originals in the code.
const Ctx = createContext<TextMap>({});
const SetCtx = createContext<(text: TextMap) => void>(() => {});

export function TextProvider({ text, children }: { text: TextMap; children: ReactNode }) {
  // What this window has published since it loaded: the editor sees their own change without a reload.
  const [since, setSince] = useState<TextMap | null>(null);
  return <SetCtx.Provider value={setSince}><Ctx.Provider value={since ?? text}>{children}</Ctx.Provider></SetCtx.Provider>;
}
export const useShowPublished = () => useContext(SetCtx);

export function useSay(): Say {
  const map = useContext(Ctx);
  return useCallback((key, text) => sayFrom(map)(key, text), [map]);
}

/** One page's texts for the components on it. */
export function useText<K extends string>(defs: Readonly<Record<K, TextDef>>): T<K> {
  return textOf(defs, useSay());
}
