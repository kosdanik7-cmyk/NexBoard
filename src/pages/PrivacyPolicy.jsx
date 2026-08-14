import React, { useState } from "react";
import PageShell from "@/components/home/PageShell";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp } from "lucide-react";

const sections = [
  {
    title: "1. Who We Are and How to Contact Us",
    content: `Valentara Inc. ("Valentara," "we," "us," or "our") operates NexBoard, accessible at www.nexboard.ca. We are a company incorporated in Canada.

For privacy-related questions, requests, or concerns, contact us at:
• Email: privacy@valentara.ca
• General inquiries: hello@valentara.ca

We aim to respond to all privacy-related requests within 10 business days.`,
  },
  {
    title: "2. What Information We Collect",
    content: `We collect information in two ways: information you provide to us directly, and information collected automatically as you use the platform.

**Information you provide:**
• Account registration data: your name, email address, and password (stored as a one-way hash — we never store your plain-text password)
• Profile information: display name, profile photo, profile color preference
• Workspace content: everything you create on NexBoard canvases — sticky notes, drawings, documents, spreadsheets, images, videos, and any other objects
• Payment information: when subscribing to a paid plan, your payment details are entered directly into Stripe's secure form. We never see or store your full card number. We store only a billing email and the last four digits of your card for display purposes.
• Support communications: messages, emails, and attachments you send us

**Information collected automatically:**
• Log data: IP address, browser type and version, operating system, pages visited, time and date of access, and referring URLs
• Device information: screen resolution, hardware identifiers (for analytics only)
• Usage data: content-free events such as feature names, object categories, save results, upload categories and timings. We do not send canvas text, filenames, document contents, prompts, or file contents to analytics providers.
• Cookies and similar technologies: described in detail in our Cookie Policy`,
  },
  {
    title: "3. How We Use Your Information",
    content: `We use the information we collect strictly to operate and improve NexBoard. Specifically:

**Service delivery:**
• Authenticate you and maintain your session
• Store, sync, and display your canvas data to you and your collaborators
• Process subscription payments through Stripe
• Send transactional emails: account confirmation, password resets, billing receipts, and subscription change confirmations

**Product improvement:**
• Analyse aggregate, content-free usage patterns to understand which features are most useful
• Identify and fix bugs and performance issues
• Plan the product roadmap based on real usage data

**Communication:**
• Respond to support tickets and help center inquiries
• Send product update emails if you have opted in (you can unsubscribe at any time)
• Send critical account notices (these cannot be opted out of as they are necessary for account operation)

We do not use your data for advertising, and we do not build advertising profiles. We do not sell your data.`,
  },
  {
    title: "4. Valentara AI and Your Canvas Content",
    content: `This is important, and we want to be completely clear about it.

**Your canvas content is NOT used to train AI models.**
When you use Valentara AI, your canvas content is sent to the AI inference layer only to generate a response to your specific request. It is processed in memory and not stored beyond the current session for AI purposes.

We do not use any user-generated canvas content — sticky notes, drawings, documents, chat history, or anything else on your canvases — to fine-tune, train, retrain, or evaluate any AI model, whether our own or third-party.

**What does happen:**
Valentara AI reads the current state of your canvas within a session to provide context-aware responses. This data is transmitted to our AI processing layer over encrypted connections and is not retained after the session ends.

If you send messages in the Valentara AI chat panel, those messages (and the AI's responses) are stored as part of your canvas history so you can review them later. This storage is under your control — you can delete AI chat history at any time from within the canvas settings.`,
  },
  {
    title: "5. Legal Basis for Processing (GDPR)",
    content: `If you are located in the European Economic Area (EEA) or the United Kingdom, we process your personal data under the following legal bases as defined in the General Data Protection Regulation (GDPR):

• **Contractual necessity:** We process account data, canvas content, and payment information because it is necessary to provide the NexBoard service you have signed up for.
• **Legitimate interests:** We process essential service logs and first-party operational events based on our legitimate interest in reliability, security, and abuse prevention, provided this does not override your fundamental rights.
• **Legal obligation:** We may process and retain certain data where required by applicable law (e.g., financial records for tax compliance).
• **Consent:** Google Analytics 4, Vercel Web Analytics, Vercel Speed Insights, and optional marketing emails are enabled only with your explicit consent. You can withdraw analytics consent through Cookie settings and email consent through any unsubscribe link.`,
  },
  {
    title: "6. How We Share Your Information",
    content: `We share your personal information only in the following circumstances:

**With service providers:**
We use a limited number of trusted third-party providers to operate NexBoard. These include Supabase (database, authentication, and file storage), Vercel (hosting, optional Web Analytics, and optional Speed Insights), Google Analytics 4 (optional public-site analytics), and Stripe (payment processing). Optional analytics loads only after consent. All service providers are restricted to providing their contracted services.

**With your collaborators:**
When you join a shared workspace, authorized collaborators can see your profile name, profile image or initials, chosen presence color, current presence state, cursor position while active, and account email where the member interface identifies participants. Public guests do not receive access to your private account profile.

**For legal reasons:**
We may disclose personal information if required to do so by law, or if we believe in good faith that such disclosure is necessary to comply with a legal obligation, protect the rights or safety of Valentara or others, or enforce our Terms of Service.

**Business transfers:**
If Valentara is acquired, merges with another company, or sells its assets, user data may be transferred as part of that transaction. We will notify users via email and a prominent notice on our website at least 30 days before any such transfer, and you will have the right to delete your account before the transfer takes effect.

**We never:**
• Sell your personal data to third parties
• Share your canvas content with advertisers
• Allow third parties to use your data for their own marketing purposes`,
  },
  {
    title: "7. Data Retention",
    content: `We retain your personal data for as long as your account is active, or as long as necessary to provide you with the service.

**Account data:** Retained for the lifetime of your account, plus 30 days after deletion (to allow for recovery in case of accidental deletion).

**Canvas and workspace content:** Retained as long as your account is active. When you delete a canvas or workspace, it is permanently deleted from our systems within 30 days. Version history snapshots are deleted at the same time.

**Billing records:** Retained for 7 years from the date of each transaction to comply with applicable Canadian tax and financial record-keeping requirements. This is a legal obligation we cannot waive.

**Support communications:** Retained for 2 years from the date of the last interaction, then deleted.

**Usage analytics:** Optional third-party analytics follows the retention settings in those provider dashboards. First-party operational events can initially be associated with an account, workspace, or project to verify access and diagnose reliability, but contain no canvas or file content. Product reporting uses private aggregate views. Raw operational events are deleted or de-identified after 90 days unless a longer period is required for security investigation.

**After account deletion:** We delete all personal data within 30 days, with the exception of billing records as noted above and any data we are legally required to retain.`,
  },
  {
    title: "8. Your Rights",
    content: `Depending on your location, you have the following rights regarding your personal data:

**Right of access:** You can request a copy of all personal data we hold about you. We will provide this in a structured, machine-readable format (JSON) within 30 days of your request.

**Right to rectification:** If any of your personal data is inaccurate or incomplete, you can request that we correct it. Most profile data can be edited directly in your NexBoard account settings.

**Right to erasure ("right to be forgotten"):** You can request that we delete all your personal data. We will do so within 30 days, subject to legal retention obligations (billing records). Note that deleting your account also deletes all your workspaces permanently.

**Right to data portability:** You can request a complete export of your canvas data and account information in JSON format.

**Right to object or restrict processing:** You can object to or request restriction of processing based on legitimate interests. We will honor such requests unless we have compelling legitimate grounds that override your interests.

**Right to withdraw consent:** For any processing based on consent (including optional analytics and marketing emails), you can withdraw at any time without affecting the lawfulness of prior processing.

To exercise any of these rights, email privacy@valentara.ca. We will verify your identity before processing any request. There is no fee for reasonable requests.`,
  },
  {
    title: "9. Data Security",
    content: `We take data security seriously and implement industry-standard and best-practice controls, including:

• All data transmitted between your browser and our servers is encrypted using TLS 1.3
• All data stored at rest (databases, file storage, backups) is encrypted using AES-256
• Passwords are hashed using bcrypt with a high work factor — we cannot recover your password
• Access to production systems requires multi-factor authentication and is logged
• Access to user data is granted on a strict need-to-know basis and reviewed regularly
• We conduct regular security reviews of our codebase and infrastructure
• Third-party penetration tests are performed periodically

**What to do if you believe your account has been compromised:**
Change your password immediately via account settings, then email security@valentara.ca. We will investigate and respond within 24 hours.

No system is 100% secure. In the event of a data breach that affects your personal data, we will notify you by email within 72 hours of becoming aware of it, as required by applicable law.`,
  },
  {
    title: "10. International Data Transfers",
    content: `Valentara is based in Canada. If you are accessing NexBoard from the European Economic Area (EEA), United Kingdom, or other regions with data transfer restrictions, please be aware that your data may be transferred to and processed in Canada or other countries where our service providers operate.

Canada has been recognized by the European Commission as providing an adequate level of protection for personal data (under PIPEDA). For transfers to other countries, we rely on Standard Contractual Clauses (SCCs) or other appropriate safeguards.

Our cloud infrastructure providers operate data centers in Canada and the United States. We take steps to ensure that our providers maintain appropriate security controls regardless of where data is processed.`,
  },
  {
    title: "11. Children's Privacy",
    content: `NexBoard is not intended for or directed to children under 13 years of age (or under 16 in the EEA/UK). We do not knowingly collect personal information from anyone under these ages.

If you are a parent or guardian and believe your child has provided us with personal information, please contact us at privacy@valentara.ca immediately. We will delete the information within 5 business days.

If you are under 13 (or 16 in the EEA/UK), please do not use NexBoard and do not submit any personal information to us.`,
  },
  {
    title: "12. Changes to This Policy",
    content: `We may update this Privacy Policy from time to time as our practices evolve or as required by law. When we make material changes, we will:

• Send an email notification to all registered users at least 14 days before the changes take effect
• Post a prominent banner on the NexBoard app for the 14-day notice period
• Update the "Last updated" date at the top of this page
• Maintain a changelog of Privacy Policy updates, available at privacy@valentara.ca

Changes that are legally required or that reduce your rights will include a 30-day notice period. Your continued use of NexBoard after changes take effect constitutes acceptance of the updated policy. If you do not agree with the changes, you may close your account before they take effect.`,
  },
];

