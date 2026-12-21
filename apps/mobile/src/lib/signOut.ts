import { clearLocalPin } from './pin';
import { publicApi } from './api';
import { clearAppSession, getAppSession } from './sessionStore';

/** Forget this device's PIN and API session. The Gate then clears cached data. */
export async function signOutDevice() {
  const session = await getAppSession();
  if (session) await clearLocalPin(session.user.id);
  await clearAppSession();
  if (session) void publicApi('/logout', { access_token: session.access_token }).catch(() => undefined);
}
