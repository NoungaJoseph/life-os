'use client';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { api } from '../../lib/api';
import { useApi, useRequireSession } from '../../lib/hooks';

type Summary = { month: string; currency: string; income: number; spent: number; net: number; savings_rate: number | null; categories: { category: string; spent: number; budget: number | null; over: boolean }[]; savings: { id: string; name: string; balance: number; target: number; pct: number }[] };
type FormKind = 'expense' | 'income' | 'budget' | 'savings' | null;
type PersonalSavings = { goals: { id: string; name: string; target_amount: number; balance: number; remaining: number; progress_pct: number; frequency: string; contribution_amount: number }[] };
const fmt = (value: number) => Math.round(value).toLocaleString('en-US');
const localToday = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const moneyKey = () => `web-savings-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function Finance() {
  const ready = useRequireSession();
  const [month, setMonth] = useState(localToday().slice(0, 7));
  const [kind, setKind] = useState<FormKind>(null);
  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('food');
  const [recordDate, setRecordDate] = useState(localToday());
  const [targetDate, setTargetDate] = useState('');
  const [contribution, setContribution] = useState('');
  const [frequency, setFrequency] = useState('daily');
  const [contributionInputs, setContributionInputs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const { data, error, loading, reload } = useApi<Summary>(`/finance/summary?month=${month}`, ready);
  const personal = useApi<PersonalSavings>('/savings', ready);

  async function save(event: FormEvent) {
    event.preventDefault(); if (!kind) return; setBusy(true); setMessage('');
    const numericAmount = Number(amount);
    try {
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) throw new Error('Enter an amount greater than zero.');
      if (kind === 'expense') await api('/expenses', { method: 'POST', body: { amount: numericAmount, category, description: label, spent_on: recordDate } });
      if (kind === 'income') await api('/income', { method: 'POST', body: { amount: numericAmount, source: label, category, received_on: recordDate } });
      if (kind === 'budget') await api('/budgets', { method: 'POST', body: { amount: numericAmount, category, month: `${month}-01` } });
      if (kind === 'savings') await api('/savings/goals', { method: 'POST', body: { name: label, target_amount: numericAmount, frequency, ...(contribution ? { contribution_amount: Number(contribution) } : {}), ...(targetDate ? { target_date: targetDate } : {}) } });
      setAmount(''); setLabel(''); setTargetDate(''); setContribution(''); setKind(null); reload(); personal.reload();
    } catch (caught) { setMessage(caught instanceof Error ? caught.message : 'Could not save this financial record.'); } finally { setBusy(false); }
  }
  async function addSavings(id: string) { const value = Number(contributionInputs[id]); if (!Number.isSafeInteger(value) || value <= 0) { setMessage('Enter a whole contribution amount above zero.'); return; } setBusy(true); setMessage(''); try { await api('/savings/contribute', { method: 'POST', headers: { 'Idempotency-Key': moneyKey() }, body: { goal_id: id, amount: value } }); setContributionInputs({ ...contributionInputs, [id]: '' }); personal.reload(); } catch (caught) { setMessage(caught instanceof Error ? caught.message : 'Could not add this contribution.'); } finally { setBusy(false); } }

  if (!ready || loading) return <main className="app-page"><div className="app-loading">Loading your money overview…</div></main>;
  if (error || !data) return <main className="app-page"><div className="app-error" role="alert">{error ?? 'Could not load your finances.'}<button onClick={reload}>Try again</button></div></main>;
  return <main className="app-page"><div className="app-page-heading"><div><p className="app-eyebrow">MONEY, WITH CONTEXT</p><h1>Your money picture.</h1><p>Record income, spending, budgets, and the targets you are saving toward.</p></div><label className="app-period">Month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label></div>
    <div className="app-finance-actions">{([['expense','+ Expense'],['income','+ Income'],['budget','+ Budget'],['savings','+ Savings goal']] as const).map(([value, title]) => <button key={value} className={kind === value ? 'app-button active' : 'app-button secondary'} onClick={() => { const next = kind === value ? null : value; setKind(next); if (next === 'income') setCategory('salary'); else if (next === 'expense' || next === 'budget') setCategory('food'); }}>{title}</button>)}<Link className="app-button secondary" href="/workspace?module=budgets">Manage money records</Link></div>
    {kind ? <form className="app-panel app-form-grid" onSubmit={save}><h2>{kind === 'expense' ? 'Record spending' : kind === 'income' ? 'Record income' : kind === 'budget' ? 'Set a monthly budget' : 'Create a savings target'}</h2>{kind !== 'budget' ? <label>{kind === 'expense' ? 'Description' : kind === 'income' ? 'Source' : 'Goal name'}<input required={kind === 'savings'} value={label} onChange={(event) => setLabel(event.target.value)} /></label> : null}{kind !== 'savings' ? <label>Category{kind === 'income' ? <select required value={category} onChange={(event) => setCategory(event.target.value)}>{['salary','business_income','investment_income','gift','other'].map((item) => <option key={item} value={item}>{item.replaceAll('_',' ')}</option>)}</select> : <input required value={category} onChange={(event) => setCategory(event.target.value)} />}</label> : null}<label>{kind === 'savings' ? 'Target amount' : 'Amount'} ({data.currency})<input required type="number" min="1" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>{kind === 'savings' ? <><label>Planned contribution (optional)<input type="number" min="1" step="1" value={contribution} onChange={(event) => setContribution(event.target.value)} /></label><label>Contribution frequency<select value={frequency} onChange={(event) => setFrequency(event.target.value)}>{['daily','weekly','monthly'].map((item) => <option key={item}>{item}</option>)}</select></label><label>Target date (optional)<input type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} /></label></> : null}{kind === 'expense' || kind === 'income' ? <label>Date<input required type="date" value={recordDate} onChange={(event) => setRecordDate(event.target.value)} /></label> : null}<button className="app-button" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></form> : null}
    {message ? <p className="app-inline-error" role="alert">{message}</p> : null}
    <section className="app-money-hero"><div><span>LEFT THIS MONTH</span><strong>{fmt(data.net)} <small>{data.currency}</small></strong><p>{data.savings_rate === null ? 'Record income to see your savings rate.' : `You kept ${data.savings_rate}% of what you earned.`}</p></div><div className="app-money-art" aria-hidden="true"><i/><i/><i/></div></section>
    <div className="app-money-stats"><article><span>INCOME</span><strong>{fmt(data.income)}</strong><small>{data.currency} received</small></article><article><span>SPENDING</span><strong>{fmt(data.spent)}</strong><small>{data.currency} recorded</small></article><article><span>SAVINGS RATE</span><strong>{data.savings_rate === null ? '—' : `${data.savings_rate}%`}</strong><small>of income kept</small></article></div>
    <section className="app-panel app-insights"><div className="app-panel-title"><div><p>PERSONAL SAVINGS</p><h2>Money goals and contributions</h2></div><span>{personal.data?.goals.length ?? 0} goals</span></div>{personal.error ? <p className="app-inline-error">{personal.error}</p> : personal.data?.goals.length ? <div className="app-personal-savings-list">{personal.data.goals.map((goal) => { const pct=Math.max(0,Math.min(100,Math.round(goal.progress_pct))); return <article key={goal.id}><div><h3>{goal.name}</h3><p>{fmt(goal.balance)} / {fmt(goal.target_amount)} {data.currency} · {pct}% · {goal.frequency}</p><div className="app-overview-track"><i style={{width:`${pct}%`}}/></div></div><div className="app-inline-form"><input aria-label={`Contribution for ${goal.name}`} type="number" min="1" step="1" placeholder="Amount" value={contributionInputs[goal.id] ?? ''} onChange={(event)=>setContributionInputs({...contributionInputs,[goal.id]:event.target.value})}/><button className="app-button" disabled={busy} onClick={()=>void addSavings(goal.id)}>Add money</button></div></article>; })}</div> : <p className="muted">No personal savings goals yet. Create one above to track actual contributions.</p>}</section>
    <div className="app-content-grid app-finance-grid"><section className="app-panel"><div className="app-panel-title"><div><p>SPENDING</p><h2>Budget by category</h2></div></div>{data.categories.length === 0 ? <div className="app-empty"><h3>No spending recorded.</h3><p>Add an expense or set a budget to start a clear monthly picture.</p></div> : <div className="app-finance-list">{data.categories.map((item) => { const width = item.budget ? Math.min(100, Math.max(0, item.spent / item.budget * 100)) : 0; return <div className="app-finance-row" key={item.category}><div><strong>{item.category}</strong><span>{fmt(item.spent)}{item.budget !== null ? ` / ${fmt(item.budget)}` : ''} {data.currency}</span></div><div className={`app-overview-track ${item.over ? 'over' : ''}`}><i style={{ width: `${width}%` }}/></div></div>; })}</div>}</section><section className="app-panel"><div className="app-panel-title"><div><p>FINANCE MODULE</p><h2>Other savings records</h2></div></div>{data.savings.length === 0 ? <div className="app-empty"><h3>No other savings records.</h3><p>See the app workspace for additional savings account tracking.</p></div> : <div className="app-finance-list">{data.savings.map((goal) => { const pct = Math.max(0, Math.min(100, Math.round(goal.pct))); return <div className="app-finance-row" key={goal.id}><div><strong>{goal.name}</strong><span>{pct}%</span></div><div className="app-overview-track"><i style={{ width: `${pct}%` }}/></div><small>{fmt(goal.balance)} of {fmt(goal.target)} {data.currency}</small></div>; })}</div>}</section></div><p className="app-page-note">Figures come from the activity you record in MY LIFE OS. This view does not connect to your bank.</p>
  </main>;
}
