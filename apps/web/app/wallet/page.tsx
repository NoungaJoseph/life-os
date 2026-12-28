'use client';
import { useState } from 'react';
import { api } from '../../lib/api';
import { useApi, useRequireSession } from '../../lib/hooks';

type WalletData = { balance: number; currency: string; status: string };
type Transaction = { id: string; kind: string; status?: string; amount: number; currency: string; created_at: string; goal_name?: string };
type PaymentResult = { status?: string; paylink_url?: string; message?: string };
const idempotencyKey = () => `web-wallet-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function Wallet() {
  const ready = useRequireSession();
  const wallet = useApi<WalletData>('/wallet', ready);
  const transactions = useApi<Transaction[]>('/wallet/transactions?page=1&pageSize=30', ready);
  const [action, setAction] = useState<'deposit' | 'withdrawal'>('deposit');
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [provider, setProvider] = useState('sandbox');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [payment, setPayment] = useState<PaymentResult | null>(null);
  async function submit() { const n = Number(amount); if (!Number.isSafeInteger(n) || n <= 0 || phone.trim().length < 9) { setMessage('Enter a whole amount and a valid phone number.'); return; } setBusy(true); setMessage(''); setPayment(null); try { const result = await api<PaymentResult>(`/wallet/${action === 'deposit' ? 'deposits' : 'withdrawals'}`, { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey() }, body: { amount: n, phone: phone.trim(), provider } }); setPayment(result); setMessage(`Your ${action === 'deposit' ? 'deposit' : 'withdrawal'} request is ${result.status ?? 'processing'}.`); wallet.reload(); transactions.reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not start this payment.'); } finally { setBusy(false); } }
  if (!ready || wallet.loading || transactions.loading) return <main className="app-page"><div className="app-loading">Loading your wallet…</div></main>;
  if (wallet.error || transactions.error || !wallet.data || !transactions.data) return <main className="app-page"><div className="app-error" role="alert">{wallet.error ?? transactions.error ?? 'Could not load your wallet.'}<button onClick={() => { wallet.reload(); transactions.reload(); }}>Try again</button></div></main>;
  return <main className="app-page"><div className="app-page-heading"><div><p className="app-eyebrow">YOUR AVAILABLE MONEY</p><h1>Wallet.</h1><p>Add money, request a withdrawal, and review your wallet activity.</p></div></div><section className="app-money-hero"><div><span>AVAILABLE BALANCE</span><strong>{Math.round(wallet.data.balance).toLocaleString()} <small>{wallet.data.currency}</small></strong><p>Wallet status: {wallet.data.status}</p></div><div className="app-money-art" aria-hidden="true"><i/><i/><i/></div></section><section className="app-panel app-form-grid"><h2>Move money</h2><label>Action<select value={action} onChange={(e) => setAction(e.target.value as 'deposit'|'withdrawal')}><option value="deposit">Deposit</option><option value="withdrawal">Withdraw</option></select></label><label>Amount ({wallet.data.currency})<input type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)}/></label><label>Phone number<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile money number"/></label><label>Provider<select value={provider} onChange={(e) => setProvider(e.target.value)}><option value="sandbox">Sandbox</option><option value="mtn">MTN Mobile Money</option><option value="orange">Orange Money</option></select></label><button className="app-button" disabled={busy} onClick={() => void submit()}>{busy ? 'Starting…' : action === 'deposit' ? 'Request deposit' : 'Request withdrawal'}</button>{message ? <p className={payment ? 'app-success' : 'app-inline-error'} role="status">{message}{payment?.paylink_url ? <> <a href={payment.paylink_url} target="_blank" rel="noreferrer">Continue payment</a></> : null}</p> : null}</section><section className="app-panel app-insights"><div className="app-panel-title"><div><p>RECENT ACTIVITY</p><h2>Wallet history</h2></div><span>{transactions.data.length} records</span></div>{transactions.data.length ? <div className="app-record-list">{transactions.data.map((item) => <article key={item.id}><div><h3>{item.kind.replaceAll('_',' ')}{item.goal_name ? ` · ${item.goal_name}` : ''}</h3><p>{new Date(item.created_at).toLocaleString()} · {item.status ?? 'succeeded'}</p></div><strong>{Math.round(item.amount).toLocaleString()} {item.currency}</strong></article>)}</div> : <p className="muted">Your wallet activity will appear here.</p>}</section></main>;
}
