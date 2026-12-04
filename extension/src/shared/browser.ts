/** Firefox exposes `browser`, Chromium `chrome`; both speak the same promise-returning MV3 API. */
export const ext: typeof chrome = (globalThis as unknown as { browser?: typeof chrome }).browser ?? chrome;
export const APP_ORIGIN = __APP_ORIGIN__;
export const VERSION = __EXT_VERSION__;
export const BROWSER = ((): string => {
  const ua = navigator.userAgent;
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Edg\//.test(ua)) return "edge";
  if (/OPR\//.test(ua)) return "opera";
  if (/Brave/.test(ua) || "brave" in navigator) return "brave";
  if (/Arc\//.test(ua)) return "arc";
  return "chrome";
})();
