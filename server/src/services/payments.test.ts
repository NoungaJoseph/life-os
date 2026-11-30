import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildExternalPaylinkUrl,
  classifyPaymentRequestCleanup,
  computePaymentFee,
  DEPOSIT_PENDING_EXPIRY_MS,
  detectCameroonOperator,
  FapshiProvider,
  mapFapshiStatus,
  mapNkwaStatus,
  mergeWalletTransactions,
  NkwaPayProvider,
  normalizeCameroonApiPhone,
  normalizeCameroonLocalPhone,
  PaylinkOnlyProvider,
  SandboxProvider,
  signPaylinkToken,
  verifyHmac,
  verifyPaylinkToken,
  webhookSignature,
} from './payments';

test('detects Cameroon mobile-money prefixes and leaves unknown numbers alone', () => {
  assert.equal(detectCameroonOperator('+237 671 234 567'), 'mtn');
  assert.equal(detectCameroonOperator('655123456'), 'orange');
  assert.equal(detectCameroonOperator('640123456'), 'orange');
  assert.equal(detectCameroonOperator('612345678'), null);
});

test('webhook HMAC verification is exact and timing-safe', () => {
  const body = JSON.stringify({ reference: 'abc', status: 'succeeded' });
  const signature = webhookSignature(body, 'a-secret-long-enough');
  assert.equal(verifyHmac(body, signature, 'a-secret-long-enough'), true);
  assert.equal(verifyHmac(`${body}x`, signature, 'a-secret-long-enough'), false);
  assert.equal(verifyHmac(body, 'bad', 'a-secret-long-enough'), false);
});

test('sandbox provider supports deterministic success and failure', async () => {
  const input = { requestId: 'req-1', amount: 1000, currency: 'XAF' as const, phone: '671234567', direction: 'deposit' as const };
  const success = new SandboxProvider('a-secret-long-enough', 0, 1);
  const ok = await success.requestDeposit(input);
  assert.equal(ok.status, 'succeeded'); assert.equal(await success.getStatus(ok.reference), 'succeeded');
  const failure = new SandboxProvider('a-secret-long-enough', 0, 0);
  assert.equal((await failure.requestWithdrawal({ ...input, direction: 'withdrawal' })).status, 'failed');
});

test('normalizeCameroonApiPhone, mapNkwaStatus, and paylink tokens work cleanly', () => {
  assert.equal(normalizeCameroonApiPhone('+237 671 06 31 70'), '237671063170');
  assert.equal(normalizeCameroonApiPhone('690123456'), '237690123456');
  assert.equal(normalizeCameroonApiPhone('00237671063170'), '237671063170');

  assert.equal(mapNkwaStatus('SUCCESSFUL'), 'succeeded');
  assert.equal(mapNkwaStatus('completed'), 'succeeded');
  assert.equal(mapNkwaStatus('FAILED'), 'failed');
  assert.equal(mapNkwaStatus('cancelled'), 'failed');
  assert.equal(mapNkwaStatus('PENDING'), 'processing');

  const url = buildExternalPaylinkUrl('https://pay.mynkwa.com/link/demo?merchant=1', {
    amount: 5000,
    phone: '671063170',
    direction: 'deposit',
  }, 'pay_123');
  assert.ok(url.includes('merchant=1'));
  assert.ok(url.includes('amount=5000'));
  assert.ok(url.includes('phone=237671063170'));
  assert.ok(url.includes('reference=pay_123'));

  const secret = 'super-secret-token-key';
  const token = signPaylinkToken('req-1', secret);
  assert.equal(verifyPaylinkToken('req-1', token, secret), true);
  assert.equal(verifyPaylinkToken('req-2', token, secret), false);
  assert.equal(verifyPaylinkToken('req-1', 'bad', secret), false);
});

