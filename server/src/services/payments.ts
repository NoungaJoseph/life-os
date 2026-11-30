import { createHmac, timingSafeEqual } from 'node:crypto';

export type PaymentOperator = 'mtn' | 'orange' | 'sandbox';
export type PaymentDirection = 'deposit' | 'withdrawal';
export type PaymentStatus = 'pending' | 'processing' | 'succeeded' | 'failed';
export type PaymentRequestInput = {
  requestId: string;
  userId?: string;
  amount: number;
  currency: 'XAF';
  phone: string;
  direction: PaymentDirection;
  redirectUrl?: string;
};
export type ProviderResult = { reference: string; status: PaymentStatus; paylinkUrl?: string };

export interface PaymentProvider {
  requestDeposit(input: PaymentRequestInput): Promise<ProviderResult>;
  requestWithdrawal(input: PaymentRequestInput): Promise<ProviderResult>;
  getStatus(reference: string, direction?: PaymentDirection): Promise<PaymentStatus>;
  verifyWebhook(rawBody: string, signature: string): boolean;
}

export function webhookSignature(rawBody: string, secret: string) { return createHmac('sha256', secret).update(rawBody).digest('hex'); }
export function verifyHmac(rawBody: string, signature: string, secret: string) {
  const expected = Buffer.from(webhookSignature(rawBody, secret), 'hex');
  const actual = Buffer.from(signature.replace(/^sha256=/, ''), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function detectCameroonOperator(phone: string): Exclude<PaymentOperator, 'sandbox'> | null {
  const local = phone.replace(/\D/g, '').replace(/^00237/, '').replace(/^237/, '').replace(/^0/, '');
  if (/^(67\d|65[0-4]|68[0-3])\d{6}$/.test(local)) return 'mtn';
  if (/^(69\d|65[5-9]|640)\d{6}$/.test(local)) return 'orange';
  return null;
}

export function normalizeCameroonApiPhone(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('237') && digits.length === 12) return digits;
  const local = digits.replace(/^237/, '').replace(/^0+/, '');
  return local.length === 9 ? `237${local}` : digits;
}

export function normalizeCameroonLocalPhone(phone: string): string {
  const local = phone.replace(/\D/g, '').replace(/^00237/, '').replace(/^237/, '').replace(/^0+/, '');
  return local;
}

export function mapFapshiStatus(raw: unknown): PaymentStatus {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'SUCCESSFUL' || s === 'COMPLETED' || s === 'SUCCEEDED') return 'succeeded';
  if (s === 'FAILED' || s === 'EXPIRED' || s === 'CANCELLED' || s === 'CANCELED') return 'failed';
  if (s === 'CREATED') return 'pending';
  return 'processing';
}

export type PaymentFeeBreakdown = {
  walletAmount: number;
  grossAmount: number;
  feePercent: number;
  feeAmount: number;
  netAmount: number;
};

export function computePaymentFee(
  walletAmount: number,
  feePercent: number,
  direction: PaymentDirection = 'deposit',
): PaymentFeeBreakdown {
  if (!Number.isSafeInteger(walletAmount) || walletAmount <= 0) {
    throw new Error('Payment amount must be a positive integer');
  }
  const pct = Math.max(0, Math.min(20, Number(feePercent) || 0));
  const feeAmount = pct > 0 ? Math.ceil((walletAmount * pct) / 100) : 0;
  if (direction === 'deposit') {
    return {
      walletAmount,
      grossAmount: walletAmount + feeAmount,
      feePercent: pct,
      feeAmount,
      netAmount: walletAmount,
    };
  }
  const netAmount = walletAmount - feeAmount;
  if (netAmount <= 0) {
    throw new Error('Payment amount is too small after processing fee');
  }
  return {
    walletAmount,
    grossAmount: walletAmount,
    feePercent: pct,
    feeAmount,
    netAmount,
  };
}

