"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { fillTokens, sayFrom, type Say, type TextDef, type TextMap } from "@/lib/text/types";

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

/** `t("login.title")` for one page's list, with its {{placeholders}} filled in. */
export function useText<K extends string>(defs: Readonly<Record<K, TextDef>>): (key: K, values?: Readonly<Record<string, string>>) => string {
  const say = useSay();
  return (key, values = {}) => fillTokens(say(key, defs[key].original), values);
}