test('NkwaPayProvider posts /collect, /disburse and queries /payments/:id', async () => {
  const calls: { url: string; method?: string; headers?: any; body?: string }[] = [];
  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), method: init?.method, headers: init?.headers, body: init?.body as string });
    if (String(url).endsWith('/collect')) {
      return new Response(JSON.stringify({ id: 'nk_dep_1', status: 'PENDING' }), { status: 200 });
    }
    if (String(url).endsWith('/disburse')) {
      return new Response(JSON.stringify({ id: 'nk_wd_1', status: 'SUCCESSFUL' }), { status: 200 });
    }
    return new Response(JSON.stringify({ id: 'nk_dep_1', status: 'SUCCESSFUL' }), { status: 200 });
  }) as typeof fetch;

  const provider = new NkwaPayProvider('test-key', 'https://api.pay.staging.mynkwa.com/', 'webhook-secret-1234', {
    depositPaylinkUrl: 'https://pay.mynkwa.com/pay/demo',
    fetcher: mockFetch,
  });

  const dep = await provider.requestDeposit({ requestId: 'req-dep', amount: 2500, currency: 'XAF', phone: '671063170', direction: 'deposit' });
  assert.equal(dep.reference, 'nk_dep_1');
  assert.equal(dep.status, 'processing');
  assert.ok(dep.paylinkUrl?.startsWith('https://pay.mynkwa.com/pay/demo?'));
  assert.equal(calls[0].url, 'https://api.pay.staging.mynkwa.com/collect');
  assert.equal(calls[0].headers['X-API-Key'], 'test-key');
  assert.deepEqual(JSON.parse(calls[0].body!), { amount: 2500, phoneNumber: '237671063170', description: 'MY LIFE OS Deposit req-dep' });

  const wd = await provider.requestWithdrawal({ requestId: 'req-wd', amount: 1500, currency: 'XAF', phone: '237690123456', direction: 'withdrawal' });
  assert.equal(wd.reference, 'nk_wd_1');
  assert.equal(wd.status, 'succeeded');
  assert.equal(calls[1].url, 'https://api.pay.staging.mynkwa.com/disburse');

  assert.equal(await provider.getStatus('nk_dep_1'), 'succeeded');
  assert.equal(calls[2].url, 'https://api.pay.staging.mynkwa.com/payments/nk_dep_1');
});

test('PaylinkOnlyProvider builds deposit and withdrawal paylinks and requires configured URLs', async () => {
  const provider = new PaylinkOnlyProvider('webhook-secret-1234', {
    depositPaylinkUrl: 'https://pay.mynkwa.com/deposit-link',
  });
  const dep = await provider.requestDeposit({ requestId: 'r1', amount: 1000, currency: 'XAF', phone: '671063170', direction: 'deposit' });
  assert.equal(dep.reference, 'nkwa_link_r1');
  assert.equal(dep.status, 'pending');
  assert.ok(dep.paylinkUrl?.includes('https://pay.mynkwa.com/deposit-link'));

  await assert.rejects(
    () => provider.requestWithdrawal({ requestId: 'r2', amount: 1000, currency: 'XAF', phone: '671063170', direction: 'withdrawal' }),
    /NKWA_PAY_WITHDRAWAL_PAYLINK_URL/,
  );
});

test('normalizeCameroonLocalPhone and mapFapshiStatus handle Fapshi formats accurately', () => {
  assert.equal(normalizeCameroonLocalPhone('+237 671 06 31 70'), '671063170');
  assert.equal(normalizeCameroonLocalPhone('237690123456'), '690123456');
  assert.equal(normalizeCameroonLocalPhone('00237670000000'), '670000000');
  assert.equal(normalizeCameroonLocalPhone('670000000'), '670000000');

  assert.equal(mapFapshiStatus('CREATED'), 'pending');
  assert.equal(mapFapshiStatus('PENDING'), 'processing');
  assert.equal(mapFapshiStatus('SUCCESSFUL'), 'succeeded');
  assert.equal(mapFapshiStatus('FAILED'), 'failed');
  assert.equal(mapFapshiStatus('EXPIRED'), 'failed');
});

