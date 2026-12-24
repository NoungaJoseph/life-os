export const CAMEROON_PREFIX = '237';
export const CAMEROON_LOCAL_LENGTH = 9;

/** Mirrors the API's E.164 phone validation, including Cameroon local-number normalization. */
export function isValidPhoneNumber(input: string): boolean {
  const raw = input.trim().replace(/[\s().-]/g, '');
  if (!raw) return false;
  let digits = raw.startsWith('+') ? raw.slice(1) : raw.startsWith('00') ? raw.slice(2) : raw;
  if (!/^\d+$/.test(digits)) return false;
  if (!raw.startsWith('+') && !raw.startsWith('00')) {
    digits = digits.startsWith(CAMEROON_PREFIX) && digits.length > CAMEROON_LOCAL_LENGTH
      ? digits
      : CAMEROON_PREFIX + digits.replace(/^0+/, '');
  }
  if (digits.startsWith(CAMEROON_PREFIX) && digits.length !== 12) return false;
  return digits.length >= 8 && digits.length <= 15;
}

export function sanitizeCameroonLocal(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00237')) {
    digits = digits.slice(5);
  } else if (digits.startsWith(CAMEROON_PREFIX) && digits.length > CAMEROON_LOCAL_LENGTH) {
    digits = digits.slice(CAMEROON_PREFIX.length);
  }
  if (digits.length === CAMEROON_LOCAL_LENGTH + 1 && digits.startsWith('06')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, CAMEROON_LOCAL_LENGTH);
}

export function toCameroonPhone(local: string): string {
  return `${CAMEROON_PREFIX}${sanitizeCameroonLocal(local)}`;
}

export function isValidCameroonLocal(local: string): boolean {
  return /^\d{9}$/.test(sanitizeCameroonLocal(local));
}

export function detectCameroonProvider(local: string): 'mtn' | 'orange' | null {
  const n = sanitizeCameroonLocal(local);
  if (/^(67\d|65[0-4]|68[0-3])/.test(n)) return 'mtn';
  if (/^(69\d|65[5-9]|640)/.test(n)) return 'orange';
  return null;
}
