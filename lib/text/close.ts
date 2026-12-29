import type { TextDef } from "./types";

// Close the deal. Step names are in ./steps.
// Fragments of one sentence are separate texts, because a link or a live number sits between them.
const t = (where: string, original: string, max: number): TextDef => ({ where, original, max });

export const CLOSE_TEXT = {
  "close.offers": t("Close the deal, text", "Offers", 30),
  "close.no-offers-yet": t("Close the deal, heading", "No offers yet", 40),
  "close.offers-show-up-here": t("Close the deal, text", "Offers show up here.", 50),
  "close.no-go": t("Close the deal, text, part of a sentence", "· No-go →", 30),
  "close.they-said-no": t("Close the deal, text, part of a sentence", "· They said no →", 40),
  "close.open-the-application": t("Close the deal, link", "Open the application →", 50),
} as const satisfies Record<string, TextDef>;