test('FapshiProvider triggers direct USSD pay by default and supports paylink flow, payouts, and status', async () => {
  const calls: { url: string; method?: string; headers?: any; body?: string }[] = [];
  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), method: init?.method, headers: init?.headers, body: init?.body as string });
    const u = String(url);
    if (u.endsWith('/direct-pay')) {
      return new Response(JSON.stringify({ transId: 'fap_dir_1', status: 'CREATED' }), { status: 200 });
    }
    if (u.endsWith('/initiate-pay')) {
      return new Response(JSON.stringify({ transId: 'fap_dep_1', link: 'https://checkout.fapshi.com/pay/fap_dep_1' }), { status: 200 });
    }
    if (u.endsWith('/payout')) {
      return new Response(JSON.stringify({ transId: 'fap_wd_1', status: 'PENDING' }), { status: 200 });
    }
    return new Response(JSON.stringify({ transId: 'fap_dep_1', status: 'SUCCESSFUL' }), { status: 200 });
  }) as typeof fetch;

  const directProvider = new FapshiProvider('col-user', 'col-key', 'https://sandbox.fapshi.com/', {
    payoutApiUser: 'pay-user',
    payoutApiKey: 'pay-key',
    flow: 'direct',
    fetcher: mockFetch,
  });

  const dir = await directProvider.requestDeposit({
    requestId: '11111111-1111-1111-1111-111111111111',
    userId: 'user-42',
    amount: 5175,
    currency: 'XAF',
    phone: '+237670000000',
    direction: 'deposit',
  });
  assert.equal(dir.reference, 'fap_dir_1');
  assert.equal(dir.status, 'pending');
  assert.equal(dir.paylinkUrl, undefined);
  assert.equal(calls[0].url, 'https://sandbox.fapshi.com/direct-pay');
  assert.equal(calls[0].headers.apiuser, 'col-user');
  assert.equal(calls[0].headers.apikey, 'col-key');
  assert.deepEqual(JSON.parse(calls[0].body!), {
    amount: 5175,
    phone: '670000000',
    medium: 'mobile money',
    externalId: '11111111-1111-1111-1111-111111111111',
    userId: 'user-42',
    message: 'MY LIFE OS Deposit 11111111',
  });

  const paylinkProvider = new FapshiProvider('col-user', 'col-key', 'https://sandbox.fapshi.com/', {
    fetcher: mockFetch,
  });

  const dep = await paylinkProvider.requestDeposit({
    requestId: '11111111-1111-1111-1111-111111111111',
    userId: 'user-42',
    amount: 5000,
    currency: 'XAF',
    phone: '+237670000000',
    direction: 'deposit',
    redirectUrl: 'https://lifeos-backend-gs37.onrender.com/paylinks/111?token=abc',
  });
  assert.equal(dep.reference, 'fap_dep_1');
  assert.equal(dep.status, 'pending');
  assert.equal(dep.paylinkUrl, 'https://checkout.fapshi.com/pay/fap_dep_1');
  assert.equal(calls[1].url, 'https://sandbox.fapshi.com/initiate-pay');

  await assert.rejects(
    () => directProvider.requestDeposit({ requestId: 'r-small', amount: 50, currency: 'XAF', phone: '670000000', direction: 'deposit' }),
    /Minimum deposit amount is 100 XAF/,
  );

  const wd = await directProvider.requestWithdrawal({
    requestId: '22222222-2222-2222-2222-222222222222',
    amount: 2500,
    currency: 'XAF',
    phone: '+237 690 00 00 00',
    direction: 'withdrawal',
  });
  assert.equal(wd.reference, 'fap_wd_1');
  assert.equal(wd.status, 'processing');
  assert.equal(calls[2].url, 'https://sandbox.fapshi.com/payout');
  assert.equal(calls[2].headers.apiuser, 'pay-user');
  assert.equal(calls[2].headers.apikey, 'pay-key');
  assert.deepEqual(JSON.parse(calls[2].body!), {
    amount: 2500,
    phone: '690000000',
    medium: 'orange money',
    externalId: '22222222-2222-2222-2222-222222222222',
    message: 'MY LIFE OS Withdrawal 22222222',
  });

  assert.equal(await directProvider.getStatus('fap_dep_1', 'deposit'), 'succeeded');
  assert.equal(calls[3].headers.apiuser, 'col-user');
  assert.equal(await directProvider.getStatus('fap_wd_1', 'withdrawal'), 'succeeded');
  assert.equal(calls[4].headers.apiuser, 'pay-user');

  const collectOnly = new FapshiProvider('col-user', 'col-key', 'https://sandbox.fapshi.com', { fetcher: mockFetch });
  await assert.rejects(
    () => collectOnly.requestWithdrawal({ requestId: 'w-no-key', amount: 1000, currency: 'XAF', phone: '670000000', direction: 'withdrawal' }),
    /FAPSHI_PAYOUT_API_USER/,
  );
});

test('computePaymentFee adds 3.5% on top for deposits and keeps withdrawals free at 0%', async () => {
  assert.deepEqual(computePaymentFee(100, 3.5, 'deposit'), {
    walletAmount: 100,
    grossAmount: 104,
    feePercent: 3.5,
    feeAmount: 4,
    netAmount: 100,
  });
  assert.deepEqual(computePaymentFee(10000, 3.5, 'deposit'), {
    walletAmount: 10000,
    grossAmount: 10350,
    feePercent: 3.5,
    feeAmount: 350,
    netAmount: 10000,
  });
  assert.deepEqual(computePaymentFee(10000, 0, 'withdrawal'), {
    walletAmount: 10000,
    grossAmount: 10000,
    feePercent: 0,
    feeAmount: 0,
    netAmount: 10000,
  });
  assert.throws(() => computePaymentFee(0, 3.5, 'deposit'));
  assert.throws(() => computePaymentFee(100.5, 3.5, 'deposit'));

  const mismatched = new FapshiProvider('col-user', 'FAK_TEST_demo123', 'https://live.fapshi.com');
  await assert.rejects(
    () => mismatched.requestDeposit({ requestId: 'r-mismatch', amount: 104, currency: 'XAF', phone: '670000000', direction: 'deposit' }),
    /Sandbox key/,
  );
});

