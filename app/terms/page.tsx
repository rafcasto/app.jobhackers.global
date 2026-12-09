import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { type LegalSection } from "@/components/legal/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: `Terms of Service — ${LEGAL.product}`, description: `The terms for using ${LEGAL.product}.` };

const M = () => <a href={`mailto:${LEGAL.contactEmail}`} className="link">{LEGAL.contactEmail}</a>;

const sections: LegalSection[] = [
  { id: "agreement", title: "The agreement", body: <>
    <p>These terms are an agreement between you and <strong>{LEGAL.entity}</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;) for using {LEGAL.product} at {LEGAL.site}, its browser extension and related services (the &ldquo;Service&rdquo;). By creating an account or using the Service you accept them and our <Link href="/privacy" className="link">Privacy Policy</Link>. If you don&rsquo;t agree, don&rsquo;t use the Service.</p>
  </> },
  { id: "service", title: "What the Service is", body: <>
    <p>{LEGAL.product} helps you run a job search: it finds and scores roles, tracks applications and follow-ups, and uses AI to help you write CVs, cover letters and messages. It is a tool — <strong>you decide</strong>. It never applies to a job, changes an application&rsquo;s status or sends a message unless you tell it to. We may add, change or remove features over time.</p>
  </> },
  { id: "eligibility", title: "Eligibility and accounts", body: <>
    <ul>
      <li>You must be at least {LEGAL.minAge} and able to form a binding contract. Access may depend on membership of the JobHackers Global community.</li>
      <li>Give accurate account details and keep your password and devices secure. You&rsquo;re responsible for what happens under your account; tell us at once at <M /> if you suspect misuse.</li>
      <li>One person per account. Don&rsquo;t share it or let others use it.</li>
    </ul>
  </> },
  { id: "content", title: "Your content", body: <>
    <p>Your CV, profile, documents, notes, contacts and messages remain yours. You give us a limited licence to host, copy, process and transmit them — including to the service providers named in the Privacy Policy, such as our AI provider — only to operate and improve the Service for you, and to keep it secure. This ends when you delete the content or your account, except for backups we keep for a short period and copies the law requires us to keep.</p>
    <p>You confirm you have the right to upload what you upload, and that it is accurate as far as you know. Don&rsquo;t put other people&rsquo;s personal data in the Service beyond what a job search reasonably needs (for example, a recruiter&rsquo;s name and work email), and handle it lawfully.</p>
  </> },
  { id: "email", title: "Connected mailboxes and sending email", body: <>
    <p>If you connect Gmail, Outlook or another mailbox, you authorise us to send the messages you choose to send and to read your mail as described in the Privacy Policy. You can disconnect at any time.</p>
    <ul>
      <li>Every message sent from your mailbox is <strong>your message</strong>: you choose the recipient and approve the text. You are responsible for it and for complying with the law that applies to it, including anti-spam rules (such as CAN-SPAM, CASL, GDPR/PECR) and your mail provider&rsquo;s terms.</li>
      <li>Use it for genuine, individual job-search correspondence. <strong>No</strong> bulk or unsolicited mail, marketing campaigns, purchased or scraped lists, phishing, harassment, impersonation, or anything deceptive.</li>
      <li>Use an app password, not your main password, for IMAP/SMTP, and keep it to yourself.</li>
      <li>Your mail provider may limit or suspend sending; we&rsquo;re not responsible for its decisions or for mail that isn&rsquo;t delivered, is delayed, or is filtered as spam.</li>
    </ul>
  </> },
  { id: "ai", title: "AI-generated content", body: <>
    <p>AI output — scores, evaluations, research, CVs, letters, drafts and classifications — can be incomplete, outdated or wrong, and may resemble output given to others. Review and edit it before you use it, and don&rsquo;t present things as facts about yourself that aren&rsquo;t true. The Service does not give legal, immigration, tax, financial or career-guarantee advice; checks such as visa-sponsor lookups use public records that may be out of date — confirm with the employer or an adviser. We don&rsquo;t guarantee interviews, offers or any outcome.</p>
  </> },
  { id: "acceptable", title: "Acceptable use", body: <>
    <p>Don&rsquo;t:</p>
    <ul>
      <li>break the law, infringe others&rsquo; rights, or upload malware;</li>
      <li>misrepresent your identity, qualifications or work history to employers through the Service;</li>
      <li>try to access other members&rsquo; data, probe or bypass security or usage limits, or overload the Service;</li>
      <li>scrape, copy or resell the Service, or use it to build a competing product or train AI models;</li>
      <li>use the extension or scanners against sites in ways their owners prohibit, or to collect personal data at scale;</li>
      <li>use the Service to send spam or for anything in the &ldquo;Connected mailboxes&rdquo; prohibitions.</li>
    </ul>
    <p>We may set reasonable usage limits (for example on AI requests) to keep the Service fair and affordable.</p>
  </> },
  { id: "third", title: "Third-party sites and services", body: <>
    <p>The Service reads public job boards and careers pages, links to other sites, and relies on providers such as Google, Microsoft, Anthropic, Firebase and Vercel. We don&rsquo;t control them and aren&rsquo;t responsible for their content, availability or practices. Postings may be inaccurate, closed or fraudulent — be careful with anyone asking for money or sensitive details.</p>
  </> },
  { id: "ours", title: "Our rights", body: <>
    <p>The Service — software, design, text and trademarks, apart from your content and open-source components under their own licences — belongs to us or our licensors. We give you a personal, non-exclusive, non-transferable, revocable right to use it under these terms. Feedback you send us may be used freely, without obligation to you.</p>
  </> },
  { id: "fees", title: "Fees", body: <>
    <p>The Service is currently provided as part of JobHackers Global membership; any fees are set by your membership terms. If we introduce separate paid plans, we&rsquo;ll show the price and terms before you are charged anything.</p>
  </> },
  { id: "termination", title: "Suspension and ending", body: <>
    <p>You can stop using the Service at any time and ask us to delete your account at <M />. We may suspend or end your access if you breach these terms, create risk or legal exposure for us or others, your membership ends, or we stop offering the Service — with notice where reasonable. When an account ends, we delete its data as the Privacy Policy describes. Sections that by their nature should survive (your content licence for backups, disclaimers, liability, disputes) do.</p>
  </> },
  { id: "disclaimer", title: "Disclaimers", body: <>
    <p>The Service is provided <strong>&ldquo;as is&rdquo; and &ldquo;as available&rdquo;</strong>. To the extent the law allows, we disclaim all warranties, express or implied, including merchantability, fitness for a particular purpose, accuracy and non-infringement, and we don&rsquo;t promise it will be uninterrupted, error-free or that data will never be lost — keep your own copies of anything important.</p>
  </> },
  { id: "liability", title: "Limitation of liability", body: <>
    <p>To the extent the law allows, we are not liable for indirect, incidental, special, consequential or punitive damages, or for lost opportunities, employment, income, profits or data, arising from the Service. Our total liability for all claims about the Service is limited to the greater of the amount you paid us for the Service in the 12 months before the claim and 100 US dollars. Nothing in these terms limits liability that cannot be limited by law, such as for fraud, or for death or personal injury caused by negligence, or your statutory rights as a consumer.</p>
  </> },
  { id: "indemnity", title: "Indemnity", body: <>
    <p>You agree to cover our reasonable losses and costs from third-party claims arising from your content, the messages you send through the Service, or your breach of these terms or the law — except where we caused them.</p>
  </> },
  { id: "law", title: "Governing law and disputes", body: <>
    <p>{LEGAL.governingLaw
      ? <>These terms are governed by the laws of {LEGAL.governingLaw}, and its courts have jurisdiction, without depriving consumers of the protection of the mandatory laws and courts of the country where they live.</>
      : <>These terms are governed by the laws of the country where {LEGAL.entity} is established, and its courts have jurisdiction, without depriving consumers of the protection of the mandatory laws and courts of the country where they live.</>}
      {" "}Before going to court, please email <M /> so we can try to resolve it informally within 30 days.</p>
  </> },
  { id: "changes", title: "Changes to these terms", body: <>
    <p>We may update these terms. We&rsquo;ll change the date above and, for material changes, tell you in the app or by email at least 14 days before they apply. Continuing to use the Service after that means you accept them; if you don&rsquo;t, stop using it and you can ask us to delete your account.</p>
  </> },
  { id: "general", title: "General", body: <>
    <p>These terms and the Privacy Policy are the whole agreement about the Service. If a part is unenforceable, the rest stays in force. Not enforcing a right isn&rsquo;t a waiver. You may not transfer these terms; we may transfer them to a successor of the Service. Notices to us: <M />.</p>
  </> },
];

export default function TermsPage() {
  return <LegalPage title="Terms of Service" other={{ href: "/privacy", label: "Privacy Policy" }} sections={sections}
    intro={<p>Plain terms for using {LEGAL.product}. The short version: your data and messages are yours, you decide every application and message, AI output needs your review, and don&rsquo;t use it to spam anyone.</p>} />;
}
