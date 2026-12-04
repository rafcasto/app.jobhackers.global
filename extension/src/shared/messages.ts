// Messages between the popup, the connect content script and the background. One place, fully typed; the background
// is the only thing that holds a session or talks to the API.

import type { CaptureResult, ConnectMessage, InboxItem, InboxResponse, MeResponse, TrackCompanyResponse } from "../../../lib/extension/contract";

export interface SessionState { version: string; appOrigin: string; signedIn: boolean; email: string | null; connecting: boolean }
/** A capture and, beside it, what the popup needs to judge it: the member's keywords and tracker. */
export interface Captured { result: CaptureResult; me: MeResponse }

export type Request =
  | { type: "state" }
  | { type: "connect" }
  | { type: "connected"; message: ConnectMessage }
  | { type: "signout" }
  | { type: "capture"; tabId: number }
  | { type: "inbox"; items: InboxItem[]; today: string }
  | { type: "track"; name: string; url: string }
  | { type: "open"; path: string };

export type Failure = { ok: false; error: string; code?: "signed_out" | "upgrade" | "unsupported_page" | "network" | "server" };
export type Reply<T> = { ok: true; value: T } | Failure;

export type ReplyFor<R extends Request> =
  R extends { type: "state" } ? Reply<SessionState>
  : R extends { type: "connect" } ? Reply<{ opened: true }>
  : R extends { type: "connected" } ? Reply<{ email: string | null }>
  : R extends { type: "signout" } ? Reply<null>
  : R extends { type: "capture" } ? Reply<Captured>
  : R extends { type: "inbox" } ? Reply<InboxResponse>
  : R extends { type: "track" } ? Reply<TrackCompanyResponse>
  : R extends { type: "open" } ? Reply<null>
  : never;

export const fail = (error: string, code?: Failure["code"]): Failure => ({ ok: false, error, code });
export const ok = <T>(value: T): Reply<T> => ({ ok: true, value });
