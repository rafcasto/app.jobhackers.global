"use client";

// Never a blank page: a thrown error in any route shows what happened and a way back.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="min-h-screen grid place-items-center bg-jh-paper px-4">
      <div className="card w-full max-w-md space-y-4 p-6">
        <span className="eyebrow">Something broke</span>
        <h1 className="text-2xl">The page couldn&rsquo;t load</h1>
        <p className="fact whitespace-pre-wrap break-words">{error.message || "Unknown error"}{error.digest ? `\n\nref ${error.digest}` : ""}</p>
        <div className="flex gap-2">
          <button type="button" onClick={reset} className="btn-primary btn-sm">Try again</button>
          <a href="/login" className="btn-secondary btn-sm">Sign in</a>
        </div>
      </div>
    </div>
  );
}
