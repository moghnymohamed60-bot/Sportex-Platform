import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import {
  PaymentProvider,
  WebhookRefused,
  type OpenedPayment,
  type PaymentRequest,
  type PaymentResult,
} from './payment-provider';

export interface PaymobConfig {
  secretKey: string;
  publicKey: string;
  hmacSecret: string;
  cardIntegrationId: number;
  walletIntegrationId: number;
}

const BASE = 'https://accept.paymob.com';

const flag = z.boolean();
const transactionSchema = z.object({
  type: z.literal('TRANSACTION'),
  obj: z.object({
    amount_cents: z.number(),
    created_at: z.string(),
    currency: z.string(),
    error_occured: flag,
    has_parent_transaction: flag,
    id: z.number(),
    integration_id: z.number(),
    is_3d_secure: flag,
    is_auth: flag,
    is_capture: flag,
    is_refunded: flag,
    is_standalone_payment: flag,
    is_voided: flag,
    order: z.object({ id: z.number(), merchant_order_id: z.string().nullish() }),
    owner: z.number(),
    pending: flag,
    source_data: z.object({
      pan: z.string().nullish(),
      sub_type: z.string().nullish(),
      type: z.string().nullish(),
    }),
    success: flag,
    data: z.object({ message: z.string().nullish() }).nullish(),
  }),
});
type Transaction = z.infer<typeof transactionSchema>['obj'];

/** The fields and their order are fixed by Paymob's "HMAC Transaction Callback" page. */
export function paymobSignature(t: Transaction, secret: string): string {
  const signed = [
    t.amount_cents,
    t.created_at,
    t.currency,
    t.error_occured,
    t.has_parent_transaction,
    t.id,
    t.integration_id,
    t.is_3d_secure,
    t.is_auth,
    t.is_capture,
    t.is_refunded,
    t.is_standalone_payment,
    t.is_voided,
    t.order.id,
    t.owner,
    t.pending,
    t.source_data.pan ?? '',
    t.source_data.sub_type ?? '',
    t.source_data.type ?? '',
    t.success,
  ].join('');
  return createHmac('sha512', secret).update(signed).digest('hex');
}

/** Cards and mobile wallets through Paymob's Intention API and its hosted checkout. */
export class PaymobProvider extends PaymentProvider {
  readonly name = 'paymob';

  constructor(
    private readonly config: PaymobConfig,
    private readonly send: typeof fetch = fetch,
  ) {
    super();
  }

  async start(request: PaymentRequest): Promise<OpenedPayment> {
    const [first = 'NA', ...rest] = request.customer.fullName.split(/\s+/);
    const answer = await this.post('/v1/intention/', {
      amount: request.amountPiastres,
      currency: 'EGP',
      payment_methods: [
        request.method === 'CARD' ? this.config.cardIntegrationId : this.config.walletIntegrationId,
      ],
      items: [{ name: request.description, amount: request.amountPiastres, quantity: 1 }],
      // Paymob requires a phone number. The club's record stays with the club.
      billing_data: {
        first_name: first,
        last_name: rest.join(' ') || 'NA',
        email: request.customer.email,
        phone_number: 'NA',
      },
      special_reference: request.reference,
      expiration: request.expiresInSeconds,
      notification_url: request.webhookUrl,
      redirection_url: request.returnUrl,
    });
    const { client_secret, intention_order_id } = z
      .object({ client_secret: z.string(), intention_order_id: z.number() })
      .parse(answer);
    const query = new URLSearchParams({
      publicKey: this.config.publicKey,
      clientSecret: client_secret,
    });
    return {
      checkoutUrl: `${BASE}/unifiedcheckout/?${query}`,
      order: String(intention_order_id),
    };
  }

  readWebhook(body: unknown, query: Record<string, unknown>): PaymentResult | null {
    // Saved-card messages share the address and are not used.
    if ((body as { type?: unknown } | null)?.type !== 'TRANSACTION') return null;
    const parsed = transactionSchema.safeParse(body);
    if (!parsed.success) throw new WebhookRefused('Unexpected shape');
    const { obj } = parsed.data;
    const expected = Buffer.from(paymobSignature(obj, this.config.hmacSecret));
    const given = Buffer.from(typeof query.hmac === 'string' ? query.hmac : '');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      throw new WebhookRefused('Wrong signature');
    }
    // Refunds and voids report back too. Those are recorded when they are asked for.
    const isPayment = !obj.has_parent_transaction && !obj.is_refunded && !obj.is_voided;
    const reference = obj.order.merchant_order_id;
    if (!isPayment || obj.pending || !reference) return null;
    return {
      reference,
      order: String(obj.order.id),
      providerRef: String(obj.id),
      amountPiastres: obj.amount_cents,
      currency: obj.currency,
      success: obj.success,
      ...(!obj.success && {
        failure: /invalid|expired card|incorrect/i.test(obj.data?.message ?? '')
          ? ('CARD_INVALID' as const)
          : ('PAYMENT_FAILED' as const),
      }),
    };
  }

  /** Paymob refuses to give back more than was paid, so a repeated full refund is refused. */
  async refund(providerRef: string, amountPiastres: number): Promise<string> {
    const answer = await this.post('/api/acceptance/void_refund/refund', {
      transaction_id: providerRef,
      amount_cents: String(amountPiastres),
    });
    const { id, success } = z.object({ id: z.number(), success: z.boolean() }).parse(answer);
    if (!success) throw new Error('Paymob did not accept the refund');
    return String(id);
  }

  private async post(path: string, body: object): Promise<unknown> {
    const response = await this.send(`${BASE}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Token ${this.config.secretKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`Paymob answered ${response.status} for ${path}`);
    return response.json();
  }
}
