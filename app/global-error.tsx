"use client";

// The root boundary — catches an error thrown by the root layout itself (for example Firebase
// refusing to start because its public config is missing). Must render its own <html>.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#fafafa", color: "#191c27", fontFamily: "Roboto, Helvetica Neue, Arial, sans-serif" }}>
        <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
          <div style={{ width: "100%", maxWidth: 480, background: "#fff", border: "1px solid #e6e8ef", borderRadius: 12, padding: 24 }}>
            <p style={{ margin: 0, fontSize: 13, letterSpacing: "0.08em", textTransform: "uppercase", color: "#6b7280", fontWeight: 600 }}>Something broke</p>
            <h1 style={{ margin: "8px 0 12px", fontSize: 24, fontFamily: "Poppins, Helvetica Neue, Arial, sans-serif" }}>The app couldn&rsquo;t start</h1>
            <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 14, color: "#3a3f4d", background: "#f3f5fa", borderRadius: 8, padding: 12, margin: 0 }}>{error.message || "Unknown error"}</pre>
            <p style={{ fontSize: 14, color: "#6b7280", marginTop: 12 }}>If this mentions Firebase or an API key, the <code>NEXT_PUBLIC_FIREBASE_*</code> variables are missing where the site is running (`.env.local` locally, Environment Variables on Vercel).</p>
          </div>
        </div>
      </body>
    </html>
  );
}
