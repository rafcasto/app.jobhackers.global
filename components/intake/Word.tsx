"use client";

import { useText } from "@/components/text/TextProvider";
import { ARTEFACTS_TEXT } from "@/lib/text/artefacts";

/** A reworded text as an element, never as a string: the CV upload and Import build prompts, so they can place it on
 *  screen but can't read it. */
export function Word({ k, v }: { k: keyof typeof ARTEFACTS_TEXT; v?: Readonly<Record<string, string>> }) {
  return <>{useText(ARTEFACTS_TEXT)(k, v)}</>;
}
