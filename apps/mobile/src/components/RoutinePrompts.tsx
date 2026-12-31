import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Modal, Platform, Pressable, View } from 'react-native';
import { api } from '../lib/api';
import { addDays } from '../lib/dates';
import { errorMessage } from '../lib/errors';
import { isEveningPromptDue, syncEveningCheckinNotification, useEveningCheckinState } from '../lib/eveningCheckin';
import { localDateKey } from '../lib/eveningCheckinLogic';
import { makeEventReminderCopy, syncCalendarEventNotifications } from '../lib/eventNotifications';
import { syncGoalNotifications } from '../lib/goalNotifications';
import { syncHabitNotifications, ReminderHabit } from '../lib/habitNotifications';
import { syncTaskNotifications, ReminderTask } from '../lib/taskNotifications';
import { ensureLocalNotificationPermission } from '../lib/notificationsSetup';
import { enablePush } from '../lib/push';
import {
  MealSlot,
  activeMealSlot,
  shouldPromptMealFollowUp,
  shouldPromptMorningPlan,
} from '../lib/routineLogic';
import {
  dismissMealSlotToday,
  dismissMorningToday,
  loadRoutineState,
  markMorningPlanDone,
  snoozeMealFollowUp,
  snoozeMorning,
  syncRoutineNotifications,
  useRoutineState,
} from '../lib/routineNotifications';
import { CalendarEvent, GoalView } from '../lib/types';
import { useTheme } from '../theme/useTheme';
import { Button, Chip, ErrorText, Field, IconBadge, Row, Text, success } from './ui';

type MealPlan = { id: string; meal_id: string | null; meal_type: string; custom_name: string | null };
type FoodLog = { id: string; meal_type: string; description: string };
type SavedMeal = { id: string; name: string; meal_type: string };

