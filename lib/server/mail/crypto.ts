import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Mailbox tokens at rest: AES-256-GCM under MAIL_TOKEN_KEY (32 bytes, base64). The OAuth `state`: an HMAC-signed,
// short-lived note of who started the connect, so the callback can't be replayed or pointed at another member.

function key(): Buffer {
  const b64 = process.env.MAIL_TOKEN_KEY;
  if (!b64) throw new Error("MAIL_TOKEN_KEY is not set. Generate one with `openssl rand -base64 32`.");
  const k = Buffer.from(b64, "base64");
  if (k.length !== 32) throw new Error("MAIL_TOKEN_KEY must be 32 bytes, base64-encoded.");
  return k;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(sealed: string): string {
  const [iv, tag, data] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}

const sign = (payload: string) => createHmac("sha256", key()).update(`mail-state:${payload}`).digest("base64url");

export function signState(data: { uid: string; provider: string; ret?: string }, ttlMs = 10 * 60_000): string {
  const payload = Buffer.from(JSON.stringify({ ...data, exp: Date.now() + ttlMs, n: randomBytes(8).toString("hex") })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyState(state: string | null): { uid: string; provider: string; ret?: string } | null {
  if (!state) return null;
  const [payload, mac] = state.split(".");
  if (!payload || !mac) return null;
  const want = Buffer.from(sign(payload)), got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { uid: string; provider: string; ret?: string; exp: number };
    return d.exp > Date.now() ? { uid: d.uid, provider: d.provider, ret: d.ret } : null;
  } catch { return null; }
}
