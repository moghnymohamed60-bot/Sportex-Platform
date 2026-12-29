import { depositRefundable } from '@/shared';
import { expect, it, vi } from 'vitest';
import { demoCards, MockPaymentProvider } from '@/server/payments/mock.provider';
import { WebhookRefused } from '@/server/payments/payment-provider';
import { paymobSignature, PaymobProvider } from '@/server/payments/paymob.provider';

const at = (value: string) => new Date(`2026-12-${value}:00Z`);

it.each([
  ['25 hours before', '05T10:00', '06T11:00', true],
  ['exactly 24 hours before', '05T11:00', '06T11:00', true],
  ['23 hours before', '05T12:00', '06T11:00', false],
  ['after the start', '06T12:00', '06T11:00', false],
])('refunds a deposit paid long ago, cancelled %s: %s', (_when, now, startsAt, expected) => {
  const times = { paidAt: at('01T00:00'), now: at(now), startsAt: at(startsAt) };
  expect(depositRefundable(times)).toBe(expected);
});

it('refunds a late booking only within 10 minutes of paying', () => {
  const booked = { paidAt: at('05T10:00'), startsAt: at('05T14:00') };
  expect(depositRefundable({ ...booked, now: at('05T10:10') })).toBe(true);
  expect(depositRefundable({ ...booked, now: at('05T10:11') })).toBe(false);
});

it('checks a demo card the way a bank page does', () => {
  const provider = new MockPaymentProvider('secret', 'https://api.test');
  const card = { number: demoCards.approved, expiry: '12/30', cvc: '123' };
  const check = (change: object) => provider.checkCard({ ...card, ...change }, at('05T10:00'));
  expect(check({})).toBeUndefined();
  expect(check({ expiry: '12/26' })).toBeUndefined();
  expect(check({ number: demoCards.declined })).toBe('PAYMENT_FAILED');
  expect(check({ number: '4242424242424241' })).toBe('CARD_INVALID');
  expect(check({ expiry: '11/26' })).toBe('CARD_INVALID');
  expect(check({ cvc: '1' })).toBe('CARD_INVALID');
});

const config = {
  secretKey: 'sk',
  publicKey: 'pk',
  hmacSecret: 'hmac',
  cardIntegrationId: 11,
  walletIntegrationId: 22,
};
const transaction = {
  amount_cents: 10000,
  created_at: '2026-12-05T10:00:00.000000',
  currency: 'EGP',
  error_occured: false,
  has_parent_transaction: false,
  id: 192036465,
  integration_id: 11,
  is_3d_secure: true,
  is_auth: false,
  is_capture: false,
  is_refunded: false,
  is_standalone_payment: true,
  is_voided: false,
  order: { id: 217503754, merchant_order_id: 'payment-1' },
  owner: 302852,
  pending: false,
  source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' },
  success: true,
};
const message = (change: object = {}) => {
  const obj = { ...transaction, ...change };
  return [{ type: 'TRANSACTION', obj }, { hmac: paymobSignature(obj, config.hmacSecret) }] as const;
};

it('reads a signed Paymob message and refuses a changed one', () => {
  const provider = new PaymobProvider(config);
  expect(provider.readWebhook(...message())).toEqual({
    reference: 'payment-1',
    order: '217503754',
    providerRef: '192036465',
    amountPiastres: 10000,
    currency: 'EGP',
    success: true,
  });
  expect(provider.readWebhook(...message({ success: false }))).toMatchObject({
    success: false,
    failure: 'PAYMENT_FAILED',
  });
  expect(provider.readWebhook(...message({ pending: true }))).toBeNull();
  expect(provider.readWebhook(...message({ is_refunded: true }))).toBeNull();
  const [body, query] = message({ success: false });
  const forged = { ...body, obj: { ...body.obj, success: true } };
  expect(() => provider.readWebhook(forged, query)).toThrow(WebhookRefused);
  expect(() => provider.readWebhook(body, {})).toThrow(WebhookRefused);
});

it('opens the Paymob page for the chosen method and refunds a transaction', async () => {
  const send = vi.fn<typeof fetch>(async (url) =>
    Response.json(
      String(url).includes('refund')
        ? { id: 5, success: true }
        : { client_secret: 'cs', intention_order_id: 217503754 },
    ),
  );
  const provider = new PaymobProvider(config, send);
  const opened = await provider.start({
    reference: 'payment-1',
    amountPiastres: 10000,
    method: 'WALLET',
    description: 'Padel court booking',
    customer: { fullName: 'Haya', email: 'haya@example.com' },
    expiresInSeconds: 600,
    webhookUrl: 'https://api.test/webhook',
    returnUrl: 'https://api.test/return',
  });
  expect(opened).toEqual({
    checkoutUrl: 'https://accept.paymob.com/unifiedcheckout/?publicKey=pk&clientSecret=cs',
    order: '217503754',
  });
  const sent = JSON.parse(send.mock.calls[0]?.[1]?.body as string);
  expect(sent).toMatchObject({
    amount: 10000,
    payment_methods: [22],
    special_reference: 'payment-1',
  });
  expect(await provider.refund('192036465', 10000)).toBe('5');
});
