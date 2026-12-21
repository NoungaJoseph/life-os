import type { Metadata } from 'next';
import { LegalPage } from '../legal-page';
import { MarketingShell } from '../marketing-shell';

export const metadata: Metadata = {
  title: 'Cookie and Browser Storage Policy',
  description: 'How MY LIFE OS uses browser storage and cookies on its website.',
};

export default function CookiesPage() {
  return <MarketingShell><LegalPage title="Cookie and Browser Storage Policy" updated="December 21, 2026" intro="This page explains how MY LIFE OS uses cookies and similar browser storage on the website.">
    <section><h2>1. What we use today</h2>
      <p>The MY LIFE OS website does not currently use analytics or advertising cookies. The signed-in dashboard stores its API session in your browser's local storage so you can stay signed in between visits. This is browser storage, not a cookie, and it is required for account access.</p>
      <p>The website does not use browser storage to build advertising profiles or track you across other websites.</p>
    </section>
    <section><h2>2. How to remove stored data</h2>
      <p>You can sign out from the dashboard to remove its saved session. Clearing MY LIFE OS site data in your browser also removes the session and signs you out. You can then sign in again to create a new session.</p>
    </section>
    <section><h2>3. Third-party content</h2>
      <p>Some public pages may load images hosted by third-party image providers. When your browser loads that content, the provider may receive basic technical request information. Their own privacy and storage practices are governed by their policies.</p>
    </section>
    <section><h2>4. Changes</h2>
      <p>If we add cookies or similar storage for optional analytics or personalization, we will update this page to explain what is stored, why it is used, and how you can manage it before those features are enabled.</p>
    </section>
    <section><h2>5. Contact</h2>
      <p>Questions about browser storage or privacy? Email <a href="mailto:support@usefixam.com">support@usefixam.com</a> or call <a href="tel:+237682803006">+237 682 803 006</a>. See the <a href="/privacy">Privacy Policy</a> for more about how account information is handled.</p>
    </section>
  </LegalPage></MarketingShell>;
}
