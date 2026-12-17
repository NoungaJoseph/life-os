import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { DateField } from '../src/components/DateField';
import { MoneyField } from '../src/components/MoneyField';
import type { TFunction } from 'i18next';
import { z } from 'zod';
import { Button, Chip, Dropdown, ErrorText, Field, Header, Row, Screen, Text, success } from '../src/components/ui';
import { api } from '../src/lib/api';
import { errorMessage } from '../src/lib/errors';
import { useGoalsOverview, useRefreshAll } from '../src/lib/hooks';
import { parseMoneyInput } from '../src/lib/moneyInput';
import { LifeArea, Pillar } from '../src/lib/types';

const TYPES = ['long_term', 'annual', 'quarterly', 'monthly', 'weekly', 'daily'] as const;
const FREQUENCIES = ['daily', 'weekdays', 'weekly', 'monthly', 'custom'] as const;
const DAYS: [number, string][] = [[1, 'mon'], [2, 'tue'], [3, 'wed'], [4, 'thu'], [5, 'fri'], [6, 'sat'], [0, 'sun']];

const makeSchema = (t: TFunction) => z.object({
  title: z.string().trim().min(1, t('newGoal.errors.title')).max(200),
  description: z.string().trim().max(4000).optional(),
  goal_type: z.enum(TYPES),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, t('newGoal.errors.date')).optional().or(z.literal('')),
  checkin_frequency: z.enum(FREQUENCIES),
  checkin_days: z.array(z.number()).optional(),
  target_value: z.string().optional(),
  checkin_value: z.string().optional(),
  checkin_day_of_month: z.string().optional(),
  parent_goal_id: z.string().uuid().optional(),
  pillar_id: z.string().uuid(),
  life_area_id: z.string().uuid().optional(),
});
type Form = z.infer<ReturnType<typeof makeSchema>>;

