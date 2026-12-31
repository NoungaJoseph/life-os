import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, View } from 'react-native';
import { Button, Card, Check, Dropdown, EmptyState, ErrorState, ErrorText, FadeIn, Field, Header, IconBadge, Loading, Press, ProgressBar, Row, Screen, Text, success } from '../../src/components/ui';
import { DateField } from '../../src/components/DateField';
import { MoneyField } from '../../src/components/MoneyField';
import { TimeField } from '../../src/components/TimeField';
import { api } from '../../src/lib/api';
import { formatNumber } from '../../src/i18n';
import { errorMessage } from '../../src/lib/errors';
import { FieldDef, findModule } from '../../src/lib/modules';
import { parseMoneyInput } from '../../src/lib/moneyInput';
import { spacing } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';

const todayStr = () => new Date().toISOString().slice(0, 10);
const firstOfMonth = () => `${todayStr().slice(0, 7)}-01`;
const initial = (f: FieldDef): string | boolean => {
  if (f.type === 'toggle') return Boolean(f.default);
  if (f.default === 'FIRST_OF_MONTH') return firstOfMonth();
  if (f.default !== undefined) return String(f.default);
  return f.type === 'date' && f.today ? todayStr() : '';
};

/** Grocery items belong to a list; keep it simple with one default list that is created on first use. */
async function ensureGroceryList(name: string): Promise<string> {
  const lists = await api<{ id: string }[]>('/grocery-lists');
  if (lists.length) return lists[0].id;
  return (await api<{ id: string }>('/grocery-lists', { method: 'POST', body: { name, kind: 'weekly' } })).id;
}

