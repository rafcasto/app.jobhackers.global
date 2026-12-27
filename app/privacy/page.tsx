import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { type LegalSection } from "@/components/legal/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: `Privacy Policy — ${LEGAL.product}`, description: `What ${LEGAL.product} collects, why, who it is shared with, and your choices — including mailboxes you connect.` };

// Public. Each statement is meant to be true of the code: when a feature changes what is collected or where it goes,
// change this page and LEGAL.updated with it. Google's OAuth verification checks the "Email you connect" section.
const M = () => <a href={`mailto:${LEGAL.contactEmail}`} className="link">{LEGAL.contactEmail}</a>;

const sections: LegalSection[] = [
  { id: "who", title: "Who we are", body: <>
    <p>{LEGAL.product} ({LEGAL.site}) is a job-search workspace for members of the JobHackers Global community, operated by <strong>{LEGAL.entity}</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;). We are the controller of the personal data described here. Questions or requests: <M />.</p>
  </> },
  { id: "collect", title: "What we collect", body: <>
    <ul>
      <li><strong>Account:</strong> your email address, name and country, and how you sign in (email and password, or Google sign-in through Firebase Authentication). We never see your Google password. When an administrator invites you, we keep the email address and first name the invitation is for, when it was used, and which invitation emails were sent. We email the invitation and up to four reminders until you join, the link stops working, or you choose &ldquo;Stop these reminders&rdquo;. When you ask to reset your password, we keep the time of recent requests to limit how many emails are sent.</li>
      <li><strong>Profile and documents:</strong> what you write or upload to build your profile — CV, narrative, target roles, compensation and location preferences, visa status, stories, LinkedIn text, and documents you bring in through Intake. Uploaded files are read to extract their text; the text you confirm is saved.</li>
      <li><strong>Job search:</strong> the roles, companies and job boards you track, applications and their status history, evaluations, tailored CVs, cover letters, interview notes, outcomes and settings such as your follow-up cadence.</li>
      <li><strong>Contacts and messages:</strong> people you add (name, company, title, LinkedIn URL, email), the messages you draft, log, paste or send, and how replies were classified.</li>
      <li><strong>Email you connect</strong> — see the next section.</li>
      <li><strong>Browser extension:</strong> the pages you choose to capture — see the <Link href="/extension/privacy" className="link">extension privacy page</Link>.</li>
      <li><strong>Technical and usage:</strong> server logs (IP address, browser, request times and errors) kept by our host, and a record of each AI request (which feature, which model, token counts and cost) used to run and budget the service. We use no advertising, analytics or tracking scripts.</li>
      <li><strong>Clicks to jobhackers.global:</strong> when you follow a button on our public home page to jobhackers.global we record the time, which button it was, and a code derived from your IP address and browser, so we can count how many people go there. We don&rsquo;t store the IP address with it, link it to an account, or set a cookie.</li>
    </ul>
  </> },
  { id: "email", title: "Email you connect (Gmail)", body: <>
    <p>Connecting a mailbox is optional. You can link a Gmail or Google Workspace mailbox with Google sign-in. We ask only for what the features need:</p>
    <ul>
      <li><strong>Send</strong> (Gmail <code>gmail.send</code>): to send a message <em>only when you press Send</em> in the composer, from your own address, to the recipient you chose. We never send on our own, in bulk, or to anyone you didn&rsquo;t address.</li>
      <li><strong>Read</strong> (Gmail <code>gmail.readonly</code>): to find mail that belongs to your job search — replies in threads you started from {LEGAL.product}, mail to or from the email addresses of contacts you saved, and hiring mail (such as an interview invitation) from companies you applied to — recognised by the company&rsquo;s email domain or name, including mail sent through hiring systems like Greenhouse or Lever. The first time we see a contact or application we look back up to 90 days.</li>
    </ul>
    <p><strong>What we store from your mailbox:</strong> for matching messages only — sender, recipients, subject, date, message and thread identifiers, and the message text with quoted history removed. No attachments. When someone at a company you applied to writes to you, their name and address are saved as a contact on that application so the reply has a home; you can edit or delete it. For people at a contact&rsquo;s company that no application claims, their name, address and latest message are kept as a suggestion until you add or dismiss them. To find matches, our server may briefly process other recent messages in memory; anything that doesn&rsquo;t match is discarded at once and is never stored or logged.</p>
    <p><strong>Credentials:</strong> access tokens are encrypted (AES-256-GCM) and kept on our server only, in storage your browser cannot read. Your browser sees only which addresses are linked and when they were last checked. Disconnecting deletes them immediately and revokes the access token at Google; you can also revoke access at <a href="https://myaccount.google.com/permissions" className="link" target="_blank" rel="noopener noreferrer">Google account permissions</a>.</p>
    <p><strong>What we never do with email data:</strong> sell it; use it for advertising; use it to train or improve AI models (ours or anyone&rsquo;s); let people read it — except with your permission for support, where needed for security, or to comply with the law. Message text goes to our AI provider only when you ask for something that needs it, such as classifying a reply or drafting an answer.</p>
    <p className="card p-4 text-sm">{LEGAL.product}&rsquo;s use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" className="link" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
  </> },
  { id: "use", title: "How we use it", body: <>
    <ul>
      <li>To run the features you use: scanning job boards for you, scoring and evaluating roles, generating CVs, letters and drafts, tracking applications and follow-ups, sending email you send and matching replies.</li>
      <li>To keep the service secure and working: authentication, abuse prevention, debugging and capacity planning.</li>
      <li>To manage cost: counting AI usage per member and feature.</li>
      <li>To contact you about your account or important changes. No marketing email from {LEGAL.product} without your consent.</li>
    </ul>
    <p>We don&rsquo;t sell personal data or use it for advertising, and we make no automated decisions that have legal or similarly significant effects on you — every status change, application and message is yours to make.</p>
  </> },
  { id: "ai", title: "AI processing", body: <>
    <p>AI features (quick scores, evaluations, tailored CVs, cover letters, drafts, reply classification, intake, research) send the relevant parts of your profile, documents and the posting or message to <strong>Anthropic</strong> (Claude), under commercial API terms that do not allow Anthropic to train models on that data. Company research may run web searches. AI output can be wrong — check it before relying on it.</p>
  </> },
  { id: "share", title: "Who we share it with", body: <>
    <p>Service providers who process data for us under contract, only to run {LEGAL.product}:</p>
    <ul>
      <li><strong>Google Cloud / Firebase</strong> — sign-in and the database where your account data is stored.</li>
      <li><strong>Vercel</strong> — hosting, scheduled jobs and server logs.</li>
      <li><strong>Anthropic</strong> — AI processing, as above.</li>
      <li><strong>Resend</strong> — sending invitation and password reset emails: your email address and the message.</li>
      <li><strong>Your mail provider</strong> (Google) — when you connect Gmail, to send and read as described.</li>
    </ul>
    <p>When you use features that look things up on the public web, our server contacts those sites without your personal details: job boards and careers pages you track, posting URLs you paste, public sponsor registers, and Google&rsquo;s favicon service (with a company&rsquo;s web domain only) for logos. JobHackers Global community administrators can see member accounts and AI usage to run the community. We may disclose data if the law requires it, to protect rights and safety, or to a successor if the service is transferred — in which case this policy continues to apply.</p>
  </> },
  { id: "bases", title: "Legal bases (EEA, UK and similar laws)", body: <>
    <ul>
      <li><strong>Contract</strong> — to provide the service you signed up for.</li>
      <li><strong>Consent</strong> — connecting a mailbox and the browser extension; you can withdraw at any time by disconnecting.</li>
      <li><strong>Legitimate interests</strong> — security, preventing abuse, and measuring usage and cost to keep the service running.</li>
      <li><strong>Legal obligation</strong> — where the law requires us to keep or disclose data.</li>
    </ul>
  </> },
  { id: "retention", title: "How long we keep it", body: <>
    <ul>
      <li>Account data stays while your account is open. Delete individual items at any time in the app; ask us to delete the account and we erase it within 30 days, except what we must keep by law.</li>
      <li>Mailbox credentials are deleted the moment you disconnect. Messages already recorded on your threads stay until you delete them or your account.</li>
      <li>Server logs are kept by our host for a limited period (typically days to weeks). AI usage records (feature, model, token counts, cost — no content) are kept for budgeting and reporting, and deleted with your account.</li>
      <li>Records of clicks to jobhackers.global are used for 90 days and then deleted.</li>
    </ul>
  </> },
  { id: "security", title: "Security", body: <>
    <p>Data is encrypted in transit (HTTPS/TLS) and at rest by our providers; mailbox credentials get an extra layer of encryption with a key only our server holds. Each member&rsquo;s data is isolated by database rules so only that member (and community administrators, for account management) can read it. Server connections to mail hosts you enter are restricted to public addresses and standard secure ports. No system is perfectly secure; if a breach affects you, we will tell you and the authorities as the law requires.</p>
  </> },
  { id: "transfers", title: "International transfers", body: <>
    <p>Our providers process data in the United States and other countries. Where data leaves the EEA, UK or Switzerland, we rely on the providers&rsquo; safeguards such as the EU Standard Contractual Clauses, the UK Addendum, and the EU–US Data Privacy Framework where they are certified.</p>
  </> },
  { id: "rights", title: "Your rights and choices", body: <>
    <p>Depending on where you live, you can ask to access, correct, export or delete your personal data, restrict or object to processing, and withdraw consent. Most of it you can view, edit and delete in the app directly; disconnect mailboxes in <Link href="/settings" className="link">Settings › Email</Link> and the extension in Settings. For anything else email <M /> — we answer within 30 days and may need to confirm it&rsquo;s you. You may also complain to your data protection authority. California residents: we do not sell or share personal information for cross-context behavioural advertising.</p>
  </> },
  { id: "storage", title: "Cookies and local storage", body: <>
    <p>We use only what the app needs to work: sign-in state kept by Firebase Authentication in your browser&rsquo;s storage, and a few preferences (for example, whether company logos are shown). No advertising or analytics cookies.</p>
  </> },
  { id: "children", title: "Children", body: <>
    <p>{LEGAL.product} is not for anyone under {LEGAL.minAge}. We don&rsquo;t knowingly collect their data; if you believe a child has an account, tell us and we will delete it.</p>
  </> },
  { id: "changes", title: "Changes to this policy", body: <>
    <p>When we change this policy we update the date above; for material changes — especially to how mailbox data is used — we tell you in the app or by email before they apply, and ask for consent again where the law requires.</p>
  </> },
  { id: "contact", title: "Contact", body: <>
    <p>{LEGAL.entity} — <M />.</p>
  </> },
];

export default function PrivacyPage() {
  return <LegalPage title="Privacy Policy" other={{ href: "/terms", label: "Terms of Service" }} sections={sections}
    intro={<p>This policy explains what {LEGAL.product} collects, why, who it&rsquo;s shared with, how long it&rsquo;s kept and the choices you have — including for any mailbox you connect. The short version: your data is used to run your job search, never sold, never used for ads, and never used to train AI.</p>} />;
}
