"use client";

import { useText } from "@/components/text/TextProvider";
import { ADDING_TEXT } from "@/lib/text/adding";
import { KIT_TEXT } from "@/lib/text/kit";
import { ROLE_TEXT } from "@/lib/text/role";
import { TOOLS_TEXT } from "@/lib/text/tools";

// Reworded text as an element, never as a string: the screens that use these call the AI, so they can place the wording
// on screen but can't read it.
type Props<D> = { k: keyof D & string; v?: Readonly<Record<string, string>> };

export function RoleWord({ k, v }: Props<typeof ROLE_TEXT>) { return <>{useText(ROLE_TEXT)(k, v)}</>; }
export function AddingWord({ k, v }: Props<typeof ADDING_TEXT>) { return <>{useText(ADDING_TEXT)(k, v)}</>; }
export function KitWord({ k, v }: Props<typeof KIT_TEXT>) { return <>{useText(KIT_TEXT)(k, v)}</>; }
export function ToolsWord({ k, v }: Props<typeof TOOLS_TEXT>) { return <>{useText(TOOLS_TEXT)(k, v)}</>; }
