"use client";

// The app's side of the bridge: is the extension here, and if so, run and watch a scan through it. Plain postMessage
// to our own window with correlation ids; the extension's content script answers. No extension id, no browser-specific
// API — the same code in Chrome and Firefox.

import { useEffect, useState } from "react";
import { BRIDGE_HELLO, BRIDGE_REPLY, BRIDGE_REQUEST, CONTRACT_VERSION, isBridgeHello, isBridgeReply, type ApplyTarget, type BridgePing, type BridgeReply, type BridgeRequest, type BridgeRequestEnvelope, type ReadPostingResult, type ScanProgress, type ScanRequest } from "./contract";

const DEFAULT_TIMEOUT = 2_000;

export function request<T>(req: BridgeRequest, timeoutMs = DEFAULT_TIMEOUT): Promise<BridgeReply<T>> {
  return new Promise((resolve) => {
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const timer = setTimeout(() => { window.removeEventListener("message", on); resolve({ ok: false, error: "The extension didn't answer." }); }, timeoutMs);
    const on = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== window.location.origin || !isBridgeReply(e.data) || e.data.id !== id) return;
      clearTimeout(timer); window.removeEventListener("message", on);
      resolve(e.data.reply as BridgeReply<T>);
    };
    window.addEventListener("message", on);
    const envelope: BridgeRequestEnvelope = { type: BRIDGE_REQUEST, v: CONTRACT_VERSION, id, request: req };
    window.postMessage(envelope, window.location.origin);
  });
}

export const ping = (timeoutMs = 500) => request<BridgePing>({ type: "ping" }, timeoutMs);
export const startScan = (req: ScanRequest) => request<ScanProgress>({ type: "scan", request: req });
export const scanStatus = () => request<ScanProgress | null>({ type: "scan-status" });
export const cancelScan = () => request<null>({ type: "scan-cancel" });
/** Ads read by the browser for triage (contract: read-postings) — a few seconds each at most, so the wait scales with the list. */
export const readPostings = (urls: string[]) => request<ReadPostingResult[]>({ type: "read-postings", urls }, 5_000 + urls.length * 8_000);

/** Name the role whose form is about to be filled and open its posting in a new tab (contract: apply-start). */
export const startApply = (target: ApplyTarget) => request<{ opened: true }>({ type: "apply-start", target });

export interface ExtensionPresence { version: string; signedIn: boolean; email: string | null }

/**
 * Whether the extension is installed in this browser (and connected). Listens for its hello and pings twice — the
 * content script lands at document_idle, which can be after React mounts.
 */
export function useExtensionBridge(): ExtensionPresence | null {
  const [presence, setPresence] = useState<ExtensionPresence | null>(null);
  useEffect(() => {
    let alive = true;
    const check = async () => { const r = await ping(); if (alive && r.ok) setPresence(r.value); };
    const onHello = (e: MessageEvent) => { if (e.source === window && e.origin === window.location.origin && isBridgeHello(e.data)) void check(); };
    window.addEventListener("message", onHello);
    void check();
    const again = setTimeout(check, 1_500);
    return () => { alive = false; clearTimeout(again); window.removeEventListener("message", onHello); };
  }, []);
  return presence;
}

export { BRIDGE_HELLO };
