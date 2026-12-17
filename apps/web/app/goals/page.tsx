'use client';
import Link from 'next/link';
import { useApi, useRequireSession } from '../../lib/hooks';

type Goal = { id: string; title: string; goal_type: string; status: string; progress: number };

export default function Goals() {
  const ready=useRequireSession();
  const { data,error,loading,reload }=useApi<Goal[]>('/goals-overview',ready);
  if(!ready||loading)return <main className="app-page"><div className="app-loading">Loading your goals…</div></main>;
  if(error||!data)return <main className="app-page"><div className="app-error" role="alert">{error??'Could not load goals.'}<button onClick={reload}>Try again</button></div></main>;
  const active=data.filter(goal=>goal.status==='active'||goal.status==='in_progress');
  const complete=data.filter(goal=>goal.status==='completed'||goal.progress>=100);
  return <main className="app-page"><div className="app-page-heading"><div><p className="app-eyebrow">THE BIGGER PICTURE</p><h1>Goals with direction.</h1><p>See what you are working toward and how far you have come.</p></div><Link href="/today" className="app-heading-link">Back to today <span aria-hidden="true">↗</span></Link></div><section className="app-goal-summary"><div><span>ALL GOALS</span><strong>{data.length}</strong><small>in your life system</small></div><div><span>IN PROGRESS</span><strong>{active.length}</strong><small>moving forward</small></div><div><span>COMPLETED</span><strong>{complete.length}</strong><small>milestones reached</small></div></section><div className="app-section-title"><div><p>YOUR DIRECTION</p><h2>Every goal, in view</h2></div><span>{data.length} total</span></div>{data.length===0?<section className="app-panel app-empty"><span>◎</span><h3>Your goals will live here.</h3><p>Create your first goal in the mobile app, then return to see its progress.</p></section>:<div className="app-goals-grid">{data.map((goal,index)=>{const pct=Math.max(0,Math.min(100,Math.round(goal.progress??0)));return <article className="app-goal-card" key={goal.id}><div className="app-goal-card-top"><span>{String(index+1).padStart(2,'0')}</span><span className="app-goal-status">{goal.status.replaceAll('_',' ')}</span></div><p>{goal.goal_type.replaceAll('_',' ')}</p><h3>{goal.title}</h3><div className="app-goal-progress"><div><span>Progress</span><strong>{pct}%</strong></div><div className="app-overview-track" role="progressbar" aria-label={`${goal.title} progress`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{width:`${pct}%`}}/></div></div></article>})}</div>}<p className="app-page-note">Create and edit goals in the mobile app. Your progress appears here automatically.</p></main>;
}