export const DEPOSIT_PENDING_EXPIRY_MS = 30 * 60 * 1000;

export type PendingCleanupAction = 'delete' | 'expire' | 'keep';

export function classifyPaymentRequestCleanup(
  row: {
    direction: string;
    status: string;
    provider_reference?: string | null;
    transaction_id?: string | null;
    created_at?: string | null;
  },
  nowMs = Date.now(),
): PendingCleanupAction {
  if (!row.provider_reference && !row.transaction_id) {
    return 'delete';
  }
  if (
    row.direction === 'deposit' &&
    (row.status === 'pending' || row.status === 'processing') &&
    row.created_at
  ) {
    const createdMs = Date.parse(row.created_at);
    if (Number.isFinite(createdMs) && nowMs - createdMs >= DEPOSIT_PENDING_EXPIRY_MS) {
      return 'expire';
    }
  }
  return 'keep';
}

export type WalletTxRow = {
  id: string;
  kind: string;
  status: string;
  amount: number;
  currency: string;
  created_at: string;
  metadata?: Record<string, unknown> | null;
};

export type WalletPaymentRow = {
  id: string;
  direction: 'deposit' | 'withdrawal';
  status: string;
  amount: number;
  currency: string;
  created_at: string;
  provider_reference?: string | null;
  transaction_id?: string | null;
};

export function mergeWalletTransactions(
  ledgerRows: WalletTxRow[],
  paymentRows: WalletPaymentRow[],
  filters?: { status?: string; kind?: string },
): WalletTxRow[] {
  const statusByTxId = new Map<string, string>();
  const linkedTxIds = new Set<string>();
  for (const pr of paymentRows) {
    if (pr.transaction_id) {
      statusByTxId.set(pr.transaction_id, pr.status);
      linkedTxIds.add(pr.transaction_id);
    }
  }

  const merged: WalletTxRow[] = [];

  for (const row of ledgerRows) {
    if (
      !filters?.kind &&
      (row.kind === 'adjustment' || row.kind === 'reversal') &&
      row.metadata?.payment_request_id
    ) {
      continue;
    }
    const effectiveStatus = statusByTxId.get(row.id) ?? (row.status === 'reversed' ? 'failed' : row.status);
    merged.push({ ...row, status: effectiveStatus });
  }

  for (const pr of paymentRows) {
    if (pr.transaction_id && linkedTxIds.has(pr.transaction_id)) continue;
    if (!pr.provider_reference) continue;
    merged.push({
      id: pr.id,
      kind: pr.direction,
      status: pr.status,
      amount: Number(pr.amount),
      currency: pr.currency || 'XAF',
      created_at: pr.created_at,
    });
  }

  merged.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  return merged.filter((row) => {
    if (filters?.kind && row.kind !== filters.kind) return false;
    if (filters?.status) {
      if (filters.status === 'pending') {
        return row.status === 'pending' || row.status === 'processing';
      }
      return row.status === filters.status;
    }
    return true;
  });
}

export function mapNkwaStatus(raw: unknown): PaymentStatus {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'SUCCESSFUL' || s === 'COMPLETE' || s === 'COMPLETED' || s === 'SUCCEEDED') return 'succeeded';
  if (s === 'FAILED' || s === 'CANCELED' || s === 'CANCELLED' || s === 'REJECTED') return 'failed';
  return 'processing';
}

export function buildExternalPaylinkUrl(baseUrl: string, input: Pick<PaymentRequestInput, 'amount' | 'phone' | 'direction'>, reference: string): string {
  const url = new URL(baseUrl);
  url.searchParams.set('amount', String(input.amount));
  url.searchParams.set('phone', normalizeCameroonApiPhone(input.phone));
  url.searchParams.set('reference', reference);
  url.searchParams.set('direction', input.direction);
  return url.toString();
}

export function signPaylinkToken(requestId: string, secret: string): string {
  return createHmac('sha256', secret).update(`paylink:${requestId}`).digest('hex');
}

