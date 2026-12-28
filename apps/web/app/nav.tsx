'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from '../lib/api';

const LINKS = [['/today', 'Today'], ['/goals', 'Goals'], ['/planner', 'Planner'], ['/finance', 'Finance'], ['/transformation', 'Change'], ['/workspace', 'Workspace']] as const;
const DASHBOARD_PATHS = new Set<string>(LINKS.map(([href]) => href));

export function Nav() {
  const path = usePathname();
  const router = useRouter();
  if (!DASHBOARD_PATHS.has(path)) return null;
  return (
    <header className="app-header"><div className="app-header-inner"><Link href="/today" className="app-logo"><img src="/brand-icon.png" alt="" width="36" height="36"/><span>MY LIFE <b>OS</b></span></Link><nav className="app-navigation" aria-label="Dashboard navigation">{LINKS.map(([href,label])=><Link key={href} href={href} className={path===href?'active':''} aria-current={path===href?'page':undefined}>{label}</Link>)}</nav><div className="app-header-actions"><Link href="/" className="app-site-link">Website</Link><button type="button" onClick={async()=>{await signOut();router.replace('/login')}}>Sign out</button></div></div></header>
  );
}
