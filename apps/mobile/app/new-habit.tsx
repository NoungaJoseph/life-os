import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import type { TFunction } from 'i18next';
import { Controller, useForm } from 'react-hook-form';
import { Alert } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { TimeField } from '../src/components/TimeField';
import { Button, Chip, Dropdown, ErrorText, Field, Header, Loading, Row, Screen, Text, success } from '../src/components/ui';
import { api } from '../src/lib/api';
import { errorMessage } from '../src/lib/errors';
import { useRefreshAll } from '../src/lib/hooks';
import { LifeArea } from '../src/lib/types';

const DAYS: [number, string][] = [[1, 'mon'], [2, 'tue'], [3, 'wed'], [4, 'thu'], [5, 'fri'], [6, 'sat'], [0, 'sun']];
const FREQ = ['daily', 'weekdays', 'custom', 'weekly', 'monthly'] as const;

const makeSchema = (t: TFunction) => z.object({
  name: z.string().trim().min(1, t('newHabit.errors.name')).max(120),
  description: z.string().trim().max(1000).optional(),
  frequency: z.enum(['daily', 'weekdays', 'weekly', 'monthly', 'custom']),
  days_of_week: z.array(z.number()).optional(),
  target_per_period: z.number().int().min(1).max(31),
  preferred_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, t('newHabit.errors.time')).optional().or(z.literal('')),
  reminder_enabled: z.boolean(),
  life_area_id: z.string().uuid().optional(),
});
type Form = z.infer<ReturnType<typeof makeSchema>>;
type HabitRow = { id: string; name: string; description: string | null; frequency: Form['frequency']; days_of_week: number[] | null; target_per_period: number; preferred_time: string | null; reminder_enabled: boolean; life_area_id: string | null };

