import AsyncStorage from '@react-native-async-storage/async-storage';
import { SchedulableTriggerInputTypes, cancelScheduledNotificationAsync, scheduleNotificationAsync } from 'expo-notifications';
import { Platform } from 'react-native';
import { NOTIFICATION_CHANNEL_ID, cancelScheduledMatching, configureNotifications, ensureLocalNotificationPermission, ensureNotificationChannel, withNotificationLock } from './notificationsSetup';

const PREFIX = 'mylifeos:habit:';
export type ReminderHabit = { id: string; name: string; frequency: 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'custom'; days_of_week: number[] | null; target_per_period: number; preferred_time: string | null; reminder_enabled: boolean; paused_at: string | null; archived_at: string | null };
const evenlySpacedDays = (count: number) => Array.from({ length: Math.max(1, Math.min(7, count)) }, (_, index) => Math.floor(index * 7 / Math.max(1, Math.min(7, count))));

export async function syncHabitNotifications(habits: ReminderHabit[], copy: { channelName: string; title: string; body: (name: string) => string }, requestIfNeeded = false): Promise<'scheduled' | 'denied' | 'web'> {
  if (Platform.OS === 'web') return 'web';
  configureNotifications();
  return withNotificationLock('habits', async () => {
    try {
      const key = `${PREFIX}ids`;
      const rawIds = await AsyncStorage.getItem(key);
      if (rawIds) await Promise.all((JSON.parse(rawIds) as string[]).map((id) => cancelScheduledNotificationAsync(id).catch(() => undefined)));
      await cancelScheduledMatching((request) => request.identifier.startsWith(PREFIX));
      const permission = await ensureLocalNotificationPermission({ requestIfNeeded });
      if (permission !== 'granted') return 'denied';
      await ensureNotificationChannel(copy.channelName);
      const ids: string[] = [];
      for (const habit of habits.filter((item) => item.reminder_enabled && !item.paused_at && !item.archived_at)) {
        const [hour, minute] = (habit.preferred_time ?? '09:00').slice(0, 5).split(':').map(Number);
        const schedule = async (suffix: string, trigger: Parameters<typeof scheduleNotificationAsync>[0]['trigger']) => {
          try {
            const id = await scheduleNotificationAsync({ identifier: `${PREFIX}${habit.id}:${suffix}`, content: { title: copy.title, body: copy.body(habit.name), sound: 'default', data: { route: '/(tabs)/planner', kind: 'habit', habitId: habit.id } }, trigger });
            ids.push(id);
          } catch { /* keep other habit reminders scheduled */ }
        };
        const weekly = habit.days_of_week?.length ? habit.days_of_week : evenlySpacedDays(habit.target_per_period || 1);
        if (habit.frequency === 'daily') await schedule('daily', { type: SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: NOTIFICATION_CHANNEL_ID });
        else if (habit.frequency === 'monthly') {
          const count = Math.max(1, Math.min(28, habit.target_per_period || 1));
          for (let i = 0; i < count; i++) await schedule(`monthly-${i}`, { type: SchedulableTriggerInputTypes.MONTHLY, day: Math.floor(i * 28 / count) + 1, hour, minute, channelId: NOTIFICATION_CHANNEL_ID });
        } else {
          const days = habit.frequency === 'weekdays' ? [1, 2, 3, 4, 5] : weekly;
          for (const day of days) await schedule(`weekday-${day}`, { type: SchedulableTriggerInputTypes.WEEKLY, weekday: day + 1, hour, minute, channelId: NOTIFICATION_CHANNEL_ID });
        }
      }
      await AsyncStorage.setItem(`${PREFIX}ids`, JSON.stringify(ids));
      return 'scheduled';
    } catch { return 'denied'; }
  });
}
