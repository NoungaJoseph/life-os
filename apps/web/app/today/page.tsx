'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '../../lib/api';
import { useApi, useRequireSession } from '../../lib/hooks';

type Dash = { momentum: number | null; summary: { tasks_done_today: number; tasks_open?: number }; priorities: { id: string; title: string; due_date: string | null; priority: string }[]; habits: { id: string; name: string; stats: { streak: number; completed_today: boolean } }[]; insights?: { title: string; body: string }[] };

export default function Today() {
  const ready = useRequireSession();
  const { data, error, loading, reload } = useApi<Dash>('/dashboard/today', ready);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const date = new Date();
  const today = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  async function complete(id: string) { setBusy(id); setActionError(null); try { await api(`/tasks/${id}`, { method:'PATCH', body:{ completed:true } }); reload(); } catch(caught) { setActionError(caught instanceof Error ? caught.message : 'Could not update that task.'); } finally { setBusy(null); } }
  async function check(id: string, done: boolean) { setBusy(id); setActionError(null); try { await api(`/habits/${id}/completions/${today}`, { method:done?'DELETE':'PUT', body:done?undefined:{} }); reload(); } catch(caught) { setActionError(caught instanceof Error ? caught.message : 'Could not update that habit.'); } finally { setBusy(null); } }
  if (!ready || loading) return <main className="app-page"><div className="app-loading">Loading your day…</div></main>;
  if (error || !data) return <main className="app-page"><div className="app-error" role="alert">{error ?? 'Could not load your day.'}<button onClick={reload}>Try again</button></div></main>;
  const doneHabits = data.habits.filter(h=>h.stats.completed_today).length;
  return <main className="app-page"><div className="app-page-heading"><div><p className="app-eyebrow">YOUR DAILY SPACE</p><h1>Today, in focus.</h1><p>{new Intl.DateTimeFormat('en', { weekday:'long', month:'long', day:'numeric' }).format(date)}. Start with what matters most.</p></div><Link href="/goals" className="app-heading-link">View goals <span aria-hidden="true">↗</span></Link></div>
    <section className="app-overview"><div className="app-overview-main"><span>YOUR MOMENTUM</span><strong>{data.momentum ?? '–'}<small>{data.momentum === null ? '' : ' / 100'}</small></strong><p>A snapshot of your progress from goals, habits, and tasks.</p><div className="app-overview-track"><i style={{width:`${Math.max(0,Math.min(100,data.momentum??0))}%`}}/></div></div><div className="app-overview-side"><div><span>TASKS COMPLETED</span><strong>{data.summary.tasks_done_today}</strong><small>today</small></div><div><span>HABITS CHECKED IN</span><strong>{doneHabits}<small> / {data.habits.length}</small></strong><small>today</small></div></div></section>
    {actionError&&<div className="app-inline-error" role="alert">{actionError}</div>}
    <div className="app-content-grid"><section className="app-panel"><div className="app-panel-title"><div><p>MAKE PROGRESS</p><h2>Today&apos;s priorities</h2></div><span>{data.priorities.length} open</span></div>{data.priorities.length===0?<div className="app-empty"><span>✓</span><h3>Nothing due right now.</h3><p>Your next step will appear here when you have a task due.</p></div>:<ul className="app-action-list">{data.priorities.map(p=><li key={p.id}><label><input type="checkbox" disabled={busy===p.id} onChange={()=>complete(p.id)}/><span className="app-row-copy"><strong>{p.title}</strong><small>{p.due_date&&p.due_date<today?'Overdue':p.priority?`${p.priority} priority`:'Ready when you are'}</small></span></label></li>)}</ul>}</section>
    <section className="app-panel"><div className="app-panel-title"><div><p>KEEP THE RHYTHM</p><h2>Daily habits</h2></div><span>{doneHabits} of {data.habits.length} done</span></div>{data.habits.length===0?<div className="app-empty"><span>◎</span><h3>Make space for a habit.</h3><p>Habits you add in the mobile app will appear here.</p></div>:<ul className="app-action-list">{data.habits.map(h=><li key={h.id}><label><input type="checkbox" checked={h.stats.completed_today} disabled={busy===h.id} onChange={()=>check(h.id,h.stats.completed_today)}/><span className="app-row-copy"><strong>{h.name}</strong><small>{h.stats.streak} day streak</small></span></label></li>)}</ul>}</section></div>
    {data.insights?.length?<section className="app-panel app-insights"><div className="app-panel-title"><div><p>FROM YOUR ACTIVITY</p><h2>Worth noticing</h2></div></div><div className="app-insight-grid">{data.insights.map((item,index)=><article key={`${item.title}-${index}`}><span>✦</span><h3>{item.title}</h3><p>{item.body}</p></article>)}</div></section>:null}
  </main>;
}
