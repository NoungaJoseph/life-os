import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '../legal-page';
import { MarketingShell } from '../marketing-shell';

export const metadata: Metadata = {
  title: 'Delete Your Account',
  description: 'How to delete your MY LIFE OS account and request deletion of associated personal data.',
};

export default function DeleteAccountPage() {
  const subject = encodeURIComponent('MY LIFE OS account deletion request');
  const body = encodeURIComponent('Please delete my MY LIFE OS account.\n\nAccount email: \nRegistered phone (optional): \n\nI understand that limited transaction records may be retained where required by law.');
  return <MarketingShell><LegalPage title="Delete your MY LIFE OS account" updated="December 17, 2026" intro="You can delete your account in the app or request deletion from this page. Deletion removes your account and associated personal records, subject to limited legal and transaction-record retention.">
    <section><h2>Option 1: Delete in the app</h2>
      <ol>
        <li>Open MY LIFE OS and sign in.</li>
        <li>Open <strong>Settings</strong>, then scroll to <strong>Your data</strong>.</li>
        <li>In the delete-account section, type <code>DELETE</code> and confirm.</li>
      </ol>
      <p>This submits an account-deletion request. If you cannot complete it in the app or receive an error, use the email option below so support can help.</p>
    </section>
    <section><h2>Option 2: Request deletion by email</h2>
      <p>If you cannot sign in or no longer have the app, send a request from the email address registered to your account. Include your account email and, optionally, the phone number on the account so we can verify the request.</p>
      <p><a className="legal-action" href={`mailto:support@usefixam.com?subject=${subject}&body=${body}`}>Email support to request account deletion <span aria-hidden="true">↗</span></a></p>
      <p>We may ask for reasonable proof that you own the account. Never send us your password, app PIN, Mobile Money PIN, or full payment credentials.</p>
    </section>
    <section><h2>What happens to your data</h2>
      <ul>
        <li>We delete your sign-in account and personal planning records, including goals, tasks, habits, journals, profile details, and device sessions.</li>
        <li>Payment, wallet, or transaction records may be retained for the period required to meet legal, accounting, fraud-prevention, or dispute-resolution obligations. Any retained records are restricted to those purposes.</li>
        <li>Information in service backups and provider logs may remain until those systems rotate it in their normal course.</li>
      </ul>
      <p>For questions about deletion or privacy, see the <Link href="/privacy">Privacy Policy</Link> or contact <a href="mailto:support@usefixam.com">support@usefixam.com</a>.</p>
    </section>
  </LegalPage></MarketingShell>;
}
