"use client";

import { useSyncExternalStore } from "react";

// Board view on/off, per browser, like company logos (CompanyLogo's jh:logos). On by default: /pipeline opens as the
// board unless the member turned it off (Pipeline or Settings › Display) — an explicit "off" stays off.
export const BOARD_KEY = "jh:pipeline-board";
const EVENT = "jh-pipeline-board-changed";
const subscribe = (cb: () => void) => { window.addEventListener(EVENT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); }; };
const read = () => { try { return localStorage.getItem(BOARD_KEY) !== "off"; } catch { return true; } };
export function useBoardOn() { return useSyncExternalStore(subscribe, read, () => true); }
export function setBoardOn(on: boolean) { try { localStorage.setItem(BOARD_KEY, on ? "on" : "off"); } catch { /* blocked storage: this visit only */ } window.dispatchEvent(new Event(EVENT)); }
