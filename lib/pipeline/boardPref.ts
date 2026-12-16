"use client";

import { useSyncExternalStore } from "react";

// Board view on/off, per browser, like company logos (CompanyLogo's jh:logos). Off by default: the list stays the
// Pipeline until the member turns the board on (Pipeline or Settings › Display).
export const BOARD_KEY = "jh:pipeline-board";
const EVENT = "jh-pipeline-board-changed";
const subscribe = (cb: () => void) => { window.addEventListener(EVENT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); }; };
const read = () => { try { return localStorage.getItem(BOARD_KEY) === "on"; } catch { return false; } };
export function useBoardOn() { return useSyncExternalStore(subscribe, read, () => false); }
export function setBoardOn(on: boolean) { try { localStorage.setItem(BOARD_KEY, on ? "on" : "off"); } catch { /* blocked storage: this visit only */ } window.dispatchEvent(new Event(EVENT)); }
