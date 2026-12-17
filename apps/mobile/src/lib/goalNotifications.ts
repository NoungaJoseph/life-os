import AsyncStorage from '@react-native-async-storage/async-storage';
import { SchedulableTriggerInputTypes, cancelScheduledNotificationAsync, scheduleNotificationAsync } from 'expo-notifications';
import { Platform } from 'react-native';
import { NOTIFICATION_CHANNEL_ID, cancelScheduledMatching, configureNotifications, ensureLocalNotificationPermission, ensureNotificationChannel, withNotificationLock } from './notificationsSetup';
import { GoalView } from './types';

const PREFIX = 'mylifeos:goal-reminder:';
const IDS_KEY = `${PREFIX}ids`;
export type GoalReminderCopy = { channelName: string; title: (goal: GoalView) => string; body: (goal: GoalView) => string };

export function syncGoalNotifications(goals: GoalView[], copy: GoalReminderCopy, requestIfNeeded = false): Promise<'scheduled' | 'denied' | 'web'> {
  if (Platform.OS === 'web') return Promise.resolve('web');
  configureNotifications();
  return withNotificationLock('goals', async () => {
    try {
      const raw = await AsyncStorage.getItem(IDS_KEY);
      const oldIds = raw ? JSON.parse(raw) as string[] : [];
      if (Array.isArray(oldIds)) await Promise.all(oldIds.map((id) => cancelScheduledNotificationAsync(id).catch(() => undefined)));
      await AsyncStorage.removeItem(IDS_KEY);
      await cancelScheduledMatching((req) => req.identifier.startsWith(PREFIX));
      const permission = await ensureLocalNotificationPermission({ requestIfNeeded });
      if (permission !== 'granted') return 'denied';
      await ensureNotificationChannel(copy.channelName);
      const ids: string[] = [];
      const schedule = async (goal: GoalView, suffix: string, trigger: Parameters<typeof scheduleNotificationAsync>[0]['trigger']) => {
        try {
          const id = await scheduleNotificationAsync({ identifier: `${PREFIX}${goal.id}:${suffix}`, content: {
            title: copy.title(goal), body: copy.body(goal), sound: 'default', data: { route: '/evening-checkin', goalId: goal.id },
          }, trigger });
          ids.push(id);
        } catch { /* continue scheduling remaining goals */ }
      };
      for (const goal of goals.filter((g) => g.status === 'active' && g.checkin_frequency)) {
        const base = { hour: 9, minute: 0, channelId: NOTIFICATION_CHANNEL_ID };
        if (goal.checkin_frequency === 'daily') await schedule(goal, 'daily', { type: SchedulableTriggerInputTypes.DAILY, ...base });
        else if (goal.checkin_frequency === 'monthly') await schedule(goal, 'monthly', { type: SchedulableTriggerInputTypes.MONTHLY, day: goal.checkin_day_of_month ?? 1, ...base });
        else {
          const days = goal.checkin_frequency === 'weekdays' ? [1, 2, 3, 4, 5] : goal.checkin_days?.length ? goal.checkin_days : [0];
          for (const day of days) await schedule(goal, `weekday-${day}`, { type: SchedulableTriggerInputTypes.WEEKLY, weekday: day + 1, ...base });
        }
      }
      await AsyncStorage.setItem(IDS_KEY, JSON.stringify(ids));
      return 'scheduled';
    } catch { return 'denied'; }
  });
}