export default function NewGoal() {
  const { t } = useTranslation();
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const refresh = useRefreshAll();
  const goals = useGoalsOverview();
  const pillars = useQuery({ queryKey: ['pillars'], queryFn: () => api<Pillar[]>('/pillars') });
  const areas = useQuery({ queryKey: ['areas'], queryFn: () => api<LifeArea[]>('/life-areas') });
  const [error, setError] = useState<string | null>(null);
  const schema = useMemo(() => makeSchema(t), [t]);
  const { control, handleSubmit, setValue, watch } = useForm<Form>({
    resolver: zodResolver(schema), defaultValues: { title: '', description: '', goal_type: 'monthly', target_date: '', checkin_frequency: 'daily', checkin_days: [], target_value: '', checkin_value: '', checkin_day_of_month: '1' },
  });
  const title = watch('title');
  const type = watch('goal_type');
  const frequency = watch('checkin_frequency');
  const checkinDays = watch('checkin_days') ?? [];
  const parent = watch('parent_goal_id');
  const pillar = watch('pillar_id');
  const area = watch('life_area_id');
  const targetValue = watch('target_value') ?? '';
  const checkinValue = watch('checkin_value') ?? '';
  const checkinDayOfMonth = watch('checkin_day_of_month') ?? '1';
  const linkedAreas = useMemo(() => {
    if (!pillar) return areas.data ?? [];
    return (areas.data ?? []).filter((a) => (a as LifeArea & { life_area_pillars?: { pillar_id: string }[] }).life_area_pillars?.some((link) => link.pillar_id === pillar));
  }, [areas.data, pillar]);
  const selectedPillar = (pillars.data ?? []).find((p) => p.id === pillar);
  const selectedArea = (areas.data ?? []).find((a) => a.id === area);
  const isFinancial = selectedPillar?.slug === 'financial-growth' || selectedArea?.slug === 'finance';

  const create = useMutation({
    mutationFn: (f: Form) => {
      return api<{ id: string }>('/goals', {
        method: 'POST',
        body: {
          title: f.title,
          goal_type: f.goal_type,
          status: 'active',
          measurement_type: isFinancial ? 'currency' : 'percentage',
          ...(isFinancial ? { target_value: parseMoneyInput(f.target_value ?? '') } : {}),
          ...(isFinancial ? { checkin_value: parseMoneyInput(f.checkin_value ?? '') } : {}),
          ...(f.checkin_frequency === 'monthly' ? { checkin_day_of_month: Number(f.checkin_day_of_month ?? '1') } : {}),
          checkin_frequency: f.checkin_frequency,
          ...(f.checkin_days?.length ? { checkin_days: f.checkin_days } : {}),
          ...(f.description ? { description: f.description } : {}),
          ...(f.target_date ? { target_date: f.target_date } : {}),
          ...(f.parent_goal_id ? { parent_goal_id: f.parent_goal_id } : {}),
          pillar_id: f.pillar_id,
          ...(f.life_area_id ? { life_area_id: f.life_area_id } : {}),
        },
      });
    },
    onSuccess: (g) => {
      success();
      void refresh();
      if (from === 'vault') router.back();
      else router.replace({ pathname: '/goal/[id]', params: { id: g.id } });
    },
    onError: (e) => setError(errorMessage(e, t)),
  });

  const submit = handleSubmit((f) => {
    if ((f.checkin_frequency === 'weekly' || f.checkin_frequency === 'custom') && !f.checkin_days?.length) return setError(t('newGoal.errors.pickDay'));
    if (isFinancial && !(parseMoneyInput(f.target_value ?? '') > 0)) return setError(t('newGoal.errors.target'));
    if (isFinancial && !(parseMoneyInput(f.checkin_value ?? '') > 0)) return setError(t('newGoal.errors.contribution'));
    setError(null);
    create.mutate(f);
  });

  const parents = (goals.data ?? []).filter((g) => g.status === 'active' && TYPES.indexOf(g.goal_type as (typeof TYPES)[number]) < TYPES.indexOf(type));

  return (
    <Screen bottomPad={30}>
      <Header title={t('newGoal.title')} subtitle={t('newGoal.subtitle')} back />
      <Controller control={control} name="title" render={({ field, fieldState }) => (
        <Field label={t('newGoal.goal')} value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} placeholder={t('newGoal.goalPlaceholder')} autoFocus />
      )} />
      {title.trim() ? <Dropdown label={t('newGoal.aspect')} placeholder={t('newGoal.chooseAspect')} value={pillar}
        options={(pillars.data ?? []).map((p) => ({ value: p.id, label: p.name }))}
        onChange={(v) => { setValue('pillar_id', v); setValue('life_area_id', undefined); setValue('target_value', ''); }} /> : null}
      {pillar && linkedAreas.length > 0 ? <Dropdown label={t('newGoal.area')} placeholder={t('newGoal.chooseArea')} value={area}
        options={linkedAreas.map((a) => ({ value: a.id, label: a.name }))} onChange={(v) => setValue('life_area_id', v)} /> : null}
      {pillar ? <Dropdown label={t('newGoal.level')} placeholder={t('newGoal.chooseLevel')} value={type}
        options={TYPES.map((v) => ({ value: v, label: t(`newGoal.types.${v}`) }))}
        onChange={(v) => { setValue('goal_type', v); setValue('parent_goal_id', undefined); }} /> : null}
      {isFinancial ? <MoneyField allowDecimal label={t('newGoal.targetAmount')} value={targetValue} onChangeText={(v) => setValue('target_value', v)} /> : null}
      {isFinancial ? <MoneyField allowDecimal label={t('newGoal.contributionAmount')} value={checkinValue} onChangeText={(v) => setValue('checkin_value', v)} /> : null}
      {pillar ? <><Text size="xs" muted>{t('newGoal.followupHelp')}</Text><Dropdown label={t('newGoal.followupSchedule')} placeholder={t('newGoal.chooseSchedule')} value={frequency}
        options={FREQUENCIES.map((v) => ({ value: v, label: t(`newGoal.frequency.${v}`) }))}
        onChange={(v) => { setValue('checkin_frequency', v); setValue('checkin_days', []); }} /></> : null}
      {(frequency === 'weekly' || frequency === 'custom') && (
        <Row>{DAYS.map(([d, label]) => <Chip key={d} label={t(`newHabit.days.${label}`)} selected={checkinDays.includes(d)} onPress={() => setValue('checkin_days', frequency === 'weekly' ? [d] : checkinDays.includes(d) ? checkinDays.filter((x) => x !== d) : [...checkinDays, d])} />)}</Row>
      )}
      {frequency === 'monthly' ? <Dropdown label={t('newGoal.monthlyDay')} placeholder={t('newGoal.chooseMonthlyDay')} value={checkinDayOfMonth}
        options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: t('newGoal.dayOfMonth', { day: i + 1 }) }))}
        onChange={(v) => setValue('checkin_day_of_month', v)} /> : null}
      {pillar ? <Controller control={control} name="target_date" render={({ field, fieldState }) => (
        <DateField label={t('newGoal.targetDate')} value={field.value ?? ''} onChange={field.onChange} error={fieldState.error?.message} />
      )} /> : null}
      {pillar && parents.length > 0 ? <Dropdown label={t('newGoal.parent')} placeholder={t('newGoal.chooseParent')} value={parent}
        options={parents.slice(0, 20).map((g) => ({ value: g.id, label: g.title }))} onChange={(v) => setValue('parent_goal_id', v)} /> : null}
      {pillar ? <Controller control={control} name="description" render={({ field }) => <Field label={t('newGoal.why')} multiline value={field.value ?? ''} onChangeText={field.onChange} />} /> : null}
      <ErrorText message={error} />
      {pillar ? <Button title={t('newGoal.create')} loading={create.isPending} onPress={() => void submit()} /> : null}
    </Screen>
  );
}