export function RoutinePrompts({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const routine = useRoutineState();
  const evening = useEveningCheckinState();
  const [tick, setTick] = useState(() => Date.now());
  const [customMeal, setCustomMeal] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [permReady, setPermReady] = useState(false);

  useEffect(() => {
    void loadRoutineState();
  }, []);

  useEffect(() => {
    if (!active || !routine.loaded) return;
    let cancelled = false;
    void (async () => {
      const perm = await ensureLocalNotificationPermission({ requestIfNeeded: true, onceOnly: true });
      if (cancelled || perm !== 'granted') return;
      setPermReady(true);
      await Promise.all([
        syncEveningCheckinNotification(t('eveningCheckin.notifTitle'), t('eveningCheckin.notifBody')),
        enablePush().catch(() => undefined),
      ]);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, routine.loaded]);

  useEffect(() => {
    if (!active || !routine.loaded) return;
    void syncRoutineNotifications({
      channelName: t('ui.push.channel'),
      morningTitle: t('routine.notif.morningTitle'),
      morningBody: t('routine.notif.morningBody'),
      breakfastTitle: t('routine.notif.breakfastTitle'),
      breakfastBody: t('routine.notif.breakfastBody'),
      lunchTitle: t('routine.notif.lunchTitle'),
      lunchBody: t('routine.notif.lunchBody'),
      dinnerTitle: t('routine.notif.dinnerTitle'),
      dinnerBody: t('routine.notif.dinnerBody'),
      monthlyTitle: t('routine.notif.monthlyTitle'),
      monthlyBody: t('routine.notif.monthlyBody'),
    });
  }, [
    active,
    routine.loaded,
    permReady,
    routine.morningEnabled,
    routine.morningTime,
    routine.mealsEnabled,
    routine.breakfastTime,
    routine.lunchTime,
    routine.dinnerTime,
    routine.monthlyReportEnabled,
    t,
  ]);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setTick(Date.now()), 60_000);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') setTick(Date.now());
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [active]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const handleTap = (data: { route?: string; kind?: string; meal?: string; tab?: string; date?: string } | undefined) => {
      const route = data?.route ?? (data?.kind === 'group_savings' ? '/groups' : data?.kind === 'scheduled_budget' ? '/finance' : undefined);
      if (!data || !route) return;
      if (route === '/morning-plan') {
        router.push(data.meal ? { pathname: '/morning-plan', params: { meal: data.meal } } : '/morning-plan');
      } else if (route === '/review') {
        router.push(data.tab ? { pathname: '/review', params: { tab: data.tab } } : '/review');
      } else if (route === '/(tabs)/planner') {
        router.push(data.date ? { pathname: '/(tabs)/planner', params: { date: data.date } } : '/(tabs)/planner');
      } else if (route === '/evening-checkin') {
        router.push('/evening-checkin');
      } else if (route === '/module/reminders') {
        router.push('/module/reminders');
      } else if (route === '/groups') {
        router.push('/groups');
      } else if (route === '/finance') {
        router.push('/finance');
      }
    };
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      const data = response?.notification.request.content.data as any;
      if (data?.route === '/morning-plan' || data?.route === '/review' || data?.route === '/(tabs)/planner' || data?.route === '/evening-checkin' || data?.route === '/module/reminders' || data?.route === '/groups' || data?.route === '/finance' || data?.kind === 'group_savings' || data?.kind === 'scheduled_budget') {
        void Notifications.clearLastNotificationResponseAsync();
        handleTap(data);
      }
    });
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleTap(response.notification.request.content.data as any);
    });
    return () => sub.remove();
  }, [router]);

  const now = new Date(tick);
  const today = localDateKey(now);
  const eventsQ = useQuery({
    queryKey: ['calendar-events', 'upcoming'],
    queryFn: () => api<CalendarEvent[]>(`/calendar-events?from=${addDays(today, -1)}&pageSize=100`),
    enabled: active,
  });
  const goalsQ = useQuery({ queryKey: ['goals', 'overview'], queryFn: () => api<GoalView[]>('/goals-overview'), enabled: active });
  const habitsQ = useQuery({ queryKey: ['habits'], queryFn: () => api<ReminderHabit[]>('/habits'), enabled: active });
  const tasksQ = useQuery({ queryKey: ['tasks', 'open'], queryFn: () => api<ReminderTask[]>('/tasks?status=open&pageSize=200'), enabled: active });

  useEffect(() => {
    if (!active || !eventsQ.data) return;
    void syncCalendarEventNotifications(eventsQ.data, makeEventReminderCopy(t));
  }, [active, permReady, eventsQ.data, t]);
  useEffect(() => {
    if (!active || !goalsQ.data) return;
    void syncGoalNotifications(goalsQ.data, {
      channelName: t('ui.push.channel'),
      title: (goal) => goal.measurement_type === 'currency' ? t('goalReminder.financialTitle') : t('goalReminder.title'),
      body: (goal) => goal.measurement_type === 'currency'
        ? t('goalReminder.financialBody', { amount: goal.checkin_value ?? '', goal: goal.title })
        : t('goalReminder.body', { goal: goal.title }),
    });
  }, [active, permReady, goalsQ.data, t]);
  useEffect(() => {
    if (!active || !habitsQ.data) return;
    void syncHabitNotifications(habitsQ.data, { channelName: t('ui.push.channel'), title: t('routine.notif.habitTitle'), body: (name) => t('routine.notif.habitBody', { name }) });
  }, [active, permReady, habitsQ.data, t]);
  useEffect(() => {
    if (!active || !tasksQ.data) return;
    void syncTaskNotifications(tasksQ.data, { channelName: t('ui.push.channel'), title: t('routine.notif.taskTitle'), body: (name) => t('routine.notif.taskBody', { name }) });
  }, [active, permReady, tasksQ.data, t]);
  const mealTimes = {
    breakfast: routine.breakfastTime,
    lunch: routine.lunchTime,
    dinner: routine.dinnerTime,
  };
  const showMorningCandidate =
    active &&
    routine.loaded &&
    !isEveningPromptDue(evening, now) &&
    shouldPromptMorningPlan({
      now,
      morningTime: routine.morningTime,
      doneDate: routine.morningDoneDate,
      dismissedDate: routine.morningDismissedDate,
      snoozeUntil: routine.morningSnoozeUntil,
      enabled: routine.morningEnabled,
    });
  const scheduleQ = useQuery({
    queryKey: ['daily-schedule', today],
    queryFn: () => api<{ id: string }[]>(`/daily-schedules?from=${today}&to=${today}&pageSize=1`),
    enabled: showMorningCandidate,
  });
  const serverScheduleDone = (scheduleQ.data?.length ?? 0) > 0;
  useEffect(() => {
    if (showMorningCandidate && serverScheduleDone) {
      void markMorningPlanDone(today);
    }
  }, [showMorningCandidate, serverScheduleDone, today]);

  const candidateSlot = routine.loaded && routine.mealsEnabled ? activeMealSlot(now, mealTimes) : null;

  const foodLogsQ = useQuery({
    queryKey: ['food-logs', today],
    queryFn: () => api<FoodLog[]>(`/food-logs?from=${today}&to=${today}&pageSize=50`),
    enabled: active && !!candidateSlot,
  });
  const mealPlansQ = useQuery({
    queryKey: ['meal-plans', today],
    queryFn: () => api<MealPlan[]>(`/meal-plans?from=${today}&to=${today}&pageSize=50`),
    enabled: active && !!candidateSlot,
  });
  const mealsQ = useQuery({
    queryKey: ['meals-library'],
    queryFn: () => api<SavedMeal[]>('/meals?pageSize=50'),
    enabled: active && !!candidateSlot,
  });

  const logMeal = useMutation({
    mutationFn: ({ slot, description }: { slot: string; description: string }) =>
      api<FoodLog>('/food-logs', {
        method: 'POST',
        body: { logged_on: today, meal_type: slot, description: description.trim() },
      }),
    onSuccess: (createdLog, vars) => {
      success();
      setCustomMeal('');
      setErr(null);
      qc.setQueryData<FoodLog[]>(['food-logs', today], (prev) =>
        prev ? [...prev, createdLog] : [createdLog],
      );
      void dismissMealSlotToday(vars.slot as MealSlot, today);
      void qc.invalidateQueries({ queryKey: ['food-logs', today] });
    },
    onError: (e) => setErr(errorMessage(e, t)),
  });

  if (!active || !routine.loaded) return null;
  if (isEveningPromptDue(evening, now)) return null;

  const showMorning = showMorningCandidate && !scheduleQ.isLoading && !serverScheduleDone;

  if (showMorning) {
    return (
      <Modal visible transparent animationType="fade" onRequestClose={() => void snoozeMorning(15)}>
        <View className="flex-1 justify-end bg-black/60 p-4 sm:justify-center">
          <View className="gap-4 rounded-2xl border border-line bg-bg p-6" style={{ maxWidth: 460, width: '100%', alignSelf: 'center' }}>
            <View className="flex-row items-center gap-3">
              <IconBadge icon="sunny" tone="accent" size={44} />
              <View className="flex-1">
                <Text size="xs" weight="700" color={theme.gold} style={{ letterSpacing: 1.5 }}>{t('routine.morningPopup.eyebrow')}</Text>
                <Text size="lg" serif>{t('routine.morningPopup.title')}</Text>
              </View>
            </View>
            <Text size="sm" muted>{t('routine.morningPopup.body')}</Text>
            <View className="gap-2">
              <Button
                title={t('routine.morningPopup.start')}
                icon="sunny-outline"
                onPress={() => {
                  void snoozeMorning(30);
                  router.push('/morning-plan');
                }}
              />
              <Button title={t('eveningCheckin.snooze15')} variant="ghost" onPress={() => void snoozeMorning(15)} />
            </View>
            <Pressable accessibilityRole="button" onPress={() => void dismissMorningToday(today)} className="items-center py-2">
              <Text size="xs" muted>{t('routine.morningPopup.skip')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    );
  }

  if (!foodLogsQ.isSuccess) return null;

  const dismissedSlotsToday = routine.mealDismissedDate === today ? routine.mealDismissedSlots : [];
  const loggedSlots = (foodLogsQ.data ?? []).map((f) => f.meal_type);
  const dueMeal = shouldPromptMealFollowUp({
    now,
    mealTimes,
    loggedMealsToday: loggedSlots,
    dismissedSlotsToday,
    snoozeUntil: routine.mealSnoozeUntil,
    enabled: routine.mealsEnabled,
  });

  if (!dueMeal) return null;

  const mealNamesById = new Map((mealsQ.data ?? []).map((m) => [m.id, m.name]));
  const plansForSlot = (mealPlansQ.data ?? []).filter((p) => p.meal_type === dueMeal);
  const latestPlan = plansForSlot[plansForSlot.length - 1];
  const plannedName = latestPlan ? (latestPlan.custom_name || (latestPlan.meal_id ? mealNamesById.get(latestPlan.meal_id) : '') || '') : '';
  const savedSuggestions = (mealsQ.data ?? []).filter((m) => m.meal_type === dueMeal).slice(0, 5);
  const mealLabel = t(`modules.opt.${dueMeal}`);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => void snoozeMealFollowUp(15)}>
      <View className="flex-1 justify-end bg-black/60 p-4 sm:justify-center">
        <View className="gap-4 rounded-2xl border border-line bg-bg p-6" style={{ maxWidth: 460, width: '100%', alignSelf: 'center' }}>
          <View className="flex-row items-center gap-3">
            <IconBadge icon="restaurant" tone="info" size={44} />
            <View className="flex-1">
              <Text size="xs" weight="700" color={theme.gold} style={{ letterSpacing: 1.5 }}>{t('routine.mealPopup.eyebrow')}</Text>
              <Text size="lg" serif>{t('routine.mealPopup.title', { meal: mealLabel })}</Text>
            </View>
          </View>

          {plannedName ? (
            <View className="gap-3 rounded-lg bg-surface-alt p-3">
              <Text size="sm" muted>{t('routine.mealPopup.plannedPrompt', { meal: mealLabel.toLowerCase(), name: plannedName })}</Text>
              <Button
                title={t('routine.mealPopup.yesTookIt')}
                icon="checkmark-circle-outline"
                loading={logMeal.isPending}
                onPress={() => logMeal.mutate({ slot: dueMeal, description: plannedName })}
              />
            </View>
          ) : (
            <Text size="sm" muted>{t('routine.mealPopup.askPrompt', { meal: mealLabel.toLowerCase() })}</Text>
          )}

          {savedSuggestions.length > 0 && (
            <Row>
              {savedSuggestions.map((m) => (
                <Chip key={m.id} label={m.name} selected={customMeal === m.name} onPress={() => setCustomMeal(m.name)} />
              ))}
            </Row>
          )}

          <Field
            label={plannedName ? t('routine.mealPopup.somethingElse') : t('routine.mealPopup.whatAte')}
            value={customMeal}
            onChangeText={setCustomMeal}
            placeholder={t('morningPlan.mealInputPlaceholder')}
          />
          <ErrorText message={err} />

          <View className="gap-2">
            <Button
              title={t('routine.mealPopup.logBtn')}
              variant={plannedName ? 'ghost' : 'primary'}
              disabled={!customMeal.trim()}
              loading={logMeal.isPending}
              onPress={() => logMeal.mutate({ slot: dueMeal, description: customMeal })}
            />
            <Button title={t('eveningCheckin.snooze15')} variant="ghost" onPress={() => void snoozeMealFollowUp(15)} />
          </View>
          <Pressable accessibilityRole="button" onPress={() => void dismissMealSlotToday(dueMeal, today)} className="items-center py-2">
            <Text size="xs" muted>{t('routine.mealPopup.skip')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
