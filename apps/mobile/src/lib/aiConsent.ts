import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform } from 'react-native';

const KEY = 'mylifeos.ai.third-party-consent.v1';

export type AiConsentCopy = { title: string; body: string; accept: string; cancel: string };

/** Explicit consent required before personal app data is sent to the third-party AI provider. */
export async function ensureAiConsent(copy: AiConsentCopy): Promise<boolean> {
  if ((await AsyncStorage.getItem(KEY)) === 'accepted') return true;
  const accepted = Platform.OS === 'web'
    ? globalThis.confirm?.(`${copy.title}\n\n${copy.body}`) === true
    : await new Promise<boolean>((resolve) => Alert.alert(copy.title, copy.body, [
      { text: copy.cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: copy.accept, onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }));
  if (accepted) await AsyncStorage.setItem(KEY, 'accepted');
  return accepted;
}
