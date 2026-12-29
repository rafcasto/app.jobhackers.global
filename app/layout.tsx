import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { TextProvider } from "@/components/text/TextProvider";
import { publishedText } from "@/lib/server/siteText";

// Reworded text comes with the page. Publishing refreshes it at once; this is the longest a missed refresh can last.
export const revalidate = 300;

export const metadata: Metadata = {
  title: "JobHackers",
  description: "Apply better to fewer. The JobHackers app: Find jobs, Pipeline, Follow-ups, Analytics.",
  icons: { icon: "/logo-hand.png", apple: "/logo-hand.png" },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fafafa" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><TextProvider text={await publishedText()}><AuthProvider>{children}</AuthProvider></TextProvider></body>
    </html>
  );
}
