import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '../legal-page';
import { MarketingShell } from '../marketing-shell';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'Learn what MY LIFE OS collects, how it is used, and how to access, export, or delete your account data.',
};

export default function PrivacyPage() {
  return <MarketingShell><LegalPage title="Privacy Policy" updated="December 17, 2026" intro="This policy explains how MY LIFE OS collects, uses, shares, and protects information when you use our mobile apps and website.">
    <p className="legal-callout">You can <Link href="/delete-account">request account deletion</Link> at any time. The app also includes account deletion under Settings.</p>
    <p>For details about browser storage and cookies, see our <Link href="/cookies">Cookie and Browser Storage Policy</Link>.</p>

    <section id="who-we-are"><h2>1. Who we are and how to contact us</h2>
      <p>MY LIFE OS is the name of the service. For privacy questions or requests, contact our support team at <a href="mailto:support@usefixam.com">support@usefixam.com</a> or call <a href="tel:+237682803006">+237 682 803 006</a>.</p>
    </section>

    <section id="information"><h2>2. Information we collect</h2>
      <ul>
        <li><strong>Account and profile details:</strong> email address, name, phone number if provided, account identifier, language, time zone, currency, and profile preferences. Authentication is provided by Supabase.</li>
        <li><strong>Information you enter:</strong> goals, tasks, habits, schedules, journal entries, mood check-ins, life-area notes, meal and workout records, reading notes, reminders, and other planning information you choose to save.</li>
        <li><strong>Money and payment records:</strong> budgets, income and expenses, debts, wallet and savings ledger entries, Mobile Money phone number, amount, provider, transaction references, and payment status when you use money features. MY LIFE OS does not collect or store your Mobile Money account password or PIN.</li>
        <li><strong>Device and security information:</strong> device identifier, device name, platform, authentication session information, and push-notification token. Your app PIN is stored as a hash, not as readable digits.</li>
        <li><strong>Optional Android Screen Time information:</strong> if you enable the feature and grant Android Usage Access, the app reads app identifiers and foreground-use durations to calculate daily minutes and apply limits. If enabled, selected app identifiers, labels, limits, and usage totals may be synced to your account. The accessibility service detects foreground app changes for the blocking feature; it does not read screen text, messages, or passwords.</li>
        <li><strong>Technical and diagnostic information:</strong> request time, app and browser version, and service logs needed to operate, secure, and troubleshoot the service. Hosting and infrastructure providers may process network details such as IP address.</li>
      </ul>
    </section>

    <section id="use"><h2>3. How we use information</h2>
      <p>We use information to provide your account and personal planning tools; save and display your records; calculate progress and reports; operate wallet, savings, and payment features you request; send reminders you enable; secure accounts and devices; prevent abuse; answer support requests; and meet legal obligations.</p>
      <p>We do not sell personal information or use third-party advertising SDKs to target ads.</p>
    </section>

    <section id="ai"><h2>4. Optional AI features</h2>
      <p>If the AI coach is enabled and you use an AI feature, relevant information is sent from our server to Groq to generate a response. A coaching request may include your prompt and a summary such as your display name, goal and habit titles, progress, task totals, and life-balance scores. Goal breakdown sends the goal details you provide. Journal text and mood are sent only when you choose the AI reflection feature for that entry. Do not include information you do not want processed by the AI provider. AI features may be unavailable, and you can use the app without them.</p>
    </section>

    <section id="sharing"><h2>5. When information is shared</h2>
      <p>We share only what is needed to operate features you use:</p>
      <ul>
        <li><strong>Supabase</strong> provides authentication and database services.</li>
        <li><strong>Render</strong> hosts the API that serves the app.</li>
        <li><strong>Groq</strong> processes prompts and selected context when you use enabled AI features.</li>
        <li><strong>Expo</strong> delivers push notifications to devices where notifications are enabled.</li>
        <li><strong>Payment and Mobile Money providers</strong> receive the transaction details needed to process or reconcile a payment you initiate. The providers available depend on the configuration shown in the app.</li>
      </ul>
      <p>When you join a group or family savings feature, other members may see your membership and contribution information according to the feature’s settings. We may also disclose information if required by law, to protect users or the service, or to handle a dispute.</p>
    </section>

    <section id="storage"><h2>6. Storage, security, and international processing</h2>
      <p>Account information is stored with our service providers. We use authentication, access controls, row-level database policies for app records, encrypted connections, and hashed PINs to help protect information. No online service can guarantee absolute security.</p>
      <p>Our providers may process information in countries other than yours. Their systems may be subject to the laws of those locations.</p>
    </section>

    <section id="retention"><h2>7. Retention and deletion</h2>
      <p>We keep account information while your account is active. You can export your data from Settings and request account deletion in the app or through our <Link href="/delete-account">account-deletion page</Link>. We delete account data when the request is verified and completed, except for limited transaction, security, dispute, or accounting records that must or may be retained under applicable law or payment-provider requirements. Retained records are kept only for the period needed for those purposes and then deleted or de-identified.</p>
      <p>Some information may remain temporarily in encrypted backups or provider logs until their normal rotation. If we must retain specific information after deletion, we restrict its use to the applicable purpose.</p>
    </section>

    <section id="choices"><h2>8. Your choices and rights</h2>
      <p>You can edit profile details, turn off notifications, avoid optional AI features, and decline optional Android permissions. You may request access, correction, export, or deletion by contacting support. Rights available to you depend on the laws where you live. We may need to verify your identity before completing a request.</p>
    </section>

    <section id="children"><h2>9. Age and children</h2>
      <p>MY LIFE OS is intended for people aged 13 and older. We do not knowingly collect personal information from children under 13. If you believe a child under 13 has provided information, contact us so we can review and remove it. Users under the age of legal adulthood should involve a parent or guardian where required by local law; payment features may have additional age and provider requirements.</p>
    </section>

    <section id="changes"><h2>10. Changes to this policy</h2>
      <p>We may update this policy when the service or applicable requirements change. We will update the date above and provide additional notice in the app or on the website when appropriate.</p>
    </section>
  </LegalPage></MarketingShell>;
}
