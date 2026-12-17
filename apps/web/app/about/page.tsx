import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingShell } from '../marketing-shell';

export const metadata: Metadata = { title: 'About', description: 'Learn why MY LIFE OS brings goals, habits, money, focus, and reflection into one personal system.' };

export default function AboutPage() { return <MarketingShell>
  <section className="inner-hero"><div className="inner-hero-copy"><p className="eyebrow">ABOUT MY LIFE OS</p><h1>A place for the life<br/><em>behind the plans.</em></h1><p>Most days ask us to manage a lot at once. Work, health, relationships, money, and personal growth all need attention. MY LIFE OS brings those pieces into one thoughtful space.</p></div><img src="https://images.pexels.com/photos/9159647/pexels-photo-9159647.jpeg?auto=compress&cs=tinysrgb&w=1400" alt="Woman reflecting over her plans at a desk"/></section>
  <section className="inner-statement"><p>OUR POINT OF VIEW</p><h2>A good plan should help you live your life, not spend your life managing a plan.</h2><span>That belief shapes the way the product connects long term direction with small daily choices.</span></section>
  <section className="inner-split"><div><p className="eyebrow">WHY IT EXISTS</p><h2>Make room for the whole person.</h2></div><div><p>A goal does not exist on its own. It competes for time with everything else you care about. We built MY LIFE OS around that reality: a vision to set direction, life areas to keep perspective, and daily tools to help you act.</p><p>You can begin with one priority. Over time, the same space can hold habits, projects, money, journaling, and reviews. The product grows with the life you are building.</p></div></section>
  <section className="inner-values"><article><span>01</span><h3>Direction before activity</h3><p>Choose what matters first, then turn it into goals and tasks you can act on.</p></article><article><span>02</span><h3>Progress without pressure</h3><p>Reviews and insights help you notice what happened and adjust with care.</p></article><article><span>03</span><h3>Your life stays yours</h3><p>Private records remain personal. The AI coach uses summaries unless you explicitly share a journal entry for reflection.</p></article></section>
  <section className="inner-cta"><p className="eyebrow">SEE IT IN PRACTICE</p><h2>Discover how the pieces connect.</h2><Link href="/how-it-works" className="button primary">How it works</Link></section>
  </MarketingShell> }
