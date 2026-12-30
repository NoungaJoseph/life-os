import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';
import { MoneyField } from '../src/components/MoneyField';
import { Button, Card, EmptyState, ErrorState, ErrorText, Field, Header, Hero, Loading, Screen, SectionHeader, Text, success } from '../src/components/ui';
import { formatNumber } from '../src/i18n';
import { api } from '../src/lib/api';
import { errorMessage } from '../src/lib/errors';
import { parseMoneyInput } from '../src/lib/moneyInput';
import { moneyKey, SavingsOverview, SavingsWithdrawalRequest } from '../src/lib/savings';

export default function InsuranceScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['personal-savings'], queryFn: () => api<SavingsOverview>('/savings') });
  const requests = useQuery({ queryKey: ['savings-withdrawal-requests'], queryFn: () => api<SavingsWithdrawalRequest[]>('/savings/withdrawal-requests') });
  const transactions = useQuery({ queryKey: ['wallet', 'transactions'], queryFn: () => api<{ kind: string; amount: number; goal_id?: string }[]>('/wallet/transactions?page=1&pageSize=200') });
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [monthly, setMonthly] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [action, setAction] = useState<'contribute' | 'withdraw_goal'>('contribute');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [clock, setClock] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  const insurance = (query.data?.goals ?? []).filter((goal) => goal.kind === 'insurance');
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['personal-savings'] });
    void qc.invalidateQueries({ queryKey: ['wallet'] });
    void qc.invalidateQueries({ queryKey: ['wallet', 'transactions'] });
    void qc.invalidateQueries({ queryKey: ['savings-withdrawal-requests'] });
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
      const parsed = parseMoneyInput(amount);
      if (!selected || !Number.isSafeInteger(parsed) || parsed <= 0) throw new Error(t('insurance.invalidAmount'));
      if (action === 'withdraw_goal' && !reason.trim()) throw new Error(t('insurance.reasonRequired'));
      return action === 'withdraw_goal'
        ? api(`/savings/goals/${selected}/withdrawal-requests`, { method: 'POST', headers: { 'Idempotency-Key': moneyKey() }, body: { amount: parsed, reason: reason.trim() } })
        : api('/savings/contribute', { method: 'POST', headers: { 'Idempotency-Key': moneyKey() }, body: { goal_id: selected, amount: parsed } });
    },
    onSuccess: () => { success(); setMessage(action === 'withdraw_goal' ? t('insurance.requestSent') : null); setSelected(null); setAmount(''); setReason(''); setError(null); refresh(); },
    onError: (e) => setError(errorMessage(e, t)),
  });
  const cancel = useMutation({ mutationFn: (id: string) => api(`/savings/withdrawal-requests/${id}/cancel`, { method: 'POST' }), onSuccess: () => { success(); refresh(); }, onError: (e) => setError(errorMessage(e, t)) });
  const complete = useMutation({ mutationFn: (id: string) => api(`/savings/withdrawal-requests/${id}/complete`, { method: 'POST' }), onSuccess: () => { success(); refresh(); }, onError: (e) => setError(errorMessage(e, t)) });

  if (query.isLoading || requests.isLoading) return <Loading />;
  if (query.error || !query.data) return <Screen><Header title={t('insurance.title')} back /><ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} /></Screen>;
  return <Screen bottomPad={50} onRefresh={() => { void query.refetch(); void requests.refetch(); }} refreshing={query.isRefetching || requests.isRefetching}>
    <Header title={t('insurance.title')} subtitle={t('insurance.subtitle')} back />
    <Hero colors={['#14532D', '#166534']}>
      <Text size="sm" color="#DCFCE7">{t('insurance.total')}</Text>
      <Text size="xxl" serif color="#FFFFFF">{formatNumber(insurance.reduce((sum, goal) => sum + goal.balance, 0))} FCFA</Text>
      <Text size="sm" color="#DCFCE7">{t('insurance.intro')}</Text>
    </Hero>
    {message ? <Card><Text size="sm" color="#166534">{message}</Text></Card> : null}
    {requests.error ? <ErrorText message={errorMessage(requests.error, t)} /> : null}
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
        <Text size="xs" muted>{t('insurance.availableHint')}</Text>
        <View className="flex-row gap-2">
          <View className="flex-1"><Button title={t('insurance.addMoney')} variant="ghost" onPress={() => { setSelected(fund.id); setAction('contribute'); setError(null); setMessage(null); }} /></View>
          <View className="flex-1"><Button title={t('savings.requestWithdrawal')} onPress={() => { setSelected(fund.id); setAction('withdraw_goal'); setError(null); setMessage(null); }} /></View>
        </View>
      </Card>
    ))}
    {insurance.map((fund) => {
      const fundRequests = (requests.data ?? []).filter((request) => request.goal_id === fund.id);
      if (!fundRequests.length) return null;
      return <View key={`${fund.id}-requests`} className="gap-2">
        <SectionHeader title={`${fund.name} · ${t('savings.withdrawalRequests')}`} />
        {fundRequests.map((request) => {
          const ready = request.status === 'pending' && Date.parse(request.available_at) <= clock;
          return <Card key={request.id} className="gap-2">
            <Text weight="700">{formatNumber(request.amount)} FCFA · {t(`savings.requestStatus.${request.status}`)}</Text>
            <Text size="xs" muted>{request.status === 'pending' ? t('savings.availableOn', { date: new Date(request.available_at).toLocaleString() }) : request.status === 'completed' ? t('savings.completedOn', { date: new Date(request.completed_at ?? request.available_at).toLocaleString() }) : t('savings.cancelledOn', { date: new Date(request.cancelled_at ?? request.requested_at).toLocaleString() })}</Text>
            {request.reason ? <Text size="xs" muted>{t('insurance.reason')}: {request.reason}</Text> : null}
            {ready ? <Button title={t('savings.moveToWallet')} loading={complete.isPending} onPress={() => complete.mutate(request.id)} /> : null}
            {request.status === 'pending' && !ready ? <Button title={t('savings.cancelRequest')} variant="ghost" loading={cancel.isPending} onPress={() => Alert.alert(t('savings.cancelRequest'), t('savings.cancelRequestConfirm'), [{ text: t('common.cancel'), style: 'cancel' }, { text: t('savings.cancelRequest'), style: 'destructive', onPress: () => cancel.mutate(request.id) }])} /> : null}
          </Card>;
        })}
      </View>;
    })}
    {selected ? <Card className="gap-3">
      <Text weight="700">{t(action === 'withdraw_goal' ? 'savings.requestWithdrawal' : 'insurance.addMoney')}</Text>
      <MoneyField label={t('insurance.amount')} value={amount} onChangeText={setAmount} />
      {action === 'withdraw_goal' ? <Field label={t('insurance.reason')} value={reason} onChangeText={setReason} multiline /> : null}
      <ErrorText message={error} />
      <Button title={t(action === 'withdraw_goal' ? 'savings.requestWithdrawal' : 'insurance.addMoney')} loading={move.isPending} onPress={() => move.mutate()} />
    </Card> : null}
  </Screen>;
}
