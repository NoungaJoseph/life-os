'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '../lib/supabase';

const LINKS = [['/today', 'Today'], ['/goals', 'Goals'], ['/finance', 'Finance']] as const;

export function Nav() {
  const path = usePathname();
  const router = useRouter();
  if (path === '/' || path === '/about' || path === '/how-it-works' || path === '/features' || path === '/login' || path === '/signup') return null;
  return (
    <header className="app-header"><div className="app-header-inner"><Link href="/today" className="app-logo"><img src="/brand-icon.png" alt="" width="36" height="36"/><span>MY LIFE <b>OS</b></span></Link><nav className="app-navigation" aria-label="Dashboard navigation">{LINKS.map(([href,label])=><Link key={href} href={href} className={path===href?'active':''} aria-current={path===href?'page':undefined}>{label}</Link>)}</nav><div className="app-header-actions"><Link href="/" className="app-site-link">Website</Link><button type="button" onClick={async()=>{await supabase.auth.signOut();router.replace('/login')}}>Sign out</button></div></div></header>
  );
}
