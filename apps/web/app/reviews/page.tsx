'use client';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useApi, useRequireSession } from '../../lib/hooks';

type Review = { period_start: string; period_end: string; stats: Record<string, number>; review: { answers: Record<string, string>; next_priorities: string[] } | null };
const today = () => new Date().toISOString().slice(0, 10);

export default function Reviews() {
  const ready = useRequireSession();
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const query = useApi<Review>(`/reviews/${period}/current?date=${today()}`, ready);
  const [wins, setWins] = useState('');
  const [lessons, setLessons] = useState('');
  const [priorities, setPriorities] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { setWins(query.data?.review?.answers?.wins ?? ''); setLessons(query.data?.review?.answers?.lessons ?? ''); setPriorities(query.data?.review?.next_priorities?.join('\n') ?? ''); }, [query.data]);
  async function save() { if (!query.data) return; setBusy(true); setMessage(''); try { await api(`/reviews/${period}/${query.data.period_start}`, { method: 'PUT', body: { answers: { wins, lessons }, next_priorities: priorities.split('\n').map((value) => value.trim()).filter(Boolean).slice(0, 5) } }); setMessage('Review saved.'); query.reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save your review.'); } finally { setBusy(false); } }
  if (!ready || query.loading) return <main className="app-page"><div className="app-loading">Loading your review…</div></main>;
  if (query.error || !query.data) return <main className="app-page"><div className="app-error" role="alert">{query.error ?? 'Could not load your review.'}<button onClick={query.reload}>Try again</button></div></main>;
  return <main className="app-page"><div className="app-page-heading"><div><p className="app-eyebrow">LOOK BACK, THEN LOOK AHEAD</p><h1>Reviews that move you forward.</h1><p>Use your real activity and a few honest notes to decide what to carry into the next period.</p></div><div className="app-toggle-group"><button className={period === 'weekly' ? 'active' : ''} onClick={() => setPeriod('weekly')}>Weekly</button><button className={period === 'monthly' ? 'active' : ''} onClick={() => setPeriod('monthly')}>Monthly</button></div></div><p className="app-review-period">{query.data.period_start} — {query.data.period_end}</p><section className="app-review-stats">{Object.entries(query.data.stats).map(([key, value]) => <article key={key}><span>{key.replaceAll('_',' ')}</span><strong>{value}</strong></article>)}</section><section className="app-panel app-form-grid"><h2>Your reflection</h2><label>What went well?<textarea value={wins} onChange={(e) => setWins(e.target.value)}/></label><label>What would you change next time?<textarea value={lessons} onChange={(e) => setLessons(e.target.value)}/></label><label>Next priorities (one per line, up to five)<textarea value={priorities} onChange={(e) => setPriorities(e.target.value)}/></label><button className="app-button" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save review'}</button>{message ? <p className="app-success">{message}</p> : null}</section></main>;
}
