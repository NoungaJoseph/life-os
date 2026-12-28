'use client';
import { type FormEvent, useState } from 'react';
import { api } from '../../lib/api';
import { useApi, useRequireSession } from '../../lib/hooks';

type Task = { id: string; title: string; notes?: string; priority: string; due_date: string | null; completed_at: string | null };
type Habit = { id: string; name: string; frequency: string; stats: { completed_today: boolean; streak: number; rate30: number } };
type Dashboard = { habits: Habit[] };
const today = () => new Date().toISOString().slice(0, 10);

export default function Planner() {
  const ready = useRequireSession();
  const tasks = useApi<Task[]>('/tasks?status=open&pageSize=100', ready);
  const habits = useApi<Dashboard>('/dashboard/today', ready);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDate, setTaskDate] = useState(today());
  const [habitName, setHabitName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const reload = () => { tasks.reload(); habits.reload(); };

  async function addTask(event: FormEvent) { event.preventDefault(); setBusy(true); setMessage(''); try { await api('/tasks', { method: 'POST', body: { title: taskTitle, due_date: taskDate, priority: 'medium' } }); setTaskTitle(''); reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not add task.'); } finally { setBusy(false); } }
  async function addHabit(event: FormEvent) { event.preventDefault(); setBusy(true); setMessage(''); try { await api('/habits', { method: 'POST', body: { name: habitName, frequency: 'daily', start_date: today() } }); setHabitName(''); reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not add habit.'); } finally { setBusy(false); } }
  async function act(action: () => Promise<unknown>) { setBusy(true); setMessage(''); try { await action(); reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save that change.'); } finally { setBusy(false); } }

  if (!ready || tasks.loading || habits.loading) return <main className="app-page"><div className="app-loading">Loading your planner…</div></main>;
  if (tasks.error || habits.error || !tasks.data || !habits.data) return <main className="app-page"><div className="app-error" role="alert">{tasks.error ?? habits.error ?? 'Could not load planner.'}<button onClick={reload}>Try again</button></div></main>;
  const dueHabits = habits.data.habits;
  return <main className="app-page"><div className="app-page-heading"><div><p className="app-eyebrow">MAKE ROOM FOR WHAT MATTERS</p><h1>Your planner.</h1><p>Tasks and routines in one place, with the same progress as your phone.</p></div></div>
    {message ? <p className="app-inline-error" role="alert">{message}</p> : null}
    <div className="app-content-grid"><section className="app-panel"><div className="app-panel-title"><div><p>PLAN THE DAY</p><h2>Tasks</h2></div><span>{tasks.data.length} open</span></div><form className="app-inline-form" onSubmit={addTask}><input aria-label="Task title" required value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Add a task"/><input aria-label="Due date" type="date" value={taskDate} onChange={(e) => setTaskDate(e.target.value)}/><button className="app-button" disabled={busy}>Add task</button></form>{tasks.data.length ? <ul className="app-action-list">{tasks.data.map((task) => <li key={task.id}><label><input type="checkbox" checked={Boolean(task.completed_at)} disabled={busy} onChange={() => act(() => api(`/tasks/${task.id}`, { method: 'PATCH', body: { completed: !task.completed_at } }))}/><span className="app-row-copy"><strong>{task.title}</strong><small>{task.due_date ?? 'No due date'} · {task.priority} priority</small></span></label><button className="app-text-button danger" disabled={busy} onClick={() => { if (window.confirm(`Delete “${task.title}”?`)) void act(() => api(`/tasks/${task.id}`, { method: 'DELETE' })); }}>Delete</button></li>)}</ul> : <div className="app-empty"><h3>No open tasks.</h3><p>Add the next action you want to take.</p></div>}</section>
    <section className="app-panel"><div className="app-panel-title"><div><p>BUILD A RHYTHM</p><h2>Daily habits</h2></div><span>{dueHabits.filter((habit) => habit.stats.completed_today).length} of {dueHabits.length} done</span></div><form className="app-inline-form" onSubmit={addHabit}><input aria-label="Habit name" required value={habitName} onChange={(e) => setHabitName(e.target.value)} placeholder="Add a daily habit"/><button className="app-button" disabled={busy}>Add habit</button></form>{dueHabits.length ? <ul className="app-action-list">{dueHabits.map((habit) => <li key={habit.id}><label><input type="checkbox" checked={Boolean(habit.stats?.completed_today)} disabled={busy} onChange={() => act(() => api(`/habits/${habit.id}/completions/${today()}`, { method: habit.stats?.completed_today ? 'DELETE' : 'PUT' }))}/><span className="app-row-copy"><strong>{habit.name}</strong><small>{habit.stats?.streak ?? 0} day streak · {Math.round((habit.stats?.rate30 ?? 0) * 100)}% over 30 days</small></span></label><button className="app-text-button danger" disabled={busy} onClick={() => { if (window.confirm(`Remove “${habit.name}” from active habits?`)) void act(() => api(`/habits/${habit.id}`, { method: 'PATCH', body: { archived: true } })); }}>Remove</button></li>)}</ul> : <div className="app-empty"><h3>No habits due today.</h3><p>Build one small routine to get started.</p></div>}</section></div>
  </main>;
}
