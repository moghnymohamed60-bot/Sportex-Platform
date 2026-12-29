import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import {
  PaymentProvider,
  WebhookRefused,
  type OpenedPayment,
  type PaymentFailure,
  type PaymentRequest,
  type PaymentResult,
} from './payment-provider';

const resultSchema = z.object({
  reference: z.string(),
  order: z.string(),
  providerRef: z.string(),
  amountPiastres: z.number(),
  currency: z.string(),
  success: z.boolean(),
  failure: z.enum(['CARD_INVALID', 'PAYMENT_FAILED']).optional(),
});

/** Card numbers for the demo page. They belong to nobody. */
export const demoCards = { approved: '4242424242424242', declined: '4000000000000002' } as const;

const luhn = (digits: string) =>
  [...digits].reverse().reduce((sum, digit, index) => {
    const value = Number(digit) * (index % 2 ? 2 : 1);
    return sum + (value > 9 ? value - 9 : value);
  }, 0) %
    10 ===
  0;

/** Moves no money. It works like the real one: its own page, then a signed webhook. */
export class MockPaymentProvider extends PaymentProvider {
  readonly name = 'mock';

  constructor(
    private readonly secret: string,
    private readonly apiUrl: string,
  ) {
    super();
  }

  async start({ reference, returnUrl }: PaymentRequest): Promise<OpenedPayment> {
    const to = new URL(returnUrl).searchParams.get('to') ?? 'app';
    const query = new URLSearchParams({ to, key: this.sign(reference) });
    return {
      checkoutUrl: `${this.apiUrl}/api/v1/payments/demo/${reference}?${query}`,
      order: `demo-${reference}`,
    };
  }

  readWebhook(body: unknown, query: Record<string, unknown>): PaymentResult {
    const result = resultSchema.safeParse(body);
    if (!result.success) throw new WebhookRefused('Unexpected shape');
    if (!this.matches(JSON.stringify(result.data), query.hmac)) {
      throw new WebhookRefused('Wrong signature');
    }
    return result.data;
  }

  async refund(providerRef: string): Promise<string> {
    return `refund-${providerRef}`;
  }

  /** What the demo page sends once the form is filled in. */
  result(payment: { id: string; amountPiastres: number }, failure?: PaymentFailure) {
    const body = resultSchema.parse({
      reference: payment.id,
      order: `demo-${payment.id}`,
      providerRef: `demo-${payment.id}-${Date.now()}`,
      amountPiastres: payment.amountPiastres,
      currency: 'EGP',
      success: !failure,
      ...(failure && { failure }),
    });
    return { body, query: { hmac: this.sign(JSON.stringify(body)) } };
  }

  checkCard(card: { number: string; expiry: string; cvc: string }, now: Date) {
    const digits = card.number.replace(/\s/g, '');
    const [, month = '', year = ''] = /^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/.exec(card.expiry) ?? [];
    const current = now.toISOString().slice(2, 7);
    const valid =
      /^\d{13,19}$/.test(digits) &&
      luhn(digits) &&
      month !== '' &&
      `${year}-${month}` >= current &&
      /^\d{3,4}$/.test(card.cvc);
    if (!valid) return 'CARD_INVALID' as const;
    return digits === demoCards.declined ? ('PAYMENT_FAILED' as const) : undefined;
  }

  matches(value: string, signature: unknown): boolean {
    const expected = Buffer.from(this.sign(value));
    const given = Buffer.from(typeof signature === 'string' ? signature : '');
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  private sign(value: string) {
    return createHmac('sha256', this.secret).update(`demo-payment:${value}`).digest('hex');
  }
}