export function verifyPaylinkToken(requestId: string, token: string, secret: string): boolean {
  if (!token) return false;
  const expected = Buffer.from(signPaylinkToken(requestId, secret), 'hex');
  const actual = Buffer.from(token, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export class SandboxProvider implements PaymentProvider {
  private readonly statuses = new Map<string, PaymentStatus>();
  constructor(private secret: string, private delayMs = 0, private successRate = 1) {}
  private async request(input: PaymentRequestInput): Promise<ProviderResult> {
    const reference = `sandbox_${input.requestId}`;
    this.statuses.set(reference, 'processing');
    if (this.delayMs) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    const status: PaymentStatus = Math.random() < this.successRate ? 'succeeded' : 'failed';
    this.statuses.set(reference, status);
    return { reference, status };
  }
  requestDeposit(input: PaymentRequestInput) { return this.request(input); }
  requestWithdrawal(input: PaymentRequestInput) { return this.request(input); }
  async getStatus(reference: string) { return this.statuses.get(reference) ?? 'pending'; }
  verifyWebhook(rawBody: string, signature: string) { return verifyHmac(rawBody, signature, this.secret); }
}

export class FapshiProvider implements PaymentProvider {
  private readonly fetcher: typeof fetch;
  private readonly baseUrl: string;
  private readonly payoutApiUser?: string;
  private readonly payoutApiKey?: string;
  private readonly webhookSecret: string;
  private readonly flow: 'direct' | 'paylink';

  constructor(
    private readonly apiUser: string,
    private readonly apiKey: string,
    baseUrl: string,
    options?: {
      payoutApiUser?: string;
      payoutApiKey?: string;
      webhookSecret?: string;
      flow?: 'direct' | 'paylink';
      fetcher?: typeof fetch;
    },
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.payoutApiUser = options?.payoutApiUser;
    this.payoutApiKey = options?.payoutApiKey;
    this.webhookSecret = options?.webhookSecret ?? '';
    this.flow = options?.flow ?? 'paylink';
    this.fetcher = options?.fetcher ?? fetch;
  }

  private assertKeyMatchesEnvironment(apiKey: string, label: string): void {
    const trimmed = apiKey.trim();
    if (trimmed.startsWith('FAK_TEST_') && this.baseUrl.includes('live.fapshi.com')) {
      throw new Error(`Fapshi ${label} key is a Sandbox key (FAK_TEST_...) while PAYMENTS_MODE=live. Replace it with your Live key in Render.`);
    }
    if (trimmed.startsWith('FAK_') && !trimmed.startsWith('FAK_TEST_') && this.baseUrl.includes('sandbox.fapshi.com')) {
      throw new Error(`Fapshi ${label} key is a Live key while PAYMENTS_MODE=sandbox. Set PAYMENTS_MODE=live in Render.`);
    }
  }

  private async parseJsonResponse(res: Response): Promise<any> {
    const text = await res.text();
    try {
      return text ? JSON.parse(text) : {};
    } catch {
      return {};
    }
  }

  async requestDeposit(input: PaymentRequestInput): Promise<ProviderResult> {
    this.assertKeyMatchesEnvironment(this.apiKey, 'Collection');
    if (input.amount < 100) {
      throw new Error('Minimum deposit amount is 100 XAF');
    }

    if (this.flow === 'direct') {
      const localPhone = normalizeCameroonLocalPhone(input.phone);
      const detected = detectCameroonOperator(localPhone);
      const medium = detected === 'mtn' ? 'mobile money' : detected === 'orange' ? 'orange money' : undefined;

      const res = await this.fetcher(`${this.baseUrl}/direct-pay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apiuser: this.apiUser,
          apikey: this.apiKey,
        },
        body: JSON.stringify({
          amount: input.amount,
          phone: localPhone,
          ...(medium ? { medium } : {}),
          externalId: input.requestId,
          ...(input.userId ? { userId: input.userId } : {}),
          message: `MY LIFE OS Deposit ${input.requestId.slice(0, 8)}`,
        }),
      });

      const json = await this.parseJsonResponse(res);
      if (!res.ok) {
        throw new Error(json?.message ?? json?.error ?? `Mobile Money direct-pay failed (${res.status})`);
      }

      const transId = json?.transId;
      if (typeof transId !== 'string' || !transId) {
        throw new Error('Payment provider response missing transaction reference');
      }

      return {
        reference: transId,
        status: json?.status ? mapFapshiStatus(json.status) : 'processing',
      };
    }

    const res = await this.fetcher(`${this.baseUrl}/initiate-pay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apiuser: this.apiUser,
        apikey: this.apiKey,
      },
      body: JSON.stringify({
        amount: input.amount,
        externalId: input.requestId,
        ...(input.userId ? { userId: input.userId } : {}),
        ...(input.redirectUrl ? { redirectUrl: input.redirectUrl } : {}),
        message: `MY LIFE OS Deposit ${input.requestId.slice(0, 8)}`,
      }),
    });

    const json = await this.parseJsonResponse(res);
    if (!res.ok) {
      throw new Error(json?.message ?? json?.error ?? `Fapshi initiate-pay failed (${res.status})`);
    }

    const transId = json?.transId;
    const link = json?.link;
    if (typeof transId !== 'string' || !transId || typeof link !== 'string' || !link) {
      throw new Error('Fapshi response missing transId or payment link');
    }

    return { reference: transId, status: 'pending', paylinkUrl: link };
  }

  async requestWithdrawal(input: PaymentRequestInput): Promise<ProviderResult> {
    if (!this.payoutApiUser || !this.payoutApiKey) {
      throw new Error('Fapshi payouts are not configured yet (set FAPSHI_PAYOUT_API_USER and FAPSHI_PAYOUT_API_KEY)');
    }
    this.assertKeyMatchesEnvironment(this.payoutApiKey, 'Payout');
    if (input.amount < 100) {
      throw new Error('Minimum Fapshi withdrawal amount is 100 XAF');
    }
    if (input.amount > 500000) {
      throw new Error('Maximum Fapshi withdrawal per transaction is 500,000 XAF');
    }

    const localPhone = normalizeCameroonLocalPhone(input.phone);
    const detected = detectCameroonOperator(localPhone);
    const medium = detected === 'mtn' ? 'mobile money' : detected === 'orange' ? 'orange money' : undefined;

    const res = await this.fetcher(`${this.baseUrl}/payout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apiuser: this.payoutApiUser,
        apikey: this.payoutApiKey,
      },
      body: JSON.stringify({
        amount: input.amount,
        phone: localPhone,
        ...(medium ? { medium } : {}),
        externalId: input.requestId,
        ...(input.userId ? { userId: input.userId } : {}),
        message: `MY LIFE OS Withdrawal ${input.requestId.slice(0, 8)}`,
      }),
    });

    const json = await this.parseJsonResponse(res);
    if (!res.ok) {
      throw new Error(json?.message ?? json?.error ?? `Fapshi payout failed (${res.status})`);
    }

    const transId = json?.transId;
    if (typeof transId !== 'string' || !transId) {
      throw new Error('Fapshi payout response missing transId');
    }

    return {
      reference: transId,
      status: json?.status ? mapFapshiStatus(json.status) : 'processing',
    };
  }

  private async fetchStatus(reference: string, apiUser: string, apiKey: string): Promise<{ res: Response; json: any }> {
    const res = await this.fetcher(`${this.baseUrl}/payment-status/${encodeURIComponent(reference)}`, {
      method: 'GET',
      headers: {
        apiuser: apiUser,
        apikey: apiKey,
      },
    });
    const json = await this.parseJsonResponse(res);
    return { res, json };
  }

  async getStatus(reference: string, direction?: PaymentDirection): Promise<PaymentStatus> {
    if (direction === 'withdrawal' && this.payoutApiUser && this.payoutApiKey) {
      const { res, json } = await this.fetchStatus(reference, this.payoutApiUser, this.payoutApiKey);
      if (!res.ok) {
        throw new Error(json?.message ?? json?.error ?? `Fapshi status check failed (${res.status})`);
      }
      return mapFapshiStatus(json?.status);
    }

    const primary = await this.fetchStatus(reference, this.apiUser, this.apiKey);
    if (!direction && primary.res.status === 404 && this.payoutApiUser && this.payoutApiKey) {
      const fallback = await this.fetchStatus(reference, this.payoutApiUser, this.payoutApiKey);
      if (!fallback.res.ok) {
        throw new Error(fallback.json?.message ?? fallback.json?.error ?? `Fapshi status check failed (${fallback.res.status})`);
      }
      return mapFapshiStatus(fallback.json?.status);
    }

    if (!primary.res.ok) {
      throw new Error(primary.json?.message ?? primary.json?.error ?? `Fapshi status check failed (${primary.res.status})`);
    }
    return mapFapshiStatus(primary.json?.status);
  }

  verifyWebhook(rawBody: string, signature: string): boolean {
    if (this.webhookSecret && signature) {
      return verifyHmac(rawBody, signature, this.webhookSecret);
    }
    return false;
  }
}

export class NkwaPayProvider implements PaymentProvider {
  private readonly fetcher: typeof fetch;
  private readonly baseUrl: string;
  private readonly depositPaylinkUrl?: string;
  private readonly withdrawalPaylinkUrl?: string;

  constructor(
    private readonly apiKey: string,
    baseUrl: string,
    private readonly webhookSecret: string,
    options?: { depositPaylinkUrl?: string; withdrawalPaylinkUrl?: string; fetcher?: typeof fetch },
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.depositPaylinkUrl = options?.depositPaylinkUrl;
    this.withdrawalPaylinkUrl = options?.withdrawalPaylinkUrl;
    this.fetcher = options?.fetcher ?? fetch;
  }

  private async postAction(path: '/collect' | '/disburse', input: PaymentRequestInput, fallbackPaylinkUrl?: string): Promise<ProviderResult> {
    const label = input.direction === 'deposit' ? 'Deposit' : 'Withdrawal';
    const res = await this.fetcher(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': this.apiKey,
      },
      body: JSON.stringify({
        amount: input.amount,
        phoneNumber: normalizeCameroonApiPhone(input.phone),
        description: `MY LIFE OS ${label} ${input.requestId}`,
      }),
    });

    const text = await res.text();
    let json: any = {};
    try { json = text ? JSON.parse(text) : {}; } catch { json = {}; }
    if (!res.ok) {
      throw new Error(json?.message ?? json?.error ?? `Nkwa Pay request failed (${res.status})`);
    }

    const reference = json?.id ?? json?.payment?.id ?? json?.data?.id;
    if (typeof reference !== 'string' || !reference) {
      throw new Error('Nkwa Pay response missing payment reference');
    }

    const rawStatus = json?.status ?? json?.payment?.status ?? json?.data?.status;
    const status = mapNkwaStatus(rawStatus);
    const apiPaylink = json?.paylinkUrl ?? json?.paymentUrl ?? json?.checkoutUrl ?? json?.payment?.paylinkUrl;
    const paylinkUrl =
      typeof apiPaylink === 'string' && apiPaylink
        ? apiPaylink
        : fallbackPaylinkUrl
          ? buildExternalPaylinkUrl(fallbackPaylinkUrl, input, reference)
          : undefined;

    return { reference, status, ...(paylinkUrl ? { paylinkUrl } : {}) };
  }

  requestDeposit(input: PaymentRequestInput) {
    return this.postAction('/collect', input, this.depositPaylinkUrl);
  }

  requestWithdrawal(input: PaymentRequestInput) {
    return this.postAction('/disburse', input, this.withdrawalPaylinkUrl);
  }

  async getStatus(reference: string): Promise<PaymentStatus> {
    const res = await this.fetcher(`${this.baseUrl}/payments/${encodeURIComponent(reference)}`, {
      method: 'GET',
      headers: { 'X-API-Key': this.apiKey },
    });
    const text = await res.text();
    let json: any = {};
    try { json = text ? JSON.parse(text) : {}; } catch { json = {}; }
    if (!res.ok) {
      throw new Error(json?.message ?? json?.error ?? `Nkwa Pay status check failed (${res.status})`);
    }
    return mapNkwaStatus(json?.status ?? json?.payment?.status ?? json?.data?.status);
  }

  verifyWebhook(rawBody: string, signature: string) {
    return verifyHmac(rawBody, signature, this.webhookSecret);
  }
}

export class PaylinkOnlyProvider implements PaymentProvider {
  private readonly depositPaylinkUrl?: string;
  private readonly withdrawalPaylinkUrl?: string;

  constructor(
    private readonly webhookSecret: string,
    options?: { depositPaylinkUrl?: string; withdrawalPaylinkUrl?: string },
  ) {
    this.depositPaylinkUrl = options?.depositPaylinkUrl;
    this.withdrawalPaylinkUrl = options?.withdrawalPaylinkUrl;
  }

  async requestDeposit(input: PaymentRequestInput): Promise<ProviderResult> {
    if (!this.depositPaylinkUrl) {
      throw new Error('Nkwa Pay deposit paylink URL is not configured (set NKWA_PAY_DEPOSIT_PAYLINK_URL or NKWA_PAY_API_KEY)');
    }
    const reference = `nkwa_link_${input.requestId}`;
    return {
      reference,
      status: 'pending',
      paylinkUrl: buildExternalPaylinkUrl(this.depositPaylinkUrl, input, reference),
    };
  }

  async requestWithdrawal(input: PaymentRequestInput): Promise<ProviderResult> {
    if (!this.withdrawalPaylinkUrl) {
      throw new Error('Nkwa Pay withdrawal paylink URL is not configured (set NKWA_PAY_WITHDRAWAL_PAYLINK_URL or NKWA_PAY_API_KEY)');
    }
    const reference = `nkwa_link_${input.requestId}`;
    return {
      reference,
      status: 'pending',
      paylinkUrl: buildExternalPaylinkUrl(this.withdrawalPaylinkUrl, input, reference),
    };
  }

  async getStatus(_reference: string): Promise<PaymentStatus> {
    return 'pending';
  }

  verifyWebhook(rawBody: string, signature: string) {
    return verifyHmac(rawBody, signature, this.webhookSecret);
  }
}

abstract class LiveProviderStub implements PaymentProvider {
  constructor(protected secret: string, private providerName: string) {}
  protected unavailable(): never {
    throw new Error(`${this.providerName} provider is not configured (set FAPSHI_API_USER / FAPSHI_API_KEY or NKWA_PAY_API_KEY)`);
  }
  async requestDeposit(_input: PaymentRequestInput): Promise<ProviderResult> { return this.unavailable(); }
  async requestWithdrawal(_input: PaymentRequestInput): Promise<ProviderResult> { return this.unavailable(); }
  async getStatus(_reference: string): Promise<PaymentStatus> { return this.unavailable(); }
  verifyWebhook(rawBody: string, signature: string) { return verifyHmac(rawBody, signature, this.secret); }
}
export class MtnProvider extends LiveProviderStub { constructor(secret: string) { super(secret, 'MTN MoMo'); } }
export class OrangeProvider extends LiveProviderStub { constructor(secret: string) { super(secret, 'Orange Money'); } }
