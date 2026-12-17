import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '../legal-page';
import { MarketingShell } from '../marketing-shell';

export const metadata: Metadata = {
  title: 'Support',
  description: 'Contact MY LIFE OS support for account, privacy, and app questions.',
};

export default function SupportPage() {
  return <MarketingShell><LegalPage title="Contact support" updated="December 17, 2026" intro="We can help with account access, data requests, payments, and questions about using MY LIFE OS.">
    <section><h2>Email</h2><p><a className="legal-action" href="mailto:support@usefixam.com">support@usefixam.com <span aria-hidden="true">↗</span></a></p></section>
    <section><h2>Phone</h2><p><a href="tel:+237682803006">+237 682 803 006</a></p></section>
    <section><h2>Account and privacy requests</h2><p>To export or delete your account, use the controls under Settings in the app. If you cannot sign in, visit <Link href="/delete-account">Delete account</Link>. See our <Link href="/privacy">Privacy Policy</Link> for information about data handling.</p></section>
  </LegalPage></MarketingShell>;
}
