import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingShell } from '../marketing-shell';

export const metadata: Metadata = { title: 'How it works', description: 'See how MY LIFE OS connects your vision, life areas, goals, daily actions, and reviews.' };

const steps = [
  { title: 'Begin with a direction', text: 'Write down what you want your life to stand for. Your vision gives your goals a reason beyond a deadline.', image: 'https://images.pexels.com/photos/17668838/pexels-photo-17668838.jpeg?auto=compress&cs=tinysrgb&w=1300', alt: 'Person marking a plan on a calendar at a desk' },
  { title: 'Choose the areas that matter', text: 'Look across work, health, relationships, money, and personal growth. You can activate the areas you want to focus on now.', image: 'https://images.pexels.com/photos/5582860/pexels-photo-5582860.jpeg?auto=compress&cs=tinysrgb&w=1300', alt: 'Person adding a sticky note to a planning wall' },
  { title: 'Turn goals into today', text: 'Break a goal into milestones and tasks. Put the next action where you will see it, alongside your habits and schedule.', image: 'https://images.pexels.com/photos/26093513/pexels-photo-26093513.jpeg?auto=compress&cs=tinysrgb&w=1300', alt: 'Woman writing notes while working on a laptop' },
  { title: 'Review and adjust', text: 'Check off what happened, reflect on what you learned, and make tomorrow’s plan. Your own activity can reveal patterns over time.', image: 'https://images.pexels.com/photos/8018922/pexels-photo-8018922.jpeg?auto=compress&cs=tinysrgb&w=1300', alt: 'Woman meditating outdoors by the sea' },
];

export default function HowItWorksPage() { return <MarketingShell>
  <section className="inner-hero inner-hero-dark"><div className="inner-hero-copy"><p className="eyebrow">HOW IT WORKS</p><h1>From what matters<br/><em>to what happens today.</em></h1><p>MY LIFE OS connects the bigger picture to a practical daily rhythm. Start simple, then use more of the system as your needs grow.</p></div><img src="https://images.pexels.com/photos/8837769/pexels-photo-8837769.jpeg?auto=compress&cs=tinysrgb&w=1400" alt="Businesswoman working at a laptop at an office desk"/></section>
  <section className="inner-intro"><p className="eyebrow">THE FLOW</p><h2>One thought becomes one action. Actions become a pattern.</h2><p>There is no required setup marathon. You can start with one goal and build from there.</p></section>
  <div className="inner-steps">{steps.map((step,index)=><section className="inner-step" key={step.title}><div className="inner-step-image"><img src={step.image} alt={step.alt} loading="lazy"/></div><div className="inner-step-copy"><span>{String(index+1).padStart(2,'0')} / 04</span><h2>{step.title}</h2><p>{step.text}</p></div></section>)}</div>
  <section className="inner-cta"><p className="eyebrow">MAKE IT YOURS</p><h2>Start with the next thing that matters.</h2><Link href="/signup" className="button primary">Get started</Link></section>
  </MarketingShell> }