export default function PrivacyPolicy() {
  const [openIdx, setOpenIdx] = useState(null);

  return (
    <PageShell>
      <section className="py-16 px-6 bg-gray-50 border-b border-gray-100">
        <div className="max-w-3xl mx-auto">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-4xl font-extrabold text-gray-900 mb-2">Privacy Policy</h1>
              <p className="text-gray-400 text-sm">Last updated: August 8, 2026 · Valentara Inc.</p>
            </div>
            <a href="mailto:privacy@valentara.ca" className="text-sm text-purple-600 font-semibold hover:underline">privacy@valentara.ca</a>
          </div>

          <div className="mt-5 bg-purple-50 border border-purple-100 rounded-2xl p-5 text-sm text-purple-900 leading-relaxed">
            <strong>Summary:</strong> We collect only what we need to run NexBoard. We do not sell your data.
            We do not use your canvas content to train AI. You can request, export, or delete your data at any time.
            Questions? Email privacy@valentara.ca.
          </div>
        </div>
      </section>

      <section className="py-14 px-6">
        <div className="max-w-3xl mx-auto">
          <p className="text-gray-500 text-sm leading-relaxed mb-8">
            This Privacy Policy describes how Valentara Inc. collects, uses, stores, and protects your personal information
            when you use NexBoard and related services. It applies to all users worldwide. Supplementary disclosures for
            users in the EEA/UK (GDPR) and Canada (PIPEDA) are included where relevant.
          </p>

          <div className="space-y-3">
            {sections.map((s, i) => (
              <div key={i} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm">
                <button
                  onClick={() => setOpenIdx(openIdx === i ? null : i)}
                  className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-gray-50 transition-colors">
                  <span className="font-semibold text-gray-900 text-sm pr-4">{s.title}</span>
                  {openIdx === i
                    ? <ChevronUp className="w-4 h-4 text-gray-400 shrink-0" />
                    : <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />}
                </button>
                {openIdx === i && (
                  <div className="px-6 pb-6 border-t border-gray-50 pt-4">
                    {s.content.split("\n\n").map((para, j) => {
                      const parts = para.split(/(\*\*.*?\*\*)/g).map((p, k) =>
                        p.startsWith("**") ? <strong key={k}>{p.replace(/\*\*/g, "")}</strong> : p
                      );
                      return <p key={j} className="text-sm text-gray-600 leading-relaxed mb-3 whitespace-pre-line">{parts}</p>;
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mt-10 bg-gray-50 rounded-2xl p-6 border border-gray-100">
            <h2 className="font-bold text-gray-900 mb-2 text-sm">Related Policies</h2>
            <div className="flex flex-wrap gap-3">
              <Link to="/TermsOfService" className="text-sm text-purple-600 hover:underline font-medium">Terms of Service</Link>
              <span className="text-gray-300">·</span>
              <Link to="/CookiePolicy" className="text-sm text-purple-600 hover:underline font-medium">Cookie Policy</Link>
              <span className="text-gray-300">·</span>
              <a href="mailto:privacy@valentara.ca" className="text-sm text-purple-600 hover:underline font-medium">Contact Privacy Team</a>
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
