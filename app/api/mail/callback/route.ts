import { isMailProvider, providerOffered, PROVIDER_LABEL } from "@/lib/mail/types";
import { PROVIDERS } from "@/lib/server/mail/providers";
import { verifyState } from "@/lib/server/mail/crypto";
import { appOrigin, callbackUri } from "@/lib/server/mail/origin";
import { saveConnection } from "@/lib/server/mail/store";

export const runtime = "nodejs";

// Step 2: the provider sends the member back here with a code. Verify the signed state, swap the code for tokens,
// read the mailbox address, store it all, and land the member back where they started with ?mail=… for the toast.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const state = verifyState(url.searchParams.get("state"));
  const back = (ret: string, q: Record<string, string>) => Response.redirect(`${appOrigin(req)}${ret}${ret.includes("?") ? "&" : "?"}${new URLSearchParams(q)}`, 303);
  if (!state || !isMailProvider(state.provider)) return back("/settings", { mail: "error", reason: "The link expired. Try connecting again." });
  const ret = state.ret || "/settings";
  if (!providerOffered(state.provider)) return back(ret, { mail: "error", reason: `Connecting ${PROVIDER_LABEL[state.provider]} isn't available.` });
  const err = url.searchParams.get("error");
  if (err) return back(ret, { mail: "error", reason: err === "access_denied" ? "You didn't give access." : err });
  const code = url.searchParams.get("code");
  if (!code) return back(ret, { mail: "error", reason: "No code came back." });
  try {
    const api = PROVIDERS[state.provider];
    const tokens = await api.exchangeCode(code, callbackUri(req));
    const email = await api.profileEmail(tokens.accessToken);
    if (!email) throw new Error("Couldn't read the mailbox address.");
    await saveConnection(state.uid, state.provider, email, tokens);
    return back(ret, { mail: "connected", provider: state.provider });
  } catch (e) {
    console.error(JSON.stringify({ at: "mail.callback", provider: state.provider, error: e instanceof Error ? e.message : String(e) }));
    return back(ret, { mail: "error", reason: "Couldn't finish connecting. Try again." });
  }
}
