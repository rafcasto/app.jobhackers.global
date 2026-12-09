import "server-only";

/** The app's public origin for OAuth redirect URIs — APP_URL when set (must match what the providers have registered), else the request's. */
export function appOrigin(req: Request): string {
  return (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
}
export const callbackUri = (req: Request) => `${appOrigin(req)}/api/mail/callback`;
