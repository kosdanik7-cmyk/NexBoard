import React, { useState } from "react";
import PageShell from "@/components/home/PageShell";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp } from "lucide-react";

const sections = [
  {
    title: "1. Acceptance of Terms",
    content: `By creating a NexBoard account or accessing NexBoard in any way, you agree to be legally bound by these Terms of Service ("Terms") and our Privacy Policy. If you are accessing NexBoard on behalf of an organization, you represent that you have the authority to bind that organization to these Terms.

If you do not agree to these Terms, do not use NexBoard. We reserve the right to update these Terms at any time. When we make material changes, we will notify you by email and by posting a notice in the app at least 14 days in advance. Your continued use of NexBoard after changes take effect constitutes your acceptance.`,
  },
  {
    title: "2. Description of the Service",
    content: `NexBoard is a cloud-based collaborative canvas platform operated by Valentara Inc. The service includes:

• An infinite canvas with drawing, diagramming, and object placement tools
• Real-time multi-user collaboration with live cursors and presence indicators
• Floating document and spreadsheet objects embedded on the canvas
• Valentara AI — an AI assistant integrated directly into the canvas
• Version history, templates, asset library, and export tools
• A user dashboard for managing workspaces and collaborators

The service is provided "as is" and we may modify, add, or remove features at any time. We will provide reasonable notice of significant removals of features that users depend on.`,
  },
  {
    title: "3. Account Registration and Security",
    content: `To use NexBoard, you must create an account with a valid email address. By creating an account, you represent that:

• You are at least 13 years old (or 16 in the EEA/UK)
• The information you provide is accurate and current
• You will keep your account information updated

**Account security:** You are responsible for maintaining the security of your account credentials. You must not share your password with anyone. You are responsible for all activity that occurs under your account, whether or not you authorized it. If you believe your account has been compromised, change your password immediately and notify us at security@valentara.ca.

**One account per person:** Creating multiple accounts to circumvent plan limits, abuse free trials, or evade a suspension is prohibited.`,
  },
  {
    title: "4. Free Plan and Paid Subscriptions",
    content: `**Free Plan:** NexBoard offers a free plan with limited features as described on our Pricing page. The free plan has no time limit and does not require a credit card.

**Paid Plans:** Pro, Ultra, and Business plans are available on a monthly or annual subscription basis. Enterprise terms are contract-defined. Pricing is listed on the Pricing page and is subject to change with 30 days' notice to existing subscribers.

**Billing:** Subscriptions are billed in advance at the start of each billing period. By subscribing, you authorize Valentara to charge your payment method automatically on a recurring basis until you cancel.

**Cancellation:** You may cancel your subscription at any time. Cancellation takes effect at the end of the current billing period — you retain access to paid features until then. We do not provide prorated refunds for partial billing periods, except where required by law.

**Failed payments:** If a payment fails, we will retry the charge up to three times over 7 days. If the charge continues to fail, your account will be downgraded to the Free plan and your data will be preserved, subject to Free plan limits.

**Refunds:** If you are billed for a renewal you did not intend, contact billing@valentara.ca within 7 days and we will review your case. We generally provide refunds for accidental renewals when contacted promptly.`,
  },
  {
    title: "5. Your Content",
    content: `**Ownership:** You retain full ownership of all content you create on NexBoard — canvases, drawings, documents, spreadsheets, and any other objects. We do not claim any intellectual property rights over your content.

**License you grant us:** By using NexBoard, you grant Valentara a limited, non-exclusive, worldwide, royalty-free license to store, process, display, and transmit your content solely for the purpose of operating and providing the NexBoard service. This license is limited to what is necessary to provide the service and ends when you delete the content or close your account.

**AI and your content:** We do not use your canvas content to train, fine-tune, or evaluate AI models. See our Privacy Policy for full details.

**Responsibility:** You are solely responsible for the content you create and share on NexBoard. You represent that your content does not infringe any third-party intellectual property rights, privacy rights, or applicable laws.`,
  },
  {
    title: "6. Acceptable Use Policy",
    content: `You agree to use NexBoard only for lawful purposes and in a manner consistent with these Terms. You must not:

**Illegal or harmful content:**
• Upload, share, or transmit content that is illegal, defamatory, obscene, or that infringes intellectual property rights
• Use NexBoard to facilitate phishing, fraud, or any deceptive practice
• Upload content containing malware, viruses, or malicious code

**Platform abuse:**
• Attempt to reverse-engineer, decompile, or disassemble any part of NexBoard
• Scrape or extract data from NexBoard through automated means without written permission
• Attempt to access any other user's account or data without authorization
• Use NexBoard in a way that could damage, disable, or overburden our infrastructure
• Create or use fake accounts, or sell or transfer your account to another person

**AI misuse:**
• Use Valentara AI to generate content intended to deceive, manipulate, or harm others
• Attempt to extract, reproduce, or reverse-engineer the underlying AI model
• Use the AI to generate content that violates applicable laws

Violations of this policy may result in immediate account suspension or termination, at our discretion.`,
  },
  {
    title: "7. Intellectual Property",
    content: `**Valentara's IP:** NexBoard, the Valentara name, all logos, branding, the platform software, architecture, and all associated content created by Valentara are the intellectual property of Valentara Inc. and are protected by copyright, trademark, and other intellectual property laws.

**No implied license:** Nothing in these Terms grants you a right to use our trademarks, trade names, logos, or other brand features except as expressly stated in our Brand Guidelines (available at press@valentara.ca).

**Feedback:** If you submit ideas, suggestions, or feedback about NexBoard, you grant us a perpetual, irrevocable, royalty-free license to use that feedback for any purpose. We are not obligated to implement any feedback.

**Open source:** NexBoard incorporates open-source software components, each licensed under their respective open-source licenses. These licenses are available upon request.`,
  },
  {
    title: "8. Collaboration and Sharing",
    content: `**Workspace collaborators:** When you invite someone to your workspace, they gain the ability to view and edit your canvas. You are responsible for ensuring that collaborators use the workspace in compliance with these Terms. If a collaborator violates these Terms, your account may be held responsible.

**View-only sharing:** If you share a canvas via a public view-only link, anyone with that link can view the canvas without logging in. Content shared this way is your responsibility. You can revoke public links at any time.

**Data visibility:** Your email address is never shared with other users or collaborators. Only your display name and cursor are visible to others on the canvas.`,
  },
  {
    title: "9. Disclaimers and Limitation of Liability",
    content: `**As-is disclaimer:** NexBoard is provided "as is" and "as available" without warranties of any kind, express or implied, including but not limited to warranties of merchantability, fitness for a particular purpose, or non-infringement. We do not guarantee that the service will be uninterrupted, error-free, or free from viruses or other harmful code.

**Data loss:** While we implement robust data protection measures, we cannot guarantee against all data loss. We strongly recommend exporting important canvases periodically as a backup.

**Limitation of liability:** To the maximum extent permitted by applicable law, Valentara's total liability for any claims arising from your use of NexBoard shall not exceed the total amount you paid us in the 12 months preceding the claim. Valentara shall not be liable for any indirect, incidental, consequential, special, or punitive damages, including loss of profits, data, or business opportunities, even if we have been advised of the possibility of such damages.

**Consumer rights:** Nothing in these Terms excludes or limits any statutory rights you may have as a consumer under applicable law that cannot be contractually waived.`,
  },
  {
    title: "10. Termination",
    content: `**Your right to terminate:** You may close your account at any time by contacting support@valentara.ca or through account settings. Upon closure, your data will be deleted within 30 days as described in our Privacy Policy.

**Our right to terminate:** We reserve the right to suspend or terminate your account, with or without notice, for:
• Violation of these Terms or our Acceptable Use Policy
• Fraudulent, abusive, or illegal activity
• Non-payment of subscription fees
• Conduct that we reasonably believe causes harm to other users or to Valentara

When possible, we will give you notice of pending termination and an opportunity to remedy the issue before taking action.

**Effect of termination:** Upon termination, your right to use NexBoard ceases immediately. Sections of these Terms that by their nature should survive termination — including intellectual property provisions, disclaimers, and limitation of liability — will continue to apply.`,
  },
  {
    title: "11. Governing Law and Disputes",
    content: `These Terms are governed by and construed in accordance with the laws of the Province of Ontario, Canada, without regard to conflict of law principles.

**Informal resolution first:** Before initiating any formal legal proceedings, you agree to contact us at legal@valentara.ca and give us 30 days to attempt to resolve the dispute informally. Most issues can be resolved quickly through direct communication.

**Jurisdiction:** If informal resolution fails, any legal proceedings must be brought in the courts of Ontario, Canada. Both parties consent to the exclusive jurisdiction and venue of those courts.

**Class action waiver:** To the extent permitted by applicable law, you agree to resolve disputes with Valentara on an individual basis and not as a plaintiff or class member in any class or representative action.

**Time limit:** Any claim arising from your use of NexBoard must be brought within one year of the date the claim arose, except where a longer period is required by applicable law.`,
  },
  {
    title: "12. Miscellaneous",
    content: `**Entire agreement:** These Terms, together with the Privacy Policy and Cookie Policy, constitute the entire agreement between you and Valentara regarding NexBoard and supersede all prior agreements.

**Severability:** If any provision of these Terms is found to be unenforceable, that provision will be modified to the minimum extent necessary to make it enforceable, and the remaining provisions will continue in full force.

**No waiver:** Our failure to enforce any right or provision of these Terms does not constitute a waiver of that right or provision.

**Assignment:** We may assign our rights and obligations under these Terms to a successor entity in connection with a merger, acquisition, or sale of assets. You may not assign your rights without our written consent.

**Contact:**
legal@valentara.ca
Valentara Inc. — Remote, Canada`,
  },
];

