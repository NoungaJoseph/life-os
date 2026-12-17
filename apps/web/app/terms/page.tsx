import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '../legal-page';
import { MarketingShell } from '../marketing-shell';

export const metadata: Metadata = {
  title: 'Terms of Use',
  description: 'Terms for using the MY LIFE OS website and mobile application.',
};

export default function TermsPage() {
  return <MarketingShell><LegalPage title="Terms of Use" updated="December 17, 2026" intro="These terms apply when you access the MY LIFE OS website or use our mobile application and related services.">
    <section><h2>1. Eligibility and your account</h2>
      <p>You must be at least 13 years old to use MY LIFE OS. If you are under the age of legal adulthood where you live, involve a parent or guardian when required by law. Some payment and savings features may have additional age, identity, or provider requirements.</p>
      <p>Provide accurate account information, keep your login details and app PIN private, and tell us promptly if you believe someone has accessed your account. You are responsible for activity on your account except where applicable law provides otherwise.</p>
    </section>

    <section><h2>2. What the service provides</h2>
      <p>MY LIFE OS provides tools for personal planning, goals, habits, journaling, wellbeing routines, progress reports, budgeting, and optional AI assistance. The service and its features may change or be unavailable at times.</p>
    </section>

    <section><h2>3. Money, payments, and savings features</h2>
      <p>Money features display information and instructions before you confirm a transaction. Review the amount, fees, destination, provider, and any savings lock before confirming. Fees and available payment providers may change and are shown in the app at the time of the transaction.</p>
      <p>Wallet, savings, and group features are subject to the rules presented in the app and the terms of the applicable payment provider. Funds allocated to a goal or group may be restricted until the stated release conditions are met. Do not initiate a transaction unless you understand the displayed lock and release conditions. MY LIFE OS does not promise interest or investment returns and does not provide loans or investment advice.</p>
      <p>Payment processing and settlement depend on third-party providers and mobile network operators. We cannot control their systems, delays, or availability. Contact support if a transaction appears incorrect or unresolved.</p>
    </section>

    <section><h2>4. Your content and acceptable use</h2>
      <p>You retain your rights in information and content you enter. You give MY LIFE OS permission to host, process, and display it only as needed to provide, secure, and improve the features you use and as described in the <Link href="/privacy">Privacy Policy</Link>.</p>
      <p>Do not use the service unlawfully, interfere with its security, attempt to access another person’s account or data, or submit content that violates another person’s rights. Keep private information out of group spaces unless you are comfortable sharing it with group members.</p>
    </section>

    <section><h2>5. AI, wellbeing, and informational content</h2>
      <p>AI responses, insights, reminders, reports, and budgeting tools are informational and may be incomplete or inaccurate. They are not medical, mental-health, legal, tax, or licensed financial advice, and do not replace a qualified professional. You decide whether to act on suggestions.</p>
    </section>

    <section><h2>6. Third-party services</h2>
      <p>The service relies on providers for hosting, authentication, notifications, AI, and payments. Their services may have separate terms and privacy policies. We are not responsible for third-party services outside our control.</p>
    </section>

    <section><h2>7. Suspension and account deletion</h2>
      <p>You may stop using the service and request account deletion at any time through Settings or our <Link href="/delete-account">account-deletion page</Link>. We may suspend access to protect users, comply with law, or address misuse. Deleting an account does not reverse a completed payment or remove records we are required to retain.</p>
    </section>

    <section><h2>8. Disclaimers and liability</h2>
      <p>To the extent permitted by law, the service is provided on an “as available” basis. We do not guarantee uninterrupted operation or that every report, calculation, or AI response will be error-free. Nothing in these terms limits rights or remedies that cannot legally be limited in your location.</p>
    </section>

    <section><h2>9. Changes to these terms</h2>
      <p>We may update these terms as the service changes. We will post the new version here and update the date above. If a change materially affects your use, we will provide notice where appropriate. Continuing to use the service after the updated terms take effect means you accept them, subject to rights under applicable law.</p>
    </section>

    <section><h2>10. Contact</h2>
      <p>Questions about these terms? Contact <a href="mailto:support@usefixam.com">support@usefixam.com</a> or call <a href="tel:+237682803006">+237 682 803 006</a>.</p>
    </section>
  </LegalPage></MarketingShell>;
}
