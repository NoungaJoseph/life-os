import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { MoneyField } from '../src/components/MoneyField';
import { Button, Card, Chip, Dropdown, EmptyState, ErrorState, ErrorText, Field, Header, Loading, Row, Screen, SectionHeader, Text, success } from '../src/components/ui';
import { TimeField } from '../src/components/TimeField';
import { formatNumber } from '../src/i18n';
import { api } from '../src/lib/api';
import { errorMessage } from '../src/lib/errors';
import { moneyKey } from '../src/lib/savings';
import { useTheme } from '../src/theme/useTheme';

type Budget = { id: string; name: string; category: string; period: string; release_frequency: string; amount: number; release_amount: number; release_time: string; weekdays: number[]; reserved_balance: number };
const DAYS = [0,1,2,3,4,5,6];
const CATEGORIES = ['food','transport','housing','bills','education','business','leisure','other'];

export default function ScheduledBudgetsScreen() {
  const { t } = useTranslation(); const theme = useTheme(); const qc = useQueryClient();
  const query = useQuery({ queryKey: ['scheduled-budgets'], queryFn: () => api<Budget[]>('/scheduled-budgets') });
  const [open, setOpen] = useState(false); const [name, setName] = useState(''); const [category, setCategory] = useState('food');
  const [period, setPeriod] = useState('monthly'); const [cadence, setCadence] = useState('daily'); const [total, setTotal] = useState('');
  const [release, setRelease] = useState(''); const [time, setTime] = useState('07:00'); const [days, setDays] = useState<number[]>([1,2,3,4,5]); const [error, setError] = useState<string|null>(null);
  const [spendingFor, setSpendingFor] = useState<Budget|null>(null); const [spentAmount, setSpentAmount] = useState(''); const [spentDescription, setSpentDescription] = useState('');
  const create = useMutation({ mutationFn: () => {
    const amount = Number(total.replace(/[^\d]/g,'')), releaseAmount = Number(release.replace(/[^\d]/g,''));
    if (!name.trim() || !amount || !releaseAmount || releaseAmount > amount || (cadence !== 'monthly' && !days.length)) throw new Error(t('scheduledBudgets.invalid'));
    return api('/scheduled-budgets', { method:'POST', headers:{ 'Idempotency-Key': moneyKey() }, body:{ name:name.trim(), category, period, release_frequency:cadence, amount, release_amount:releaseAmount, release_time:time, weekdays:days, timezone:Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } });
  }, onSuccess:()=>{success(); setOpen(false); setName('');setTotal('');setRelease('');setError(null);void qc.invalidateQueries({queryKey:['scheduled-budgets']});void qc.invalidateQueries({queryKey:['wallet']});}, onError:e=>setError(errorMessage(e,t)) });
  const releaseNow = useMutation({ mutationFn:(id:string)=>api(`/scheduled-budgets/${id}/release-now`,{method:'POST',body:{}}), onSuccess:()=>{void qc.invalidateQueries({queryKey:['scheduled-budgets']});void qc.invalidateQueries({queryKey:['wallet']});}, onError:e=>setError(errorMessage(e,t)) });
  const recordExpense = useMutation({ mutationFn:()=>{
    const amount=Number(spentAmount.replace(/[^\d]/g,''));
    if(!spendingFor||!amount)throw new Error(t('scheduledBudgets.invalidExpense'));
    const spentOn=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    return api('/expenses',{method:'POST',body:{amount,currency:'XAF',category:spendingFor.category,description:spentDescription.trim()||spendingFor.name,spent_on:spentOn,scheduled_budget_id:spendingFor.id}});
  },onSuccess:()=>{success();setSpendingFor(null);setSpentAmount('');setSpentDescription('');setError(null);void qc.invalidateQueries({queryKey:['finance']});void qc.invalidateQueries({queryKey:['module','expenses']});},onError:e=>setError(errorMessage(e,t))});
  if(query.isLoading)return <Loading/>;
  if(query.error||!query.data)return <Screen><Header title={t('scheduledBudgets.title')} back/><ErrorState message={errorMessage(query.error,t)} onRetry={()=>void query.refetch()}/></Screen>;
  const toggleDay=(day:number)=>setDays((prev)=>prev.includes(day)?prev.filter((d)=>d!==day):[...prev,day]);
  return <Screen bottomPad={50} onRefresh={()=>void query.refetch()} refreshing={query.isRefetching}>
    <Header title={t('scheduledBudgets.title')} subtitle={t('scheduledBudgets.subtitle')} back/>
    <Card className="gap-2"><Text size="sm" muted>{t('scheduledBudgets.explain')}</Text></Card>
    <SectionHeader title={t('scheduledBudgets.yourBudgets')} action={open?t('common.cancel'):t('scheduledBudgets.create')} onAction={()=>{setOpen(!open);setError(null);}}/>
    {open&&<Card className="gap-3">
      <Field label={t('scheduledBudgets.name')} value={name} onChangeText={setName} placeholder={t('scheduledBudgets.nameExample')}/>
      <Dropdown label={t('scheduledBudgets.category')} value={category} placeholder={t('scheduledBudgets.category')} options={CATEGORIES.map(value=>({value,label:t(`modules.opt.${value}`)}))} onChange={setCategory}/>
      <Dropdown label={t('scheduledBudgets.budgetPeriod')} value={period} placeholder={t('scheduledBudgets.budgetPeriod')} options={(['daily','weekly','monthly']).map(value=>({value,label:t(`modules.opt.${value}`)}))} onChange={setPeriod}/>
      <MoneyField label={t('scheduledBudgets.reserve')} value={total} onChangeText={setTotal}/>
      <Dropdown label={t('scheduledBudgets.releaseFrequency')} value={cadence} placeholder={t('scheduledBudgets.releaseFrequency')} options={(['daily','weekly','monthly']).map(value=>({value,label:t(`modules.opt.${value}`)}))} onChange={setCadence}/>
      <MoneyField label={t('scheduledBudgets.releaseAmount')} value={release} onChangeText={setRelease}/>
      <TimeField label={t('scheduledBudgets.time')} value={time} onChange={setTime} required/>
      {cadence !== 'monthly' ? <><Text size="sm" weight="600">{t('scheduledBudgets.days')}</Text><Row>{DAYS.map(d=><Chip key={d} label={t(`scheduledBudgets.day${d}`)} selected={days.includes(d)} onPress={()=>toggleDay(d)}/>)}</Row></> : null}
      <Text size="xs" muted>{t('scheduledBudgets.reserveHint')}</Text><ErrorText message={error}/>
      <Button title={t('scheduledBudgets.save')} loading={create.isPending} onPress={()=>create.mutate()}/>
    </Card>}
    {!query.data.length?<EmptyState icon="wallet-outline" title={t('scheduledBudgets.empty')} body={t('scheduledBudgets.emptyBody')} action={t('scheduledBudgets.create')} onAction={()=>setOpen(true)}/>:query.data.map(b=><Card key={b.id} className="gap-2">
      <View className="flex-row justify-between"><Text weight="700">{b.name}</Text><Text size="sm" color={theme.primary}>{formatNumber(b.reserved_balance)} FCFA {t('scheduledBudgets.reserved')}</Text></View>
      <Text size="sm" muted>{formatNumber(b.release_amount)} FCFA · {t(`modules.opt.${b.release_frequency}`)} · {b.release_time.slice(0,5)}</Text>
      <Text size="xs" muted>{t('scheduledBudgets.totalReserved',{amount:formatNumber(b.amount),period:t(`modules.opt.${b.period}`)})}</Text>
      <Button title={t('scheduledBudgets.releaseNow')} variant="ghost" loading={releaseNow.isPending&&releaseNow.variables===b.id} onPress={()=>releaseNow.mutate(b.id)}/>
      <Button title={t('scheduledBudgets.recordSpending')} variant="ghost" onPress={()=>{setSpendingFor(b);setSpentAmount('');setSpentDescription('');setError(null);}}/>
    </Card>)}
    {spendingFor?<Card className="gap-3">
      <Text weight="700">{t('scheduledBudgets.recordFor',{name:spendingFor.name})}</Text>
      <MoneyField label={t('scheduledBudgets.spentAmount')} value={spentAmount} onChangeText={setSpentAmount}/>
      <Field label={t('scheduledBudgets.description')} value={spentDescription} onChangeText={setSpentDescription} placeholder={spendingFor.name}/>
      <ErrorText message={error}/>
      <Button title={t('scheduledBudgets.saveExpense')} loading={recordExpense.isPending} onPress={()=>recordExpense.mutate()}/>
      <Button title={t('common.cancel')} variant="ghost" onPress={()=>{setSpendingFor(null);setError(null);}}/>
    </Card>:null}
    <ErrorText message={error}/>
  </Screen>;
}
