import AsyncStorage from '@react-native-async-storage/async-storage';
import { SchedulableTriggerInputTypes, cancelScheduledNotificationAsync, scheduleNotificationAsync } from 'expo-notifications';
import { Platform } from 'react-native';
import { NOTIFICATION_CHANNEL_ID, cancelScheduledMatching, configureNotifications, ensureLocalNotificationPermission, ensureNotificationChannel, withNotificationLock } from './notificationsSetup';

const PREFIX = 'mylifeos:task:';
export type ReminderTask = { id: string; title: string; due_date: string | null; completed_at: string | null };

export async function syncTaskNotifications(tasks: ReminderTask[], copy: { channelName: string; title: string; body: (title: string) => string }, requestIfNeeded = false): Promise<'scheduled' | 'denied' | 'web'> {
  if (Platform.OS === 'web') return 'web';
  configureNotifications();
  return withNotificationLock('tasks', async () => {
    try {
      const key = `${PREFIX}ids`;
      const rawIds = await AsyncStorage.getItem(key);
      if (rawIds) await Promise.all((JSON.parse(rawIds) as string[]).map((id) => cancelScheduledNotificationAsync(id).catch(() => undefined)));
      await cancelScheduledMatching((request) => request.identifier.startsWith(PREFIX));
      const permission = await ensureLocalNotificationPermission({ requestIfNeeded });
      if (permission !== 'granted') return 'denied';
      await ensureNotificationChannel(copy.channelName);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const limit = new Date(today); limit.setDate(limit.getDate() + 31);
      const ids: string[] = [];
      for (const task of tasks.filter((item) => !item.completed_at && item.due_date)) {
        const fireAt = new Date(`${task.due_date}T09:00:00`);
        if (Number.isNaN(fireAt.getTime()) || fireAt < today || fireAt >= limit) continue;
        try {
          const id = await scheduleNotificationAsync({ identifier: `${PREFIX}${task.id}`, content: { title: copy.title, body: copy.body(task.title), sound: 'default', data: { route: '/(tabs)/planner', kind: 'task', taskId: task.id, date: task.due_date } }, trigger: { type: SchedulableTriggerInputTypes.DATE, date: fireAt, channelId: NOTIFICATION_CHANNEL_ID } });
          ids.push(id);
        } catch { /* continue with other tasks */ }
      }
      await AsyncStorage.setItem(key, JSON.stringify(ids));
      return 'scheduled';
    } catch { return 'denied'; }
  });
}
