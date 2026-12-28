'use client';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useApi, useRequireSession } from '../../lib/hooks';

type Vision = { identity_statement?: string | null; ideal_life?: string | null; long_term_ambitions?: string | null; pillar_priorities?: Record<string, string> };
type Area = { id: string; name: string; description?: string | null; sort_order: number };
type UserArea = { life_area_id: string; is_active: boolean };

export default function Life() {
  const ready = useRequireSession();
  const vision = useApi<Vision | null>('/life-vision', ready);
  const areas = useApi<Area[]>('/life-areas', ready);
  const active = useApi<UserArea[]>('/me/life-areas', ready);
  const [form, setForm] = useState<Vision>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { if (vision.data) setForm({ ...vision.data, pillar_priorities: vision.data.pillar_priorities ?? {} }); }, [vision.data]);
  const reload = () => { vision.reload(); areas.reload(); active.reload(); };
  async function saveVision() { setBusy(true); setMessage(''); try { await api('/life-vision', { method: 'PUT', body: form }); setMessage('Your life vision is saved.'); vision.reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save your vision.'); } finally { setBusy(false); } }
  async function toggle(area: Area) { const wasActive = active.data?.find((item) => item.life_area_id === area.id)?.is_active ?? false; setBusy(true); setMessage(''); try { await api(`/me/life-areas/${area.id}`, { method: 'PUT', body: { is_active: !wasActive } }); active.reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not update this area.'); } finally { setBusy(false); } }
  if (!ready || vision.loading || areas.loading || active.loading) return <main className="app-page"><div className="app-loading">Loading your life plan…</div></main>;
  const issue = vision.error ?? areas.error ?? active.error;
  if (issue || !areas.data) return <main className="app-page"><div className="app-error" role="alert">{issue ?? 'Could not load your life areas.'}<button onClick={reload}>Try again</button></div></main>;
  return <main className="app-page"><div className="app-page-heading"><div><p className="app-eyebrow">YOUR DIRECTION AND BALANCE</p><h1>Life vision.</h1><p>Keep your long-term direction close to the areas you are working on today.</p></div></div>{message ? <p className={message.includes('saved') ? 'app-success' : 'app-inline-error'} role="status">{message}</p> : null}<section className="app-panel app-form-grid"><h2>My vision</h2><label>Who I want to become<textarea value={form.identity_statement ?? ''} onChange={(e) => setForm({ ...form, identity_statement: e.target.value })}/></label><label>What my ideal life looks like<textarea value={form.ideal_life ?? ''} onChange={(e) => setForm({ ...form, ideal_life: e.target.value })}/></label><label>Long-term ambitions<textarea value={form.long_term_ambitions ?? ''} onChange={(e) => setForm({ ...form, long_term_ambitions: e.target.value })}/></label><button className="app-button" disabled={busy} onClick={() => void saveVision()}>{busy ? 'Saving…' : 'Save vision'}</button></section><section className="app-panel app-insights"><div className="app-panel-title"><div><p>CHOOSE YOUR FOCUS</p><h2>Life areas</h2></div><span>{active.data?.filter((item) => item.is_active).length ?? 0} active</span></div><div className="app-area-grid">{areas.data.map((area) => { const enabled = active.data?.find((item) => item.life_area_id === area.id)?.is_active ?? false; return <article key={area.id} className={enabled ? 'active' : ''}><div><h3>{area.name}</h3><p>{area.description}</p></div><button className={enabled ? 'app-button secondary' : 'app-button'} disabled={busy} onClick={() => void toggle(area)}>{enabled ? 'Focused' : 'Add focus'}</button></article>; })}</div></section></main>;
}
