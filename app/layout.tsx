import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";

export const metadata: Metadata = {
  title: "JobHackers",
  description: "Apply better to fewer. The JobHackers portal: career-ops on the web: Find jobs, Pipeline, Follow-ups, Analytics.",
  icons: { icon: "/logo-hand.png", apple: "/logo-hand.png" },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fafafa" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><AuthProvider>{children}</AuthProvider></body>
    </html>
  );
}
