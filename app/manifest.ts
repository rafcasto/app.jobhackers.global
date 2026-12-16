import type { MetadataRoute } from "next";

// The installable app — and, on Android, a share target: share a posting or a careers page from the browser's share
// sheet to "JobHackers" and it lands on /capture, which reads the page server-side and offers the same Inbox / Evaluate /
// Track choices the browser extension does. (iOS has no share_target; there the route is the extension-less fallback:
// paste the link into Evaluate a posting.)
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "JobHackers",
    short_name: "JobHackers",
    description: "Apply better to fewer. career-ops on the web: Find jobs, Pipeline, Follow-ups, Analytics.",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    background_color: "#fafafa",
    theme_color: "#fafafa",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: { action: "/capture", method: "GET", params: { title: "title", text: "text", url: "url" } },
  };
}