export default function TermsOfService() {
  const [openIdx, setOpenIdx] = useState(null);

  return (
    <PageShell>
      <section className="py-16 px-6 bg-gray-50 border-b border-gray-100">
        <div className="max-w-3xl mx-auto">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-4xl font-extrabold text-gray-900 mb-2">Terms of Service</h1>
              <p className="text-gray-400 text-sm">Last updated: March 1, 2026 · Valentara Inc.</p>
            </div>
            <a href="mailto:legal@valentara.ca" className="text-sm text-purple-600 font-semibold hover:underline">legal@valentara.ca</a>
          </div>

          <div className="mt-5 bg-blue-50 border border-blue-100 rounded-2xl p-5 text-sm text-blue-900 leading-relaxed">
            <strong>Plain English summary:</strong> These Terms govern your use of NexBoard. You own your content.
            We don't sell your data. You can cancel anytime. Don't use NexBoard for illegal purposes.
            Questions? Email legal@valentara.ca.
          </div>
        </div>
      </section>

      <section className="py-14 px-6">
        <div className="max-w-3xl mx-auto">
          <p className="text-gray-500 text-sm leading-relaxed mb-8">
            Please read these Terms of Service carefully. They form a legally binding agreement between you and Valentara Inc.
            governing your access to and use of NexBoard. By using NexBoard, you confirm that you have read, understood, and agree to these Terms.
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
              <Link to="/PrivacyPolicy" className="text-sm text-purple-600 hover:underline font-medium">Privacy Policy</Link>
              <span className="text-gray-300">·</span>
              <Link to="/CookiePolicy" className="text-sm text-purple-600 hover:underline font-medium">Cookie Policy</Link>
              <span className="text-gray-300">·</span>
              <a href="mailto:legal@valentara.ca" className="text-sm text-purple-600 hover:underline font-medium">Legal Contact</a>
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
