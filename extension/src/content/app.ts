// Runs only on the app's own pages. Two jobs, both relays to the background, both bounded by what the contract allows:
// - the connect page's one-time sign-in message (checked by isConnectMessage; the background checks the nonce);
// - the bridge: a page asks to start or watch a scan, or names the role whose form is about to be filled; the
//   background answers under the same id.
// It says hello on load so Discover knows the extension is here. Nothing else on the page is read or sent.

import { ext, VERSION } from "../shared/browser";
import { BRIDGE_HELLO, BRIDGE_REPLY, CONTRACT_VERSION, isBridgeRequest, isConnectMessage, type BridgeHello, type BridgeReplyEnvelope, type BridgeRequest } from "../../../lib/extension/contract";
import type { Request } from "../shared/messages";

const same = (e: MessageEvent) => e.origin === location.origin && e.source === window;

function toRequest(b: BridgeRequest): Request {
  switch (b.type) {
    case "ping": return { type: "state" };
    case "scan": return { type: "scan", request: b.request, gesture: false };
    case "scan-status": return { type: "scan-status" };
    case "scan-cancel": return { type: "scan-cancel" };
    case "read-postings": return { type: "read-postings", urls: b.urls };
    case "apply-start": return { type: "apply-start", target: b.target };
  }
}

window.addEventListener("message", (e: MessageEvent) => {
  if (!same(e)) return;
  if (isConnectMessage(e.data)) {
    const req: Request = { type: "connected", message: e.data };
    ext.runtime.sendMessage(req).then((reply: { ok: boolean; error?: string }) => document.dispatchEvent(new CustomEvent("jobhackers:extension:ack", { detail: reply }))).catch(() => { /* the page already says to try again */ });
    return;
  }
  if (isBridgeRequest(e.data)) {
    const { id, request } = e.data;
    ext.runtime.sendMessage(toRequest(request)).then((reply: { ok: boolean; value?: unknown; error?: string }) => {
      // "ping" answers with the session state; the page only needs to know we're here and whether we're signed in.
      const value = request.type === "ping" && reply.ok && reply.value ? (({ version, signedIn, email }) => ({ version, signedIn, email }))(reply.value as { version: string; signedIn: boolean; email: string | null }) : reply.value;
      const out: BridgeReplyEnvelope = { type: BRIDGE_REPLY, v: CONTRACT_VERSION, id, reply: reply.ok ? { ok: true, value } : { ok: false, error: reply.error ?? "The extension couldn't do that." } };
      window.postMessage(out, location.origin);
    }).catch((err: unknown) => {
      const out: BridgeReplyEnvelope = { type: BRIDGE_REPLY, v: CONTRACT_VERSION, id, reply: { ok: false, error: err instanceof Error ? err.message : "The extension isn't awake." } };
      window.postMessage(out, location.origin);
    });
  }
});

const hello: BridgeHello = { type: BRIDGE_HELLO, v: CONTRACT_VERSION, version: VERSION };
window.postMessage(hello, location.origin);
