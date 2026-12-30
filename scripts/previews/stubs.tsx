// Stand-ins for the parts of the app that reach the outside: sign-in, the database and the address bar. The previews
// draw the real screens on top of these, so nothing here can read or write a member's data.
import type { AnchorHTMLAttributes, ReactNode } from "react";

/** What the screens find when they read: collections and documents by path, and the address's search part. */
export const world: { data: Record<string, unknown>; search: string; path: string; answers: Record<string, unknown> } = { data: {}, search: "", path: "/", answers: {} };

const user = { uid: "sample", email: "alex@example.com", emailVerified: true, displayName: "Alex Rivera", getIdToken: async () => "sample" };
export const useAuth = () => ({ user, loading: false, isAdmin: false, isEditor: false, isMember: true, emailVerified: true, reloadUser: async () => {}, refreshAccess: async () => {}, signOut: async () => {} });

// lib/firestore/db.ts: a path is its own name.
export const paths = new Proxy({}, { get: (_t, name: string) => Object.assign((_uid?: string, id?: string) => (id ? `${name}/${id}` : name), { path: name }) });
export const useLiveCollection = (_uid: string, path: { path: string }) => ({ data: (world.data[path.path] as unknown[]) ?? NONE, loading: world.data.loading === true });
export const useLiveDoc = (path: string | null) => ({ data: (path && world.data[path]) || null, loading: false });
const NONE: unknown[] = [];
/** Saving never finishes, so a scene can show "Saving…"; with `answers.save` it seems to. Nothing leaves either way. */
const never = () => (world.answers.save ? Promise.resolve({ id: "new" }) : new Promise<never>(() => {}));
/** The server's reply a scene made up for this address, or none, ever. */
export const answer = (url: unknown) => { const v = world.answers[String(url).split("?")[0]]; return v === undefined ? new Promise<never>(() => {}) : Promise.resolve(new Response(typeof v === "string" ? v : JSON.stringify(v))); };
export { never as createDoc, never as replaceDoc, never as mergeDoc, never as patchDoc, never as patchFromCurrent, never as removeDoc, never as writeBatch, never as setDoc, never as getDoc, never as getDocs };
export const markViewed = async () => {}, serverTimestamp = () => 0, doc = () => null, collection = () => null, onSnapshot = () => () => {};
export const auth = {}, db = {}, app = {};

// lib/extension/bridge.ts: the browser extension, when a scene has it.
export const useExtensionBridge = () => world.data.extension ?? null, startApply = async () => ({ ok: true });

// next/navigation, next/link, next/image
const router = { push() {}, replace() {}, back() {}, refresh() {}, prefetch() {} };
export const useRouter = () => router;
let params = new URLSearchParams();
export const useSearchParams = () => (params.toString() === new URLSearchParams(world.search).toString() ? params : (params = new URLSearchParams(world.search)));
export const usePathname = () => world.path;
export default function Link({ children, href, prefetch, replace, scroll, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { children?: ReactNode; prefetch?: unknown; replace?: unknown; scroll?: unknown }) {
  void prefetch; void replace; void scroll;
  return <a href={String(href)} {...rest}>{children}</a>;
}
