'use client';
import { type FormEvent, useState } from 'react';
import { api } from '../../lib/api';
import { useApi, useRequireSession } from '../../lib/hooks';

type Goal = { id: string; title: string; description?: string; goal_type: string; status: string; progress: number; target_date?: string | null };
type Milestone = { id: string; title: string; due_date?: string | null; completed_at?: string | null };
const fmt = (value: number) => Math.round(value).toLocaleString('en-US');

function Milestones({ goalId }: { goalId: string }) {
  const query = useApi<Milestone[]>(`/goals/${goalId}/milestones`);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function add(event: FormEvent) { event.preventDefault(); setBusy(true); setMessage(''); try { await api(`/goals/${goalId}/milestones`, { method: 'POST', body: { title } }); setTitle(''); query.reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not add milestone.'); } finally { setBusy(false); } }
  async function update(item: Milestone, completed: boolean) { setBusy(true); setMessage(''); try { await api(`/goals/${goalId}/milestones/${item.id}`, { method: 'PATCH', body: { completed } }); query.reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not update milestone.'); } finally { setBusy(false); } }
  async function remove(item: Milestone) { if (!window.confirm(`Delete milestone “${item.title}”?`)) return; setBusy(true); try { await api(`/goals/${goalId}/milestones/${item.id}`, { method: 'DELETE' }); query.reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not delete milestone.'); } finally { setBusy(false); } }
  return <details className="app-milestones"><summary>Milestones {query.data?.length ? `· ${query.data.filter((item) => item.completed_at).length}/${query.data.length}` : ''}</summary>{query.error ? <p className="app-inline-error">{query.error}</p> : null}<form className="app-inline-form" onSubmit={add}><input aria-label="Milestone title" required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add a milestone"/><button className="app-button" disabled={busy}>Add</button></form>{query.data?.map((item) => <div className="app-milestone-row" key={item.id}><label><input type="checkbox" checked={Boolean(item.completed_at)} disabled={busy} onChange={(event) => void update(item, event.target.checked)}/><span>{item.title}</span></label>{item.due_date ? <small>{item.due_date}</small> : null}<button className="app-text-button danger" disabled={busy} onClick={() => void remove(item)}>Delete</button></div>)}{message ? <p className="app-inline-error">{message}</p> : null}</details>;
}

export default function Goals() {
  const ready = useRequireSession();
  const { data, error, loading, reload } = useApi<Goal[]>('/goals-overview', ready);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [goalType, setGoalType] = useState('daily');
  const [targetDate, setTargetDate] = useState('');
  const [measurement, setMeasurement] = useState('percentage');
  const [targetValue, setTargetValue] = useState('');
  const [checkinValue, setCheckinValue] = useState('');
  const [checkinFrequency, setCheckinFrequency] = useState('daily');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try { await api('/goals', { method: 'POST', body: { title, goal_type: goalType, measurement_type: measurement, ...(targetValue ? { target_value: Number(targetValue) } : {}), ...(checkinValue ? { checkin_value: Number(checkinValue), checkin_frequency: checkinFrequency } : {}), ...(targetDate ? { target_date: targetDate } : {}) } }); setTitle(''); setTargetDate(''); setTargetValue(''); setCheckinValue(''); setMeasurement('percentage'); setShowForm(false); reload(); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Could not create goal.'); } finally { setBusy(false); }
  }
  async function update(id: string, body: Record<string, unknown>) { setBusy(true); setMessage(''); try { await api(`/goals/${id}`, { method: 'PATCH', body }); reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not update goal.'); } finally { setBusy(false); } }
  async function remove(goal: Goal) { if (!window.confirm(`Delete “${goal.title}”?`)) return; setBusy(true); try { await api(`/goals/${goal.id}`, { method: 'DELETE' }); reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not delete goal.'); } finally { setBusy(false); } }

  if (!ready || loading) return <main className="app-page"><div className="app-loading">Loading your goals…</div></main>;
  if (error || !data) return <main className="app-page"><div className="app-error" role="alert">{error ?? 'Could not load goals.'}<button onClick={reload}>Try again</button></div></main>;
  const active = data.filter((goal) => goal.status === 'active' || goal.status === 'in_progress');
  const complete = data.filter((goal) => goal.status === 'completed' || goal.progress >= 100);
  return <main className="app-page">
    <div className="app-page-heading"><div><p className="app-eyebrow">THE BIGGER PICTURE</p><h1>Goals with direction.</h1><p>Create, review, and update goals across every level of your plan.</p></div><button className="app-button" onClick={() => setShowForm((value) => !value)}>{showForm ? 'Close' : '+ New goal'}</button></div>
    {showForm ? <form className="app-panel app-form-grid" onSubmit={create}><label>Goal title<input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What do you want to achieve?" /></label><label>Time horizon<select value={goalType} onChange={(e) => setGoalType(e.target.value)}>{['daily','weekly','monthly','quarterly','annual','long_term'].map((value) => <option key={value} value={value}>{value.replace('_',' ')}</option>)}</select></label><label>Progress measured by<select value={measurement} onChange={(e) => setMeasurement(e.target.value)}>{['percentage','numeric','currency','time','frequency','milestones'].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>{measurement !== 'milestones' ? <label>Target value{measurement === 'currency' ? ' (FCFA)' : ''}<input type="number" min="0" step="any" value={targetValue} onChange={(e) => setTargetValue(e.target.value)} /></label> : null}{measurement === 'currency' ? <><label>Planned contribution per check-in (FCFA)<input type="number" min="1" step="1" value={checkinValue} onChange={(e) => setCheckinValue(e.target.value)} /></label><label>Check-in schedule<select value={checkinFrequency} onChange={(e) => setCheckinFrequency(e.target.value)}>{['daily','weekdays','weekly','monthly'].map((value) => <option key={value}>{value}</option>)}</select></label></> : null}<label>Target date (optional)<input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></label><button className="app-button" disabled={busy}>{busy ? 'Saving…' : 'Create goal'}</button></form> : null}
    {message ? <p className="app-inline-error" role="alert">{message}</p> : null}
    <section className="app-goal-summary"><div><span>ALL GOALS</span><strong>{data.length}</strong><small>in your life system</small></div><div><span>IN PROGRESS</span><strong>{active.length}</strong><small>moving forward</small></div><div><span>COMPLETED</span><strong>{complete.length}</strong><small>milestones reached</small></div></section>
    <div className="app-section-title"><div><p>YOUR DIRECTION</p><h2>Every goal, in view</h2></div><span>{data.length} total</span></div>
    {data.length === 0 ? <section className="app-panel app-empty"><span>◉</span><h3>Your goals will live here.</h3><p>Create your first goal to get started.</p></section> : <div className="app-goals-grid">{data.map((goal, index) => { const pct = Math.max(0, Math.min(100, Math.round((goal.progress ?? 0) * 100))); return <article className="app-goal-card" key={goal.id}><div className="app-goal-card-top"><span>{String(index + 1).padStart(2, '0')}</span><span className="app-goal-status">{goal.status.replaceAll('_', ' ')}</span></div><p>{goal.goal_type.replaceAll('_', ' ')}{goal.target_date ? ` · due ${goal.target_date}` : ''}</p><h3>{goal.title}</h3>{goal.description ? <p>{goal.description}</p> : null}<div className="app-goal-progress"><div><span>Progress</span><strong>{pct}%</strong></div><div className="app-overview-track" role="progressbar" aria-label={`${goal.title} progress`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div></div><Milestones goalId={goal.id}/><div className="app-row-actions"><select aria-label={`Status for ${goal.title}`} value={goal.status} disabled={busy} onChange={(event) => update(goal.id, { status: event.target.value })}>{['not_started','active','paused','completed','abandoned'].map((value) => <option key={value} value={value}>{value.replaceAll('_',' ')}</option>)}</select><button className="app-text-button danger" disabled={busy} onClick={() => remove(goal)}>Delete</button></div></article>; })}</div>}
    <p className="app-page-note">Progress updates from your recorded check-ins, milestones, and linked activity. {fmt(data.length)} goals are available across your account.</p>
  </main>;
}
