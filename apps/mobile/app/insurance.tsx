import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { MoneyField } from '../src/components/MoneyField';
import { Button, Card, Dropdown, EmptyState, ErrorState, ErrorText, Field, Header, Hero, Loading, Screen, SectionHeader, Text, success } from '../src/components/ui';
import { formatNumber } from '../src/i18n';
import { api } from '../src/lib/api';
import { errorMessage } from '../src/lib/errors';
import { parseMoneyInput } from '../src/lib/moneyInput';
import { moneyKey, SavingsOverview } from '../src/lib/savings';

export default function InsuranceScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['personal-savings'], queryFn: () => api<SavingsOverview>('/savings') });
  const transactions = useQuery({ queryKey: ['wallet', 'transactions'], queryFn: () => api<{ kind: string; amount: number; goal_id?: string }[]>('/wallet/transactions?page=1&pageSize=200') });
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [monthly, setMonthly] = useState('');
  const [amount, setAmount] = useState('');
  const [withdrawPercent, setWithdrawPercent] = useState('50');
  const [reason, setReason] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [action, setAction] = useState<'contribute' | 'withdraw_goal'>('contribute');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const insurance = (query.data?.goals ?? []).filter((goal) => goal.kind === 'insurance');
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['personal-savings'] });
    void qc.invalidateQueries({ queryKey: ['wallet'] });
    void qc.invalidateQueries({ queryKey: ['wallet', 'transactions'] });
  };
  const create = useMutation({
    mutationFn: () => {
      const contribution = parseMoneyInput(monthly);
      if (!name.trim() || !Number.isSafeInteger(contribution) || contribution <= 0) throw new Error(t('insurance.invalidCreate'));
      return api('/savings/goals', { method: 'POST', body: { kind: 'insurance', name: name.trim(), contribution_amount: contribution, frequency: 'monthly' } });
    },
    onSuccess: () => { success(); setCreating(false); setName(''); setMonthly(''); setError(null); refresh(); },
    onError: (e) => setError(errorMessage(e, t)),
  });
  const move = useMutation({
    mutationFn: () => {
      const fund = insurance.find((item) => item.id === selected);
      const parsed = action === 'withdraw_goal' ? Math.floor((fund?.balance ?? 0) * Number(withdrawPercent) / 100) : parseMoneyInput(amount);
      if (!selected || !Number.isSafeInteger(parsed) || parsed <= 0) throw new Error(t('insurance.invalidAmount'));
      if (action === 'withdraw_goal' && !reason.trim()) throw new Error(t('insurance.reasonRequired'));
      return action === 'withdraw_goal'
        ? api('/savings/withdraw-goal', { method: 'POST', headers: { 'Idempotency-Key': moneyKey() }, body: { goal_id: selected, amount: parsed, reason: reason.trim(), withdrawal_percent: Number(withdrawPercent) } })
        : api('/savings/contribute', { method: 'POST', headers: { 'Idempotency-Key': moneyKey() }, body: { goal_id: selected, amount: parsed } });
    },
    onSuccess: () => { success(); setMessage(action === 'withdraw_goal' ? t('insurance.withdrawn') : null); setSelected(null); setAmount(''); setReason(''); setError(null); refresh(); },
    onError: (e) => setError(errorMessage(e, t)),
  });
  if (query.isLoading) return <Loading />;
  if (query.error || !query.data) return <Screen><Header title={t('insurance.title')} back /><ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} /></Screen>;
  return <Screen bottomPad={50} onRefresh={() => { void query.refetch(); void transactions.refetch(); }} refreshing={query.isRefetching || transactions.isRefetching}>
    <Header title={t('insurance.title')} subtitle={t('insurance.subtitle')} back />
    <Hero colors={['#14532D', '#166534']}>
      <Text size="sm" color="#DCFCE7">{t('insurance.total')}</Text>
      <Text size="xxl" serif color="#FFFFFF">{formatNumber(insurance.reduce((sum, goal) => sum + goal.balance, 0))} FCFA</Text>
      <Text size="sm" color="#DCFCE7">{t('insurance.intro')}</Text>
    </Hero>
    {message ? <Card><Text size="sm" color="#166534">{message}</Text></Card> : null}
    <SectionHeader title={t('insurance.funds')} action={t('insurance.setup')} onAction={() => { setError(null); setCreating((value) => !value); }} />
    {creating ? <Card className="gap-3">
      <Field label={t('insurance.name')} value={name} onChangeText={setName} placeholder={t('insurance.nameHint')} />
      <MoneyField label={t('insurance.monthlyAmount')} value={monthly} onChangeText={setMonthly} placeholder="10,000" />
      <Text size="xs" muted>{t('insurance.recurringHint')}</Text>
      <ErrorText message={error} />
      <Button title={t('insurance.create')} loading={create.isPending} onPress={() => create.mutate()} />
    </Card> : null}
    {!insurance.length ? <EmptyState icon="shield-checkmark-outline" title={t('insurance.empty')} body={t('insurance.emptyHint')} action={t('insurance.setup')} onAction={() => setCreating(true)} /> : insurance.map((fund) => (
      <Card key={fund.id} className="gap-2">
        <Text weight="700">{fund.name}</Text>
        <Text size="xl" weight="700">{formatNumber(fund.balance)} FCFA</Text>
        <Text size="sm" muted>{t('insurance.monthlyPlan', { amount: formatNumber(fund.contribution_amount) })}</Text>
        <View className="gap-1 rounded-xl bg-surface-alt p-3">
          <Text size="sm" muted>{t('insurance.contributedTotal', { amount: formatNumber((transactions.data ?? []).filter((tx) => tx.kind === 'savings_allocate' && tx.goal_id === fund.id).reduce((sum, tx) => sum + Number(tx.amount), 0)) })}</Text>
          <Text size="sm" muted>{t('insurance.usedTotal', { amount: formatNumber((transactions.data ?? []).filter((tx) => tx.kind === 'savings_release' && tx.goal_id === fund.id).reduce((sum, tx) => sum + Number(tx.amount), 0)) })}</Text>
        </View>
        <View className="flex-row gap-2">
          <View className="flex-1"><Button title={t('insurance.addMoney')} variant="ghost" onPress={() => { setSelected(fund.id); setAction('contribute'); setError(null); setMessage(null); }} /></View>
          <View className="flex-1"><Button title={t('insurance.withdrawNow')} onPress={() => { setSelected(fund.id); setAction('withdraw_goal'); setWithdrawPercent('50'); setError(null); setMessage(null); }} /></View>
        </View>
      </Card>
    ))}
    {selected ? <Card className="gap-3">
      <Text weight="700">{t(action === 'withdraw_goal' ? 'insurance.withdrawNow' : 'insurance.addMoney')}</Text>
      {action === 'withdraw_goal' ? <>
        <Dropdown label={t('insurance.withdrawPercent')} placeholder={t('insurance.withdrawPercent')} value={withdrawPercent} options={[25, 50, 75].map((value) => ({ value: String(value), label: `${value}%` }))} onChange={setWithdrawPercent} />
        <Text size="sm" muted>{t('insurance.withdrawAmount', { amount: formatNumber(Math.floor(((insurance.find((fund) => fund.id === selected)?.balance ?? 0) * Number(withdrawPercent)) / 100)) })}</Text>
      </> : <MoneyField label={t('insurance.amount')} value={amount} onChangeText={setAmount} />}
      {action === 'withdraw_goal' ? <Field label={t('insurance.reason')} value={reason} onChangeText={setReason} multiline /> : null}
      <ErrorText message={error} />
      <Button title={t(action === 'withdraw_goal' ? 'insurance.withdrawNow' : 'insurance.addMoney')} loading={move.isPending} onPress={() => move.mutate()} />
    </Card> : null}
  </Screen>;
}
