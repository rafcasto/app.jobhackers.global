"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { sayFrom, textOf, type Say, type T, type TextDef, type TextMap } from "@/lib/text/types";

// Published wording for the screens below. Only components read it: prompts and logic use the originals in the code.
const Ctx = createContext<TextMap>({});
const SetCtx = createContext<(text: TextMap) => void>(() => {});
/** While an editor edits in place: their drafts, marked for the pencils (lib/text/inPlace.ts). Null for everyone else. */
const EditCtx = createContext<Say | null>(null);
const SetEditCtx = createContext<(say: Say | null) => void>(() => {});

export function TextProvider({ text, children }: { text: TextMap; children: ReactNode }) {
  // What this window has published since it loaded: the editor sees their own change without a reload.
  const [since, setSince] = useState<TextMap | null>(null);
  const [edit, setEdit] = useState<Say | null>(null);
  const setEditSay = useCallback((say: Say | null) => setEdit(() => say), []);
  return (
    <SetCtx.Provider value={setSince}><SetEditCtx.Provider value={setEditSay}>
      <Ctx.Provider value={since ?? text}><EditCtx.Provider value={edit}>{children}</EditCtx.Provider></Ctx.Provider>
    </SetEditCtx.Provider></SetCtx.Provider>
  );
}
export const useShowPublished = () => useContext(SetCtx);
export const useSetEditSay = () => useContext(SetEditCtx);

/** The published wording, also while it is being edited: for names that are searched or compared. */
export function usePublishedSay(): Say {
  const map = useContext(Ctx);
  return useCallback((key, text) => sayFrom(map)(key, text), [map]);
}

export function useSay(): Say {
  const say = usePublishedSay(), edit = useContext(EditCtx);
  return useCallback((key, text) => (edit ? edit(key, say(key, text)) : say(key, text)), [say, edit]);
}

/** One page's texts for the components on it. */
export function useText<K extends string>(defs: Readonly<Record<K, TextDef>>): T<K> {
  const say = useSay();
  return useMemo(() => textOf(defs, say), [defs, say]);
}
