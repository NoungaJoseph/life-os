import { Router } from 'express';
import { env } from '../config/env';
import { adminClient } from '../config/supabase';
import { fapshiConfig, paymentProvider } from '../services/payment-provider';
import { mapNkwaStatus, PaymentOperator, verifyHmac } from '../services/payments';
import { settlePayment } from '../services/wallet-ledger';
import { asyncHandler } from '../utils/asyncHandler';
import { badRequest, forbidden, notFound } from '../utils/errors';
import { ok } from '../utils/response';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const paymentWebhookRouter = Router();
paymentWebhookRouter.post('/:provider', asyncHandler(async (req, res) => {
  const providerName = req.params.provider as PaymentOperator | 'nkwa' | 'fapshi';
  if (!['sandbox', 'mtn', 'orange', 'nkwa', 'fapshi'].includes(providerName)) throw notFound();
  const signature = req.get('X-Payment-Signature') ?? req.get('X-Nkwa-Signature') ?? req.get('X-Webhook-Signature') ?? '';
  const raw = (req as any).rawBody ?? JSON.stringify(req.body);

  if (providerName === 'fapshi') {
    const fapshi = fapshiConfig();
    if (!fapshi.apiEnabled) throw forbidden('Fapshi is not configured');
    const webhookSecret = env.FAPSHI_WEBHOOK_SECRET?.trim();
    if (webhookSecret && signature && !verifyHmac(raw, signature, webhookSecret)) {
      throw forbidden('Invalid webhook signature');
    }

    const body = req.body ?? {};
    const transId = typeof (body.transId ?? body.trans_id ?? body.reference) === 'string'
      ? String(body.transId ?? body.trans_id ?? body.reference).trim()
      : '';
    const externalId = typeof (body.externalId ?? body.external_id) === 'string'
      ? String(body.externalId ?? body.external_id).trim()
      : '';
    if (!transId && !externalId) {
      throw badRequest('Invalid Fapshi webhook payload');
    }

    let request: { data: any; error: any } = { data: null, error: null };
    if (transId) {
      request = await adminClient
        .from('payment_requests')
        .select('*')
        .in('provider', ['mtn', 'orange'])
        .eq('provider_reference', transId)
        .maybeSingle();
    }
    if (!request.data && externalId && UUID_RE.test(externalId)) {
      request = await adminClient
        .from('payment_requests')
        .select('*')
        .in('provider', ['mtn', 'orange'])
        .eq('id', externalId)
        .maybeSingle();
    }
    if (request.error) throw badRequest(request.error.message);
    if (!request.data) return ok(res, { accepted: true, unmatched: true });

    const reference = transId || String(request.data.provider_reference ?? '');
    if (!reference) throw badRequest('Missing Fapshi transaction reference');

    const verifiedStatus = await paymentProvider(request.data.provider as PaymentOperator).getStatus(
      reference,
      request.data.direction,
    );
    if (verifiedStatus !== 'succeeded' && verifiedStatus !== 'failed') {
      return ok(res, { accepted: true, status: verifiedStatus });
    }

    const eventId = `fapshi:${reference}:${verifiedStatus}`;
    const event = await adminClient
      .from('payment_webhook_events')
      .insert({ provider: 'fapshi', event_id: eventId, provider_reference: reference, status: verifiedStatus, payload: body })
      .select()
      .maybeSingle();
    if (event.error?.code === '23505') return ok(res, { duplicate: true });
    if (event.error) throw badRequest(event.error.message);

    await settlePayment(request.data, verifiedStatus);
    return ok(res, { accepted: true, status: verifiedStatus });
  }

  if (providerName === 'nkwa') {
    const secret = env.NKWA_PAY_WEBHOOK_SECRET?.trim() || env.PAYMENTS_WEBHOOK_SECRET;
    if (!verifyHmac(raw, signature, secret)) throw forbidden('Invalid webhook signature');
    const body = req.body ?? {};
    const reference = body.reference ?? body.id ?? body.payment?.id;
    const mapped = mapNkwaStatus(body.status ?? body.payment?.status);
    if (typeof reference !== 'string' || !reference || (mapped !== 'succeeded' && mapped !== 'failed')) {
      throw badRequest('Invalid webhook payload');
    }
    const eventId = typeof body.event_id === 'string' && body.event_id ? body.event_id : `nkwa:${reference}:${mapped}`;
    const event = await adminClient
      .from('payment_webhook_events')
      .insert({ provider: 'nkwa', event_id: eventId, provider_reference: reference, status: mapped, payload: body })
      .select()
      .maybeSingle();
    if (event.error?.code === '23505') return ok(res, { duplicate: true });
    if (event.error) throw badRequest(event.error.message);
    const request = await adminClient
      .from('payment_requests')
      .select('*')
      .in('provider', ['mtn', 'orange'])
      .eq('provider_reference', reference)
      .maybeSingle();
    if (!request.data) return ok(res, { accepted: true, unmatched: true });
    await settlePayment(request.data, mapped);
    return ok(res, { accepted: true });
  }

  if (!paymentProvider(providerName).verifyWebhook(raw, signature)) throw forbidden('Invalid webhook signature');
  const { event_id, reference, status } = req.body ?? {};
  if (typeof event_id !== 'string' || typeof reference !== 'string' || !['succeeded', 'failed'].includes(status)) {
    throw badRequest('Invalid webhook payload');
  }
  const event = await adminClient
    .from('payment_webhook_events')
    .insert({ provider: providerName, event_id, provider_reference: reference, status, payload: req.body })
    .select()
    .maybeSingle();
  if (event.error?.code === '23505') return ok(res, { duplicate: true });
  if (event.error) throw badRequest(event.error.message);
  const request = await adminClient
    .from('payment_requests')
    .select('*')
    .eq('provider', providerName)
    .eq('provider_reference', reference)
    .maybeSingle();
  if (!request.data) return ok(res, { accepted: true, unmatched: true });
  await settlePayment(request.data, status);
  return ok(res, { accepted: true });
}));
