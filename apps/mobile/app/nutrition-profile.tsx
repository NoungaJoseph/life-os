import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, Dropdown, ErrorState, ErrorText, Field, Header, Loading, Screen, Text } from '../src/components/ui';
import { api } from '../src/lib/api';
import { errorMessage } from '../src/lib/errors';

type Settings = { age_years?: number; sex?: 'female'|'male'; height_cm?: number; weight_kg?: number; activity?: 'low'|'light'|'moderate'|'high'; calorie_target_kcal?: number; protein_target_g?: number; carbs_target_g?: number; fat_target_g?: number };
const DEFAULTS: Settings = { activity: 'light' };

export default function NutritionProfileScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['module-settings','nutrition'], queryFn: () => api<{ settings: Settings }>('/module-settings/nutrition') });
  const [draft, setDraft] = useState<Settings | null>(null);
  const value = { ...DEFAULTS, ...(query.data?.settings ?? {}), ...(draft ?? {}) };
  const set = (key: keyof Settings, next: string) => setDraft((current) => ({ ...(current ?? value), [key]: ['age_years','height_cm','weight_kg','calorie_target_kcal','protein_target_g','carbs_target_g','fat_target_g'].includes(key) ? (next === '' ? undefined : Number(next)) : next } as Settings));
  const save = useMutation({
    mutationFn: (settings: Settings) => api('/module-settings/nutrition', { method: 'PUT', body: { settings } }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['module-settings','nutrition'] }); void qc.invalidateQueries({ queryKey: ['module-followup-today'] }); setDraft(null); },
  });
  const suggest = () => {
    const age = Number(value.age_years), height = Number(value.height_cm), weight = Number(value.weight_kg);
    const validProfile = [age, height, weight].every(Number.isFinite) && age >= 18 && age <= 100 && height >= 100 && height <= 250 && weight >= 30 && weight <= 350 && Boolean(value.sex);
    if (!validProfile) return;
    const base = 10 * weight + 6.25 * height - 5 * age + (value.sex === 'male' ? 5 : -161);
    const factor = value.activity === 'high' ? 1.725 : value.activity === 'moderate' ? 1.55 : value.activity === 'light' ? 1.375 : 1.2;
    const calories = Math.round(base * factor);
    const protein = Math.round(weight * (age >= 65 ? 1 : 0.8));
    setDraft({ ...value, calorie_target_kcal: calories, protein_target_g: protein, carbs_target_g: Math.round(calories * 0.5 / 4), fat_target_g: Math.round(calories * 0.3 / 9) });
  };
  if (query.isLoading) return <Loading />;
  if (query.error) return <Screen><Header title={t('nutritionProfile.title')} back /><ErrorState message={errorMessage(query.error,t)} onRetry={() => void query.refetch()} /></Screen>;
  return <Screen bottomPad={40}>
    <Header title={t('nutritionProfile.title')} subtitle={t('nutritionProfile.subtitle')} back />
    <Card className="gap-3">
      <Text weight="700">{t('nutritionProfile.aboutYou')}</Text>
      <Field label={t('nutritionProfile.age')} value={value.age_years ? String(value.age_years) : ''} onChangeText={(v) => set('age_years',v)} keyboardType="number-pad" />
      <Dropdown label={t('nutritionProfile.sex')} value={value.sex} placeholder={t('nutritionProfile.choose')} options={[{value:'female',label:t('nutritionProfile.female')},{value:'male',label:t('nutritionProfile.male')}]} onChange={(v) => set('sex',v)} />
      <Field label={t('nutritionProfile.height')} value={value.height_cm ? String(value.height_cm) : ''} onChangeText={(v) => set('height_cm',v)} keyboardType="decimal-pad" />
      <Field label={t('nutritionProfile.weight')} value={value.weight_kg ? String(value.weight_kg) : ''} onChangeText={(v) => set('weight_kg',v)} keyboardType="decimal-pad" />
      <Dropdown label={t('nutritionProfile.activity')} value={value.activity} placeholder={t('nutritionProfile.choose')} options={(['low','light','moderate','high'] as const).map((v) => ({value:v,label:t(`nutritionProfile.activityLevels.${v}`)}))} onChange={(v) => set('activity',v)} />
      <Text size="xs" muted>{t('nutritionProfile.profileNote')}</Text>
    </Card>
    <Card className="gap-3">
      <Text weight="700">{t('nutritionProfile.dailyTargets')}</Text>
      {([['calorie_target_kcal','calories'],['protein_target_g','protein'],['carbs_target_g','carbs'],['fat_target_g','fat']] as const).map(([key,label]) => <Field key={key} label={t(`nutritionProfile.${label}`)} value={value[key] ? String(value[key]) : ''} onChangeText={(v) => set(key,v)} keyboardType="decimal-pad" />)}
      <Button title={t('nutritionProfile.suggest')} variant="ghost" onPress={suggest} />
      <ErrorText message={save.error ? errorMessage(save.error,t) : null} />
      <Button title={t('nutritionProfile.save')} loading={save.isPending} onPress={() => save.mutate(value)} />
    </Card>
  </Screen>;
}
