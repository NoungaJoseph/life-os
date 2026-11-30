import { env } from '../config/env';
import {
  FapshiProvider,
  MtnProvider,
  NkwaPayProvider,
  OrangeProvider,
  PaylinkOnlyProvider,
  PaymentOperator,
  PaymentProvider,
  SandboxProvider,
} from './payments';

export function fapshiConfig() {
  const apiUser = env.FAPSHI_API_USER?.trim() || '';
  const apiKey = env.FAPSHI_API_KEY?.trim() || '';
  const payoutApiUser = env.FAPSHI_PAYOUT_API_USER?.trim() || '';
  const payoutApiKey = env.FAPSHI_PAYOUT_API_KEY?.trim() || '';
  return {
    apiEnabled: Boolean(apiUser && apiKey),
    payoutEnabled: Boolean(payoutApiUser && payoutApiKey),
    apiUser,
    apiKey,
    payoutApiUser: payoutApiUser || undefined,
    payoutApiKey: payoutApiKey || undefined,
    baseUrl: env.fapshiBaseUrl,
    flow: env.FAPSHI_PAYMENT_FLOW,
    mode: env.PAYMENTS_MODE,
  };
}

export function nkwaPayConfig() {
  return {
    apiEnabled: Boolean(env.NKWA_PAY_API_KEY?.trim()),
    depositPaylinkUrl: env.NKWA_PAY_DEPOSIT_PAYLINK_URL?.trim() || undefined,
    withdrawalPaylinkUrl: env.NKWA_PAY_WITHDRAWAL_PAYLINK_URL?.trim() || undefined,
    mode: env.PAYMENTS_MODE,
  };
}

export function activePaymentGateway(operator?: PaymentOperator): 'sandbox' | 'fapshi' | 'nkwa' | 'unconfigured' {
  if (operator === 'sandbox') return 'sandbox';
  if (fapshiConfig().apiEnabled) return 'fapshi';
  const nkwa = nkwaPayConfig();
  if (nkwa.apiEnabled || nkwa.depositPaylinkUrl || nkwa.withdrawalPaylinkUrl) return 'nkwa';
  return 'unconfigured';
}

export function paymentProvider(name: PaymentOperator): PaymentProvider {
  if (name === 'sandbox') {
    return new SandboxProvider(
      env.PAYMENTS_WEBHOOK_SECRET,
      env.SANDBOX_PAYMENT_DELAY_MS,
      env.SANDBOX_PAYMENT_SUCCESS_RATE,
    );
  }

  const fapshi = fapshiConfig();
  if (fapshi.apiEnabled) {
    return new FapshiProvider(fapshi.apiUser, fapshi.apiKey, fapshi.baseUrl, {
      payoutApiUser: fapshi.payoutApiUser,
      payoutApiKey: fapshi.payoutApiKey,
      webhookSecret: env.FAPSHI_WEBHOOK_SECRET?.trim(),
      flow: fapshi.flow,
    });
  }

  const cfg = nkwaPayConfig();
  const webhookSecret = env.NKWA_PAY_WEBHOOK_SECRET?.trim() || env.PAYMENTS_WEBHOOK_SECRET;
  if (cfg.apiEnabled) {
    return new NkwaPayProvider(env.NKWA_PAY_API_KEY!.trim(), env.nkwaPayBaseUrl, webhookSecret, {
      depositPaylinkUrl: cfg.depositPaylinkUrl,
      withdrawalPaylinkUrl: cfg.withdrawalPaylinkUrl,
    });
  }

  if (cfg.depositPaylinkUrl || cfg.withdrawalPaylinkUrl) {
    return new PaylinkOnlyProvider(webhookSecret, {
      depositPaylinkUrl: cfg.depositPaylinkUrl,
      withdrawalPaylinkUrl: cfg.withdrawalPaylinkUrl,
    });
  }

  if (name === 'mtn') return new MtnProvider(env.PAYMENTS_WEBHOOK_SECRET);
  return new OrangeProvider(env.PAYMENTS_WEBHOOK_SECRET);
}
