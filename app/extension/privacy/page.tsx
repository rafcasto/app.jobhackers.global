import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = { title: "JobHackers extension — privacy", description: "What the JobHackers browser extension reads, sends, writes and keeps." };

// Public — the stores ask for a privacy page anyone can open, and so does a member deciding whether to install it.
// Plain statements, each one true of the code in extension/.
export default function ExtensionPrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-jh-body">
      <div className="mb-8 flex items-center gap-3">
        <Image src="/logo-hand.png" alt="" width={32} height={32} aria-hidden />
        <span className="font-display text-lg font-semibold text-jh-ink">JobHackers</span>
      </div>
      <h1 className="mb-2">The browser extension</h1>
      <p className="mb-8 text-jh-mute">What it reads, what it sends, what it writes, what it keeps. Last updated 21 December 2026.</p>

      <h2 className="mt-8 mb-2 text-lg">What it does</h2>
      <p className="mb-4">When you click the JobHackers icon on a careers page or a job posting, the extension reads that page as your browser shows it and sends it to your JobHackers account, which works out whether it is one posting or a list of roles. You choose what to keep: a role goes into your tracker&rsquo;s inbox, a careers page can be added to the companies you track. Nothing happens until you click.</p>
      <p className="mb-4">It can also fill in a job application form for you. You start this in JobHackers, from a role&rsquo;s Application kit, which tells the extension which role you are applying to and opens the posting. On the application form, you click the icon and choose <em>Read this form</em>. The extension reads the form&rsquo;s fields, your JobHackers account drafts an answer for each from your CV and profile, and you review and edit the answers before anything is typed. It never submits a form, never ticks a consent or agreement box, and never types into a password field. You check the form and submit it yourself.</p>

      <h2 className="mt-8 mb-2 text-lg">What it reads</h2>
      <ul className="mb-4 list-disc space-y-1 pl-5">
        <li>The page you are on <strong>when you click the icon</strong> — its address, title and HTML. It uses the browser&rsquo;s <em>activeTab</em> permission, which grants access to that one tab for that one click. It does not read other tabs, your history, or any page you haven&rsquo;t clicked on.</li>
        <li>Your <strong>own tracked careers pages</strong>, when you run <em>My portals</em> or <em>Scan in browser</em>: each opens in a hidden tab, is read once the list has drawn, and is closed. Only sites you have allowed in a browser prompt, which lists every one; you can revoke that in your browser&rsquo;s extension settings.</li>
        <li>An <strong>application form you ask it to read</strong>: each field&rsquo;s label, type and the choices it offers. Not what you have already typed in it. It marks each field on the page so it can find it again. A page with a password field is not read as a form, and nothing from it is sent.</li>
        <li>If the form sits inside a frame from another site (many companies embed their applicant system this way), the extension asks you to allow that one site first, in a browser prompt, from your click.</li>
        <li>On <code>app.jobhackers.global</code> pages only: the one-time sign-in message the connect page posts to itself after you say yes, requests from the Find jobs page to start or watch a scan of your own tracked careers pages, and the Application kit&rsquo;s request naming the role whose form you are about to fill. That is the only site where it has a content script.</li>
      </ul>

      <h2 className="mt-8 mb-2 text-lg">What it sends, and where</h2>
      <p className="mb-4">Only to <code>app.jobhackers.global</code>: the page you captured, so it can be read; the roles you chose to keep; the company you chose to track; and, when you ask it to fill a form, that form&rsquo;s address, title and fields. Your account sends back drafted answers and, if the role has one, your CV as a PDF. The answers are drafted with Anthropic (Claude), as the <Link href="/privacy" className="link">Privacy Policy</Link> describes for every AI feature. The extension itself sends nothing to anyone else, and includes no analytics, advertising or tracking code. Sign-in uses Firebase Authentication (Google), the same service the JobHackers site uses.</p>

      <h2 className="mt-8 mb-2 text-lg">What it writes</h2>
      <p className="mb-4">Into the application form on your tab, and only after you press <em>Fill</em>: the answers you approved, and your CV PDF on the field labelled résumé or CV. It does not touch other upload fields, does not replace anything you typed or attached yourself, and leaves visa, sponsorship, salary and demographic questions blank unless your JobHackers profile states the answer or you typed it in the review.</p>

      <h2 className="mt-8 mb-2 text-lg">What it keeps</h2>
      <p className="mb-4">In your browser&rsquo;s extension storage: your JobHackers session (so you don&rsquo;t sign in each time); the titles and links from your last scan of your own tracked careers pages; your daily-scan setting if you turn it on; for ten minutes while connecting, a one-time code; and, while you are filling a form, the role you named (for up to 12 hours) and that form&rsquo;s fields with the drafted answers and your edits. The form data is removed when you press <em>I submitted it</em> or <em>Stop</em>, or when you start another. It keeps no copy of any page and does not store your CV file. What you choose to keep lives in your JobHackers account, like anything else you put there.</p>

      <h2 className="mt-8 mb-2 text-lg">Turning it off</h2>
      <p className="mb-4"><em>Disconnect</em> in the extension signs it out. <em>Disconnect</em> under <Link href="/settings" className="link">Settings</Link> in JobHackers cuts the extension off from your account even if you no longer have the browser. Removing the extension from your browser deletes everything it stored.</p>

      <p className="mb-4 text-sm text-jh-mute">For everything else in JobHackers, see the <Link href="/privacy" className="link">Privacy Policy</Link> and <Link href="/terms" className="link">Terms of Service</Link>.</p>

      <h2 className="mt-8 mb-2 text-lg">Questions</h2>
      <p className="mb-4">Ask in the JobHackers Global community, or write to the team through the site. The extension&rsquo;s source is part of the JobHackers portal codebase.</p>
    </main>
  );
}