export default function ModuleScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const def = findModule(String(key));
  const t = useTheme();
  const { t: tr } = useTranslation();
  const qc = useQueryClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [vals, setVals] = useState<Record<string, string | boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const estimate = useMutation({
    mutationFn: () => api<{ calories_kcal: number; protein_g: number; carbs_g: number; fat_g: number; assumption: string }>('/ai/nutrition-estimate', { method: 'POST', body: { description: String(vals.description ?? '') } }),
    onSuccess: (result) => { setVals((s) => ({ ...s, calories_kcal: String(result.calories_kcal), protein_g: String(result.protein_g), carbs_g: String(result.carbs_g), fat_g: String(result.fat_g), nutrition_note: result.assumption })); setError(null); },
    onError: (e) => setError(errorMessage(e, tr)),
  });
  const workoutOptions = useQuery({ queryKey: ['module', 'workout-routines'], queryFn: () => api<any[]>('/workouts?pageSize=200'), enabled: def?.key === 'workoutLogs' });
  const mealOptions = useQuery({ queryKey: ['module','meal-ideas'], queryFn: () => api<any[]>('/meals?pageSize=200'), enabled: def?.key === 'foodLogs' });
  const inventoryOptions = useQuery({ queryKey: ['module','food-inventory'], queryFn: () => api<any[]>('/food-inventory?pageSize=200'), enabled: def?.key === 'grocery' });
  const tracking = useQuery({ queryKey: ['module-followup-today'], queryFn: () => api<any>('/modules/follow-up/today'), enabled: ['water','foodLogs','workouts','workoutLogs','projects','work','grocery','inventory'].includes(def?.key ?? '') });
  const waterSettings = useQuery({ queryKey: ['module-settings','water'], queryFn: () => api<{ settings: { target_ml?: number } }>('/module-settings/water'), enabled: def?.key === 'water' });
  const [waterTargetInput, setWaterTargetInput] = useState('');
  const [workoutTargetInput, setWorkoutTargetInput] = useState('');
  const saveWaterTarget = useMutation({
    mutationFn: () => { const n = parseMoneyInput(waterTargetInput); if (!Number.isSafeInteger(n) || n < 250 || n > 10000) throw new Error(tr('modules.water.invalidTarget')); return api('/module-settings/water', { method: 'PUT', body: { settings: { target_ml: n } } }); },
    onSuccess: () => { success(); void qc.invalidateQueries({ queryKey: ['module-settings','water'] }); void qc.invalidateQueries({ queryKey: ['module-followup-today'] }); setWaterTargetInput(''); },
    onError: (e) => setError(errorMessage(e, tr)),
  });
  const quickWater = useMutation({
    mutationFn: (amount_ml: number) => api('/water-logs', { method: 'POST', body: { amount_ml, logged_on: todayStr() } }),
    onSuccess: () => { success(); void qc.invalidateQueries({ queryKey: ['module-followup-today'] }); void qc.invalidateQueries({ queryKey: ['module', 'water'] }); },
    onError: (e) => setError(errorMessage(e, tr)),
  });
  const saveWorkoutTarget = useMutation({
    mutationFn: () => { const n = parseMoneyInput(workoutTargetInput); if (!Number.isSafeInteger(n) || n < 1 || n > 14) throw new Error(tr('modules.workoutLogs.invalidTarget')); return api('/module-settings/workouts', { method: 'PUT', body: { settings: { target_weekly: n } } }); },
    onSuccess: () => { success(); void qc.invalidateQueries({ queryKey: ['module-followup-today'] }); setWorkoutTargetInput(''); },
    onError: (e) => setError(errorMessage(e, tr)),
  });

  const list = useQuery({ queryKey: ['module', def?.key], enabled: !!def, queryFn: () => api<any[]>(`/${def!.path}?pageSize=200${def!.query?.replace('&pageSize=200', '') ?? ''}`) });
  const reload = () => { void qc.invalidateQueries({ queryKey: ['module', def?.key] }); void qc.invalidateQueries({ queryKey: ['module-followup-today'] }); void qc.invalidateQueries({ queryKey: ['finance'] }); void qc.invalidateQueries({ queryKey: ['dashboard'] }); };

  const add = useMutation({
    mutationFn: async () => {
      const body: Record<string, unknown> = {};
      for (const f of def!.fields) {
        if (def!.key === 'savingsGoals' && f.key === 'monthly_contribution' && vals.kind !== 'health') continue;
        const v = vals[f.key] ?? initial(f);
        if (f.type === 'toggle') { body[f.key] = v === true; continue; }
        if (v === '' || v === undefined) { if (f.required) throw new Error(tr('modules.required', { label: tr(f.label) })); continue; }
        if (f.type === 'number' || f.type === 'money') { const n = parseMoneyInput(String(v)); if (Number.isNaN(n)) throw new Error(tr('modules.mustBeNumber', { label: tr(f.label) })); body[f.key] = n; }
        else body[f.key] = String(v).trim();
      }
      if (def!.key === 'savingsGoals' && vals.kind === 'health' && !(Number(body.monthly_contribution) > 0)) {
        throw new Error(tr('modules.savingsGoals.monthlyRequired'));
      }
      if (def!.key === 'grocery') body.list_id = await ensureGroceryList(tr('ui.shoppingList'));
      return api(`/${def!.path}`, { method: 'POST', body });
    },
    onSuccess: () => { success(); setOpen(false); setVals({}); setError(null); reload(); },
    onError: (e) => setError(e instanceof Error && !('code' in e) ? e.message : errorMessage(e, tr)),
  });
  const patch = useMutation({ mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => api(`/${def!.path}/${id}`, { method: 'PATCH', body }), onSettled: reload });
  const del = useMutation({ mutationFn: (id: string) => api(`/${def!.path}/${id}`, { method: 'DELETE' }), onSettled: reload });

  if (!def) return <Screen><ErrorState message={tr('modules.notFound')} /></Screen>;
  const confirmDelete = (id: string, label: string) => {
    if (Platform.OS === 'web') { if (window.confirm(tr('modules.deleteConfirm', { label }))) del.mutate(id); return; }
    Alert.alert(tr('modules.deleteTitle'), tr('modules.deleteConfirm', { label }), [{ text: tr('common.cancel'), style: 'cancel' }, { text: tr('common.delete'), style: 'destructive', onPress: () => del.mutate(id) }]);
  };
  const set = (k: string, v: string | boolean) => setVals((s) => ({ ...s, [k]: v }));

  return (
    <Screen bottomPad={40} onRefresh={() => { void list.refetch(); }} refreshing={list.isRefetching}>
      <Header title={tr(def.title)} subtitle={tr(def.subtitle)} back right={def.key === 'water' ? undefined : (
        <Press label={open ? tr('modules.closeForm') : tr('modules.addTo', { title: tr(def.title) })} onPress={() => { setOpen((o) => !o); setError(null); }}>
          <IconBadge icon={open ? 'close' : 'add'} tone="accent" />
        </Press>)} />

      {def.key === 'water' ? (() => {
        const target = Number(waterSettings.data?.settings.target_ml ?? 2000);
        const consumed = Number(tracking.data?.water?.consumed_ml ?? 0);
        return <Card className="gap-3">
          <View className="flex-row items-center justify-between"><Text weight="700">{tr('modules.water.today')}</Text><Text size="sm" muted>{formatNumber(consumed)} / {formatNumber(target)} ml</Text></View>
          <ProgressBar value={target ? consumed / target : 0} tone={consumed >= target ? 'success' : 'info'} />
          <Text size="xs" muted>{tr('modules.water.targetBody')}</Text>
          <Row><Button title={tr('modules.water.addGlass')} icon="water-outline" variant="ghost" loading={quickWater.isPending} onPress={() => quickWater.mutate(250)} /><Button title={tr('modules.water.addLargeGlass')} icon="water" variant="ghost" loading={quickWater.isPending} onPress={() => quickWater.mutate(350)} /></Row>
          <View className="flex-row items-center gap-2"><View className="flex-1"><Field label={tr('modules.water.setTarget')} value={waterTargetInput} onChangeText={setWaterTargetInput} keyboardType="number-pad" placeholder={String(target)} /></View><Button title={tr('modules.water.saveTarget')} loading={saveWaterTarget.isPending} onPress={() => saveWaterTarget.mutate()} /></View>
          <ErrorText message={error} />
        </Card>;
      })() : null}

      {tracking.data && ['projects','work','grocery','inventory','foodLogs','workoutLogs'].includes(def.key) ? <Card className="gap-1">
        <Text size="sm" weight="700">{tr('modules.followUp.title')}</Text>
        {def.key === 'projects' ? <Text size="sm" muted>{tr('modules.followUp.projectTasks', { count: tracking.data.projects.overdue_tasks.length })}</Text> : null}
        {def.key === 'work' ? <Text size="sm" muted>{tr('modules.followUp.work', { count: tracking.data.work.due.length })}</Text> : null}
        {def.key === 'grocery' ? <Text size="sm" muted>{tr('modules.followUp.grocery', { count: tracking.data.grocery.outstanding.length })}</Text> : null}
        {def.key === 'inventory' ? <Text size="sm" muted>{tr('modules.followUp.inventory', { count: tracking.data.inventory.expiring_soon.length })}</Text> : null}
        {def.key === 'foodLogs' ? <Text size="sm" muted>{tr('modules.followUp.food', { count: tracking.data.food_logs.count })}</Text> : null}
        {def.key === 'workoutLogs' ? <Text size="sm" muted>{tr('modules.followUp.workout', { count: tracking.data.workouts.done_this_week, target: tracking.data.workouts.target_weekly })}</Text> : null}
      </Card> : null}

      {def.key === 'workoutLogs' && tracking.data ? <Card className="gap-3">
        <View className="flex-row justify-between"><Text weight="700">{tr('modules.workoutLogs.weeklyTarget')}</Text><Text size="sm" muted>{tracking.data.workouts.done_this_week} / {tracking.data.workouts.target_weekly}</Text></View>
        <ProgressBar value={tracking.data.workouts.done_this_week / tracking.data.workouts.target_weekly} tone="success" />
        <View className="flex-row items-end gap-2"><View className="flex-1"><Field label={tr('modules.workoutLogs.setWeeklyTarget')} value={workoutTargetInput} onChangeText={setWorkoutTargetInput} keyboardType="number-pad" placeholder={String(tracking.data.workouts.target_weekly)} /></View><Button title={tr('modules.workoutLogs.saveTarget')} loading={saveWorkoutTarget.isPending} onPress={() => saveWorkoutTarget.mutate()} /></View>
        <ErrorText message={error} />
      </Card> : null}

      {def.key === 'foodLogs' && tracking.data ? <Card className="gap-3">
        <View className="flex-row items-center justify-between"><Text weight="700">{tr('nutritionProfile.today')}</Text><Button title={tr('nutritionProfile.open')} variant="ghost" onPress={() => router.push('/nutrition-profile')} /></View>
        {([['calories_kcal','calorie_target_kcal','calories','kcal'],['protein_g','protein_target_g','protein','g'],['carbs_g','carbs_target_g','carbs','g'],['fat_g','fat_target_g','fat','g']] as const).map(([actual,target,key,unit]) => {
          const used = Number(tracking.data.food_logs.nutrition[actual] ?? 0);
          const goal = Number(tracking.data.food_logs.targets[target] ?? 0);
          return <View key={actual} className="gap-1"><View className="flex-row justify-between"><Text size="sm">{tr(`nutritionProfile.${key}`)}</Text><Text size="sm" muted>{formatNumber(used)}{goal ? ` / ${formatNumber(goal)}` : ''} {unit}</Text></View>{goal ? <ProgressBar value={used / goal} tone="success" height={5} /> : null}</View>;
        })}
        <Text size="xs" muted>{tr('nutritionProfile.estimateNote')}</Text>
      </Card> : null}

      {open && def.key !== 'water' && (
        <FadeIn>
          <Card className="gap-[16px]">
            {def.key === 'budgets' ? <Text size="sm" muted>{tr('modules.budgets.howItWorks')}</Text> : null}
            {def.key === 'grocery' && (inventoryOptions.data ?? []).length ? <Card className="gap-1"><Text size="sm" weight="700">{tr('modules.grocery.useInventory')}</Text><Text size="xs" muted>{(inventoryOptions.data ?? []).slice(0,5).map((item) => `${item.name}${item.quantity ? ` (${item.quantity})` : ''}`).join(' · ')}</Text></Card> : null}
            {def.fields.map((f) => {
              if (def.key === 'foodLogs' && f.key === 'nutrition_note' && !vals.nutrition_note) return null;
              if (def.key === 'foodLogs' && f.key === 'meal_type' && mealOptions.data?.length) {
                const merged = [...(f.options ?? []).map(([value,label]) => ({ value, label: tr(label) })), ...mealOptions.data.map((meal) => ({ value: `saved:${meal.id}`, label: meal.name }))];
                return <Dropdown key={f.key} label={tr(f.label)} value={String(vals.meal_type ?? initial(f))} placeholder={tr(f.label)} options={merged} onChange={(value) => {
                  if (value.startsWith('saved:')) { const meal = mealOptions.data?.find((item) => item.id === value.slice(6)); setVals((s) => ({ ...s, meal_type: 'lunch', description: meal ? `${meal.name}${meal.ingredients ? `: ${meal.ingredients}` : ''}` : '' })); }
                  else set(f.key, value);
                }} />;
              }
              if (def.key === 'savingsGoals' && f.key === 'monthly_contribution' && vals.kind !== 'health') return null;
              if (def.key === 'workoutLogs' && f.key === 'name' && vals.workout_id) return null;
              const v = vals[f.key] ?? initial(f);
              if (f.type === 'select') {
                const options = def.key === 'workoutLogs' && f.key === 'workout_id'
                  ? [{ value: '', label: tr('modules.workoutLogs.customRoutine') }, ...(workoutOptions.data ?? []).map((routine) => ({ value: routine.id, label: `${routine.name} · ${tr(`modules.opt.${routine.kind}`, { defaultValue: routine.kind })}` }))]
                  : f.options!.map(([value, label]) => ({ value, label: tr(label) }));
                return <Dropdown key={f.key} label={tr(f.label)} value={String(v)} placeholder={tr(f.label)} options={options} onChange={(value) => {
                  if (def.key === 'workoutLogs' && f.key === 'workout_id') {
                    const routine = workoutOptions.data?.find((item) => item.id === value);
                    setVals((s) => ({ ...s, workout_id: value, name: routine?.name ?? '', kind: routine?.kind ?? '', duration_min: routine?.duration_min ? String(routine.duration_min) : '', reps_completed: routine?.target_reps ? String(routine.target_reps) : '' }));
                  } else set(f.key, value);
                }} />;
              }
              if (f.type === 'toggle') return (
                <Row key={f.key}><Check checked={v === true} onPress={() => set(f.key, v !== true)} label={tr(f.label)} /><Text>{tr(f.label)}</Text></Row>);
              if (f.type === 'date') return <DateField key={f.key} label={tr(f.label)} value={String(v)} onChange={(date) => set(f.key, date)} required={f.required} />;
              if (f.type === 'time') return <TimeField key={f.key} label={tr(f.label)} value={String(v)} onChange={(time) => set(f.key, time)} required={f.required} />;
              if (f.type === 'money') return <MoneyField key={f.key} allowDecimal label={tr(f.label)} value={String(v)} onChangeText={(x) => set(f.key, x)} placeholder={f.placeholder ? tr(f.placeholder) : undefined} />;
              return <Field key={f.key} label={tr(f.label)} value={String(v)} onChangeText={(x) => set(f.key, x)} multiline={f.type === 'multiline'}
                keyboardType={f.type === 'number' ? 'decimal-pad' : 'default'} placeholder={f.placeholder ? tr(f.placeholder) : undefined} autoCapitalize={f.type === 'text' || f.type === 'multiline' ? 'sentences' : 'none'} />;
            })}
            {def.key === 'foodLogs' ? <Button title={tr('nutritionProfile.estimate')} variant="ghost" loading={estimate.isPending} onPress={() => { if (!String(vals.description ?? '').trim()) { setError(tr('nutritionProfile.describeMeal')); return; } estimate.mutate(); }} /> : null}
            {def.key === 'savingsGoals' && vals.kind === 'health' ? <View className="gap-1 rounded-xl border border-primary/30 bg-primary/10 p-3">
              <Text size="sm" weight="700">{tr('modules.savingsGoals.healthExplainTitle')}</Text>
              <Text size="sm" muted>{tr('modules.savingsGoals.healthExplainBody')}</Text>
            </View> : null}
            <ErrorText message={error} />
            <Button title={tr('modules.save')} loading={add.isPending} onPress={() => add.mutate()} />
          </Card>
        </FadeIn>
      )}

      {def.key === 'budgets' && !open ? <Text size="sm" muted>{tr('modules.budgets.howItWorks')}</Text> : null}

      {list.isLoading ? <Loading /> : list.error ? <ErrorState message={errorMessage(list.error, tr)} onRetry={() => void list.refetch()} />
        : (list.data ?? []).length === 0 ? (def.key === 'water' ? null : <EmptyState icon={def.icon} title={tr('modules.emptyTitle', { title: tr(def.title).toLowerCase() })} body={tr(def.emptyBody)} action={tr('modules.addFirst')} onAction={() => setOpen(true)} />)
        : (list.data ?? []).map((r, i) => {
          const label = String(r[def.titleKey] ?? tr(def.title));
          const locked = def.readOnlyBuiltIn && !r.user_id;
          const done = def.doneValue?.(r) ?? false;
          return (
            <FadeIn key={r.id} delay={Math.min(i, 8) * 25}>
              <Card onPress={def.key === 'projects' ? () => router.push(`/project/${r.id}`) : undefined}>
                <View className="flex-row items-center gap-[16px]">
                  {def.donePatch && <Check checked={done} label={tr('modules.toggle', { label })} onPress={() => patch.mutate({ id: r.id, body: def.donePatch!(!done) })} />}
                  <View className="flex-1 gap-[2px]">
                    <Text weight="600" style={done ? { textDecorationLine: 'line-through', opacity: 0.6 } : undefined}>{label}</Text>
                    {def.meta && <Text size="sm" muted>{def.meta(r, tr)}</Text>}
                    {def.key === 'workouts' && r.instructions ? <Text size="sm" muted>{r.instructions}</Text> : null}
                  </View>
                  {!locked && <Press label={tr('modules.deleteLabel', { label })} onPress={() => confirmDelete(r.id, label)}><Ionicons name="trash-outline" size={20} color={t.textSecondary} /></Press>}
                </View>
              </Card>
            </FadeIn>
          );
        })}
    </Screen>
  );
}
