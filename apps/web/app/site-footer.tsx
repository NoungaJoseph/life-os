import Link from 'next/link';

export function SiteFooter() {
  return <footer className="site-footer redesigned-footer">
    <div className="footer-top"><div><p className="footer-kicker">A MORE INTENTIONAL WAY FORWARD</p><h2>Make room for the life<br/>you want to live.</h2></div><Link href="/signup" className="footer-start">Create your account <span aria-hidden="true">↗</span></Link></div>
    <div className="footer-main">
      <div className="footer-brand"><Link href="/" className="brand"><img className="site-logo" src="/brand-icon.png" alt="" width="34" height="34"/><span>MY LIFE <b>OS</b></span></Link><p>Bring your goals, habits, money, and growth into one place.</p><span>Made for the life you are building.</span></div>
      <div className="footer-column"><strong>Discover</strong><Link href="/how-it-works">How it works</Link><Link href="/features">Features</Link><Link href="/about">About us</Link></div>
      <div className="footer-column"><strong>Get started</strong><Link href="/signup">Create account</Link><Link href="/login">Sign in</Link><Link href="/today">Open dashboard</Link></div>
      <div className="footer-column"><strong>Legal &amp; support</strong><Link href="/privacy">Privacy policy</Link><Link href="/cookies">Cookie policy</Link><Link href="/terms">Terms of use</Link><Link href="/delete-account">Delete account</Link><Link href="/support">Contact support</Link></div>
    </div>
    <div className="footer-bottom"><small>© 2026 MY LIFE OS</small><span>Design your life. Execute your goals. Become better.</span><Link href="/">Back to home</Link></div>
  </footer>;
}
