// Runs only on the app's connect page. The page posts the connect message to its own window; this relays it to the
// background, which checks the one-time code before signing in. Nothing else is read or sent.

import { ext } from "../shared/browser";
import { isConnectMessage } from "../../../lib/extension/contract";
import type { Request } from "../shared/messages";

window.addEventListener("message", (e: MessageEvent) => {
  if (e.origin !== location.origin || e.source !== window) return;
  if (!isConnectMessage(e.data)) return;
  const req: Request = { type: "connected", message: e.data };
  ext.runtime.sendMessage(req).then((reply: { ok: boolean; error?: string }) => {
    document.dispatchEvent(new CustomEvent("jobhackers:extension:ack", { detail: reply }));
  }).catch(() => { /* the background wasn't awake — the page already says to try again */ });
});
