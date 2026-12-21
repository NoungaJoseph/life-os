import Link from 'next/link';

export function LegalPage({ title, intro, updated, children }: {
  title: string;
  intro: string;
  updated: string;
  children: React.ReactNode;
}) {
  return <article className="public-legal">
    <header className="public-legal-header">
      <p className="eyebrow"><span /> MY LIFE OS · LEGAL</p>
      <h1>{title}</h1>
      <p className="public-legal-intro">{intro}</p>
      <p className="public-legal-updated">Last updated: {updated}</p>
    </header>
    <div className="public-legal-body">{children}</div>
    <nav className="public-legal-related" aria-label="Related legal pages">
      <Link href="/privacy">Privacy policy</Link>
      <Link href="/cookies">Cookie policy</Link>
      <Link href="/terms">Terms of use</Link>
      <Link href="/delete-account">Delete account</Link>
      <Link href="/support">Support</Link>
    </nav>
  </article>;
}
