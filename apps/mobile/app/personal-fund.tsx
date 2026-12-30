import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { MoneyField } from '../src/components/MoneyField';
import { Button, Card, Dropdown, EmptyState, ErrorState, ErrorText, Field, Header, Hero, Loading, Screen, SectionHeader, Text, success } from '../src/components/ui';
import { formatNumber } from '../src/i18n';
import { api } from '../src/lib/api';
import { errorMessage } from '../src/lib/errors';
import { parseMoneyInput } from '../src/lib/moneyInput';
import { moneyKey, SavingsOverview, SavingsWithdrawalRequest } from '../src/lib/savings';
import { useTranslation } from 'react-i18next';

export default function PersonalFundScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const fundId = typeof params.id === 'string' ? params.id : null;
  const qc = useQueryClient();
  const savings = useQuery({ queryKey: ['personal-savings'], queryFn: () => api<SavingsOverview>('/savings') });
  const requests = useQuery({ queryKey: ['savings-withdrawal-requests'], queryFn: () => api<SavingsWithdrawalRequest[]>('/savings/withdrawal-requests') });
  const [name, setName] = useState(t('savings.personalFundDefaultName'));
  const [weeklyPlan, setWeeklyPlan] = useState('3000');
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [delayDays, setDelayDays] = useState('3');
  const [contributeAmount, setContributeAmount] = useState('3000');
  const [requestAmount, setRequestAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [clock, setClock] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  const fund = savings.data?.goals.find((goal) => goal.kind === 'personal_fund' && goal.id === fundId);
  const fundRequests = useMemo(() => requests.data?.filter((request) => request.goal_id === fund?.id) ?? [], [requests.data, fund?.id]);
  const pendingTotal = fundRequests.filter((request) => request.status === 'pending').reduce((sum, request) => sum + Number(request.amount), 0);
  const availableBalance = Math.max(0, (fund?.balance ?? 0) - pendingTotal);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['personal-savings'] });
    void qc.invalidateQueries({ queryKey: ['savings-withdrawal-requests'] });
    void qc.invalidateQueries({ queryKey: ['wallet'] });
    void qc.invalidateQueries({ queryKey: ['wallet', 'transactions'] });
  };
  const create = useMutation({
    mutationFn: () => {
      const amount = parseMoneyInput(weeklyPlan);
      if (name.trim().length < 2 || !Number.isSafeInteger(amount) || amount <= 0) throw new Error(t('savings.invalidPersonalFund'));
      return api<{ id: string }>('/savings/goals', { method: 'POST', body: { kind: 'personal_fund', name: name.trim(), contribution_amount: amount, frequency, withdrawal_delay_days: Number(delayDays) } });
    },
    onSuccess: (createdFund) => { success(); setError(null); refresh(); router.replace({ pathname: '/personal-fund', params: { id: createdFund.id } }); },
    onError: (e) => setError(errorMessage(e, t)),
  });
  const contribute = useMutation({
    mutationFn: () => {
      const amount = parseMoneyInput(contributeAmount);
      if (!fund || !Number.isSafeInteger(amount) || amount <= 0) throw new Error(t('savings.invalidAmount'));
      return api('/savings/contribute', { method: 'POST', headers: { 'Idempotency-Key': moneyKey() }, body: { goal_id: fund.id, amount } });
    },
    onSuccess: () => { success(); setError(null); setContributeAmount('3000'); refresh(); },
    onError: (e) => setError(errorMessage(e, t)),
  });
  const requestWithdrawal = useMutation({
    mutationFn: () => {
      const amount = parseMoneyInput(requestAmount);
      if (!fund || !Number.isSafeInteger(amount) || amount <= 0 || amount > availableBalance) throw new Error(t('savings.invalidWithdrawalRequest'));
      return api(`/savings/goals/${fund.id}/withdrawal-requests`, { method: 'POST', headers: { 'Idempotency-Key': moneyKey() }, body: { amount } });
    },
    onSuccess: () => { success(); setError(null); setRequestAmount(''); refresh(); },
    onError: (e) => setError(errorMessage(e, t)),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api(`/savings/withdrawal-requests/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => { success(); refresh(); }, onError: (e) => setError(errorMessage(e, t)),
  });
  const complete = useMutation({
    mutationFn: (id: string) => api(`/savings/withdrawal-requests/${id}/complete`, { method: 'POST' }),
    onSuccess: () => { success(); refresh(); }, onError: (e) => setError(errorMessage(e, t)),
  });
  if (savings.isLoading || requests.isLoading) return <Loading />;
  if (savings.error || requests.error || !savings.data || !requests.data) return <Screen><Header title={t('savings.personalFund')} back /><ErrorState message={errorMessage(savings.error ?? requests.error, t)} onRetry={() => { void savings.refetch(); void requests.refetch(); }} /></Screen>;
  if (fundId && !fund) return <Screen><Header title={t('savings.personalFund')} back /><EmptyState title={t('savings.notFound')} /></Screen>;

  return <Screen bottomPad={50} onRefresh={() => { void savings.refetch(); void requests.refetch(); }} refreshing={savings.isRefetching || requests.isRefetching}>
    <Header title={t('savings.personalFund')} subtitle={t('savings.personalFundSubtitle')} back />
    {!fund ? <>
      <EmptyState icon="wallet-outline" title={t('savings.setupPersonalFund')} body={t('savings.personalFundHint')} />
      <Card className="gap-3">
        <Field label={t('savings.goalName')} value={name} onChangeText={setName} />
        <MoneyField label={t('savings.weeklyPlanLabel')} value={weeklyPlan} onChangeText={setWeeklyPlan} />
        <Dropdown label={t('savings.contributionFrequency')} placeholder={t('savings.contributionFrequency')} value={frequency} options={(['daily', 'weekly', 'monthly'] as const).map((value) => ({ value, label: t(`savings.frequency.${value}`) }))} onChange={(value) => setFrequency(value as 'daily' | 'weekly' | 'monthly')} />
        <Dropdown label={t('savings.withdrawalDelay')} placeholder={t('savings.withdrawalDelay')} value={delayDays} options={[1, 2, 3, 5, 7, 14, 30].map((days) => ({ value: String(days), label: t('savings.days', { count: days }) }))} onChange={setDelayDays} />
        <Text size="xs" muted>{t('savings.manualContributionPlan')}</Text>
        <ErrorText message={error} />
        <Button title={t('savings.createPersonalFund')} loading={create.isPending} onPress={() => create.mutate()} />
      </Card>
    </> : <>
      <Hero colors={['#14532D', '#166534']}>
        <Text size="sm" color="#DCFCE7">{t('savings.personalFundBalance')}</Text>
        <Text size="xxl" serif color="#FFFFFF">{formatNumber(fund.balance)} FCFA</Text>
        <Text size="sm" color="#DCFCE7">{t('savings.planSummary', { amount: formatNumber(fund.contribution_amount), frequency: t(`savings.frequency.${fund.frequency}`), days: fund.withdrawal_delay_days })}</Text>
      </Hero>
      <Card className="gap-3">
        <Text weight="700">{t('savings.addToPersonalFund')}</Text>
        <Text size="xs" muted>{t('savings.manualWeeklyPlan')}</Text>
        <MoneyField label={t('savings.amount')} value={contributeAmount} onChangeText={setContributeAmount} />
        <Button title={t('savings.contribute')} variant="ghost" loading={contribute.isPending} onPress={() => contribute.mutate()} />
        <Button title={t('savings.topUpWallet')} icon="wallet-outline" onPress={() => router.push('/wallet')} />
      </Card>
      <Card className="gap-3">
        <Text weight="700">{t('savings.requestWithdrawal')}</Text>
        <Text size="sm" muted>{t('savings.withdrawalDelayHintDays', { days: fund.withdrawal_delay_days })}</Text>
        <Text size="xs" muted>{t('savings.withdrawalAvailable', { amount: formatNumber(availableBalance) })}</Text>
        <MoneyField label={t('savings.amount')} value={requestAmount} onChangeText={setRequestAmount} />
        <ErrorText message={error} />
        <Button title={t('savings.requestWithdrawal')} loading={requestWithdrawal.isPending} onPress={() => requestWithdrawal.mutate()} />
      </Card>
      <SectionHeader title={t('savings.withdrawalRequests')} />
      {fundRequests.length ? fundRequests.map((request) => {
        const ready = request.status === 'pending' && Date.parse(request.available_at) <= clock;
        return <Card key={request.id} className="gap-2.5">
          <Text weight="700">{formatNumber(request.amount)} FCFA · {t(`savings.requestStatus.${request.status}`)}</Text>
          <Text size="xs" muted>{request.status === 'pending' ? t('savings.availableOn', { date: new Date(request.available_at).toLocaleString() }) : request.status === 'completed' ? t('savings.completedOn', { date: new Date(request.completed_at ?? request.available_at).toLocaleString() }) : t('savings.cancelledOn', { date: new Date(request.cancelled_at ?? request.requested_at).toLocaleString() })}</Text>
          {ready ? <Button title={t('savings.moveToWallet')} loading={complete.isPending} onPress={() => complete.mutate(request.id)} /> : null}
          {request.status === 'pending' && !ready ? <Button title={t('savings.cancelRequest')} variant="ghost" loading={cancel.isPending} onPress={() => Alert.alert(t('savings.cancelRequest'), t('savings.cancelRequestConfirm'), [{ text: t('common.cancel'), style: 'cancel' }, { text: t('savings.cancelRequest'), style: 'destructive', onPress: () => cancel.mutate(request.id) }])} /> : null}
        </Card>;
      }) : <EmptyState icon="time-outline" title={t('savings.noWithdrawalRequests')} />}
    </>}
  </Screen>;
}
