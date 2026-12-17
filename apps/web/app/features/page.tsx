import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingShell } from '../marketing-shell';

export const metadata: Metadata = { title: 'Features', description: 'Explore goals, habits, planning, money, focus, reviews, and personal growth in MY LIFE OS.' };

const groups = [
  { label: 'DIRECTION', title: 'Goals with a reason behind them', text: 'Start with a life vision, choose the areas you care about, and break goals into milestones. The daily dashboard brings the next task back into view.', details: ['Life vision and active life areas', 'Goals, milestones, projects, and tasks', 'Goal pace forecasts'], image: 'https://images.pexels.com/photos/18444971/pexels-photo-18444971.jpeg?auto=compress&cs=tinysrgb&w=1300', alt: 'Woman writing plans in a notebook' },
  { label: 'DAILY RHYTHM', title: 'A practical way to show up each day', text: 'Plan priorities, track habits, manage routines, and check in at the end of the day. The point is to make the next step easier to see.', details: ['Today dashboard and priorities', 'Habits and streaks', 'Daily, weekly, and monthly reviews'], image: 'https://images.pexels.com/photos/4348409/pexels-photo-4348409.jpeg?auto=compress&cs=tinysrgb&w=1300', alt: 'Person working through a daily plan' },
  { label: 'MONEY', title: 'See the decisions behind the numbers', text: 'Keep income, expenses, budgets, savings, and debts in view. The mobile app also includes wallet and savings tools that depend on configured payment services.', details: ['Income and expenses', 'Budgets and savings goals', 'Debts and finance summaries'], image: 'https://images.pexels.com/photos/12591340/pexels-photo-12591340.jpeg?auto=compress&cs=tinysrgb&w=1300', alt: 'Person reviewing finances' },
  { label: 'FOCUS AND GROWTH', title: 'Protect attention. Notice change.', text: 'Journal privately, reflect on patterns, and build personal transformation plans. Supported Android builds can use screen time limits after device permissions are enabled.', details: ['Private journal and reflections', 'Transformation plans and check-ins', 'Android screen time tools in installed builds'], image: 'https://images.pexels.com/photos/7034075/pexels-photo-7034075.jpeg?auto=compress&cs=tinysrgb&w=1300', alt: 'Woman reading quietly in a study' },
];

export default function FeaturesPage() { return <MarketingShell>
  <section className="inner-hero"><div className="inner-hero-copy"><p className="eyebrow">EXPLORE THE PRODUCT</p><h1>One place for the<br/><em>parts that matter.</em></h1><p>Choose the tools you need today. Goals, routines, money, and reflection live in one connected system, so each part has context.</p></div><img src="https://images.pexels.com/photos/35730080/pexels-photo-35730080.jpeg?auto=compress&cs=tinysrgb&w=1400" alt="Woman focused on laptop work at home"/></section>
  <section className="inner-intro"><p className="eyebrow">THE TOOLKIT</p><h2>Built to connect the details to the bigger picture.</h2><p>The web companion currently covers Today, Goals, and Finance. The broader toolkit is in the mobile app.</p></section>
  <div className="inner-steps">{groups.map((group,index)=><section className="inner-step" key={group.title}><div className="inner-step-image"><img src={group.image} alt={group.alt} loading="lazy"/></div><div className="inner-step-copy"><span>{group.label}</span><h2>{group.title}</h2><p>{group.text}</p><ul>{group.details.map(detail=><li key={detail}>{detail}</li>)}</ul></div></section>)}</div>
  <section className="inner-cta"><p className="eyebrow">YOUR NEXT STEP</p><h2>Bring your plans into one place.</h2><Link href="/signup" className="button primary">Get started</Link></section>
  </MarketingShell> }