export default function NewHabit() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id: habitId } = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof habitId === 'string' ? habitId : null;
  const refresh = useRefreshAll();
  const areas = useQuery({ queryKey: ['areas'], queryFn: () => api<LifeArea[]>('/life-areas') });
  const habit = useQuery({ queryKey: ['habit', editingId], queryFn: () => api<HabitRow>(`/habits/${editingId}`), enabled: Boolean(editingId) });
  const [error, setError] = useState<string | null>(null);
  const schema = useMemo(() => makeSchema(t), [t]);
  const { control, handleSubmit, setValue, watch, reset } = useForm<Form>({
    resolver: zodResolver(schema), defaultValues: { name: '', description: '', frequency: 'daily', days_of_week: [], target_per_period: 1, preferred_time: '', reminder_enabled: false },
  });
  useEffect(() => {
    if (!habit.data) return;
    reset({ name: habit.data.name, description: habit.data.description ?? '', frequency: habit.data.frequency, days_of_week: habit.data.days_of_week ?? [], target_per_period: habit.data.target_per_period, preferred_time: habit.data.preferred_time ?? '', reminder_enabled: habit.data.reminder_enabled, life_area_id: habit.data.life_area_id ?? undefined });
  }, [habit.data, reset]);
  const freq = watch('frequency');
  const days = watch('days_of_week') ?? [];
  const target = watch('target_per_period');
  const areaId = watch('life_area_id');

  const create = useMutation({
    mutationFn: (f: Form) => api(editingId ? `/habits/${editingId}` : '/habits', { method: editingId ? 'PATCH' : 'POST', body: {
      name: f.name, frequency: f.frequency, target_per_period: f.target_per_period, reminder_enabled: f.reminder_enabled,
      ...(editingId ? { description: f.description || null, days_of_week: f.frequency === 'custom' ? f.days_of_week : null, preferred_time: f.preferred_time || null, life_area_id: f.life_area_id || null } : {}),
      ...(!editingId && f.description ? { description: f.description } : {}),
      ...(!editingId && f.frequency === 'custom' ? { days_of_week: f.days_of_week } : {}),
      ...(!editingId && f.preferred_time ? { preferred_time: f.preferred_time } : {}),
      ...(!editingId && f.life_area_id ? { life_area_id: f.life_area_id } : {}),
    } }),
    onSuccess: () => { success(); void refresh(); router.back(); },
    onError: (e) => setError(errorMessage(e, t)),
  });
  const remove = useMutation({ mutationFn: () => api(`/habits/${editingId}`, { method: 'DELETE' }), onSuccess: () => { success(); void refresh(); router.back(); }, onError: (e) => setError(errorMessage(e, t)) });

  const submit = handleSubmit((f) => {
    if (f.frequency === 'custom' && !(f.days_of_week?.length)) return setError(t('newHabit.errors.pickDay'));
    setError(null);
    create.mutate(f);
  });

  if (editingId && habit.isLoading) return <Screen><Header title={t('newHabit.editTitle')} back /><Loading /></Screen>;
  if (editingId && (habit.error || !habit.data)) return <Screen><Header title={t('newHabit.editTitle')} back /><ErrorText message={errorMessage(habit.error, t)} /><Button title={t('common.retry')} variant="ghost" onPress={() => void habit.refetch()} /></Screen>;

  return (
    <Screen bottomPad={30}>
      <Header title={editingId ? t('newHabit.editTitle') : t('newHabit.title')} subtitle={t('newHabit.subtitle')} back />
      <Controller control={control} name="name" render={({ field, fieldState }) => (
        <Field label={t('newHabit.habit')} value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} placeholder={t('newHabit.habitPlaceholder')} autoFocus />
      )} />
      <Dropdown label={t('newHabit.often')} value={freq} placeholder={t('newHabit.often')} options={FREQ.map((value) => ({ value, label: t(`newHabit.freq.${value}`) }))} onChange={(value) => setValue('frequency', value)} />
      {freq === 'custom' && (
        <Row>{DAYS.map(([d, l]) => <Chip key={d} label={t(`newHabit.days.${l}`)} selected={days.includes(d)} onPress={() => setValue('days_of_week', days.includes(d) ? days.filter((x) => x !== d) : [...days, d])} />)}</Row>
      )}
      {(freq === 'weekly' || freq === 'monthly') && (
        <>
          <Dropdown label={freq === 'weekly' ? t('newHabit.timesPerWeek') : t('newHabit.timesPerMonth')} value={String(target)} placeholder={t('newHabit.timesPerWeek')} options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: String(n) }))} onChange={(value) => setValue('target_per_period', Number(value))} />
        </>
      )}
      <Controller control={control} name="preferred_time" render={({ field, fieldState }) => (
        <TimeField label={t('newHabit.preferredTime')} value={field.value ?? ''} onChange={field.onChange} error={fieldState.error?.message} />
      )} />
      <Chip label={t('newHabit.reminderEnabled')} selected={watch('reminder_enabled')} onPress={() => setValue('reminder_enabled', !watch('reminder_enabled'))} />
      {(areas.data ?? []).length > 0 && (
        <Dropdown label={t('newHabit.area')} value={areaId} placeholder={t('newHabit.noArea')} options={[{ value: '', label: t('newHabit.noArea') }, ...(areas.data ?? []).map((area) => ({ value: area.id, label: area.name }))]} onChange={(value) => setValue('life_area_id', value || undefined)} />
      )}
      <Controller control={control} name="description" render={({ field }) => <Field label={t('newHabit.why')} multiline value={field.value ?? ''} onChangeText={field.onChange} />} />
      <ErrorText message={error} />
      <Button title={t(editingId ? 'newHabit.saveChanges' : 'newHabit.create')} loading={create.isPending} onPress={() => void submit()} />
      {editingId ? <Button title={t('newHabit.delete')} variant="ghost" loading={remove.isPending} onPress={() => Alert.alert(t('newHabit.deleteTitle'), t('newHabit.deleteConfirm'), [{ text: t('common.cancel'), style: 'cancel' }, { text: t('newHabit.delete'), style: 'destructive', onPress: () => remove.mutate() }])} /> : null}
    </Screen>
  );
}