test('classifyPaymentRequestCleanup deletes uninitiated errors and expires stale pending deposits', () => {
  const now = Date.UTC(2026, 10, 30, 12, 0, 0);
  assert.equal(
    classifyPaymentRequestCleanup({ direction: 'deposit', status: 'pending', provider_reference: null, transaction_id: null }, now),
    'delete',
  );
  assert.equal(
    classifyPaymentRequestCleanup({
      direction: 'deposit',
      status: 'pending',
      provider_reference: 'fap_1',
      created_at: new Date(now - 5 * 60_000).toISOString(),
    }, now),
    'keep',
  );
  assert.equal(
    classifyPaymentRequestCleanup({
      direction: 'deposit',
      status: 'pending',
      provider_reference: 'fap_1',
      created_at: new Date(now - DEPOSIT_PENDING_EXPIRY_MS - 1000).toISOString(),
    }, now),
    'expire',
  );
  assert.equal(
    classifyPaymentRequestCleanup({
      direction: 'deposit',
      status: 'failed',
      provider_reference: 'fap_1',
      created_at: new Date(now - 60 * 60_000).toISOString(),
    }, now),
    'keep',
  );
  assert.equal(
    classifyPaymentRequestCleanup({
      direction: 'withdrawal',
      status: 'pending',
      provider_reference: 'fap_w1',
      created_at: new Date(now - 60 * 60_000).toISOString(),
    }, now),
    'keep',
  );
});

test('mergeWalletTransactions keeps failed deposits and failed withdrawals cleanly without internal duplicates', () => {
  const ledgerRows = [
    {
      id: 'tx-wd-fail',
      kind: 'withdrawal',
      status: 'reversed',
      amount: 500,
      currency: 'XAF',
      created_at: '2026-11-30T11:00:00Z',
      metadata: { stage: 'hold', payment_request_id: 'pr-wd-fail' },
    },
    {
      id: 'tx-wd-rev',
      kind: 'reversal',
      status: 'succeeded',
      amount: 500,
      currency: 'XAF',
      created_at: '2026-11-30T11:00:05Z',
      metadata: { payment_request_id: 'pr-wd-fail' },
    },
    {
      id: 'tx-wd-ok',
      kind: 'withdrawal',
      status: 'succeeded',
      amount: 1000,
      currency: 'XAF',
      created_at: '2026-11-30T10:00:00Z',
      metadata: { stage: 'hold', payment_request_id: 'pr-wd-ok' },
    },
    {
      id: 'tx-wd-adj',
      kind: 'adjustment',
      status: 'succeeded',
      amount: 1000,
      currency: 'XAF',
      created_at: '2026-11-30T10:00:10Z',
      metadata: { payment_request_id: 'pr-wd-ok' },
    },
  ];
  const paymentRows = [
    {
      id: 'pr-dep-fail',
      direction: 'deposit' as const,
      status: 'failed',
      amount: 200,
      currency: 'XAF',
      created_at: '2026-11-30T12:00:00Z',
      provider_reference: 'fap_fail',
      transaction_id: null,
    },
    {
      id: 'pr-dep-pend',
      direction: 'deposit' as const,
      status: 'processing',
      amount: 300,
      currency: 'XAF',
      created_at: '2026-11-30T11:30:00Z',
      provider_reference: 'fap_pend',
      transaction_id: null,
    },
    {
      id: 'pr-dep-broken',
      direction: 'deposit' as const,
      status: 'pending',
      amount: 100,
      currency: 'XAF',
      created_at: '2026-11-30T11:15:00Z',
      provider_reference: null,
      transaction_id: null,
    },
    {
      id: 'pr-wd-fail',
      direction: 'withdrawal' as const,
      status: 'failed',
      amount: 500,
      currency: 'XAF',
      created_at: '2026-11-30T11:00:00Z',
      provider_reference: null,
      transaction_id: 'tx-wd-fail',
    },
    {
      id: 'pr-wd-ok',
      direction: 'withdrawal' as const,
      status: 'succeeded',
      amount: 1000,
      currency: 'XAF',
      created_at: '2026-11-30T10:00:00Z',
      provider_reference: 'fap_wd_ok',
      transaction_id: 'tx-wd-ok',
    },
  ];

  const all = mergeWalletTransactions(ledgerRows, paymentRows);
  assert.deepEqual(
    all.map((r) => [r.kind, r.status, r.amount]),
    [
      ['deposit', 'failed', 200],
      ['deposit', 'processing', 300],
      ['withdrawal', 'failed', 500],
      ['withdrawal', 'succeeded', 1000],
    ],
  );

  const failedOnly = mergeWalletTransactions(ledgerRows, paymentRows, { status: 'failed' });
  assert.deepEqual(failedOnly.map((r) => [r.kind, r.status, r.amount]), [
    ['deposit', 'failed', 200],
    ['withdrawal', 'failed', 500],
  ]);

  const pendingOnly = mergeWalletTransactions(ledgerRows, paymentRows, { status: 'pending' });
  assert.deepEqual(pendingOnly.map((r) => [r.kind, r.status, r.amount]), [
    ['deposit', 'processing', 300],
  ]);
});
