'use client';

import Link from 'next/link';
import { useState } from 'react';
import { SiteFooter } from './site-footer';

export function MarketingShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <main className="landing inner-site">
    <header className="marketing-nav"><Link href="/" className="brand"><img className="site-logo" src="/brand-icon.png" alt="" width="34" height="34"/><span>MY LIFE <b>OS</b></span></Link><button className="menu-toggle" type="button" onClick={()=>setOpen(!open)} aria-label="Toggle navigation" aria-expanded={open} aria-controls="inner-links"><span/><span/></button><nav id="inner-links" className={open?'nav-links open':'nav-links'} aria-label="Site navigation"><Link href="/how-it-works">How it works</Link><Link href="/features">Features</Link><Link href="/about">About</Link><Link className="nav-login" href="/login">Sign in</Link><Link className="nav-cta" href="/signup">Get started</Link></nav></header>
    {children}
    <SiteFooter />
  </main>;
}
