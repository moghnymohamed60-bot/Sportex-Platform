import { z } from 'zod';
import { paymentQuerySchema } from '@/shared';
import { AppError } from '../errors';
import { forEveryone, forRoles } from '../http/route';
import { createLogger } from '../logger';
import { MockPaymentProvider } from './mock.provider';
import { WebhookRefused } from './payment-provider';

const member = forRoles('MEMBER');
const logger = createLogger('Payments');

const demoForm = z.object({
  action: z.enum(['pay', 'cancel']),
  number: z.string().max(30).default(''),
  expiry: z.string().max(10).default(''),
  cvc: z.string().max(5).default(''),
  phone: z.string().max(20).default(''),
});

const returnPages = {
  renewal: '/membership/checkout',
  trip: '/trips/checkout',
  booking: '/book/checkout',
} as const;

export const paymentRoutes = [
  member.get('/payments', { query: paymentQuerySchema }, ({ s, actor, query }) =>
    s.payments.list(actor, query),
  ),
  member.get('/payments/summary', {}, ({ s, actor }) => s.payments.summary(actor)),

  // Called by the provider. The signature is what proves who is calling.
  forEveryone.post(
    '/payments/webhook/:provider',
    { body: z.unknown(), query: z.record(z.string(), z.string()), crossSite: true, status: 200 },
    async ({ s, params, body, query }) => {
      if (params.provider !== s.payments.provider.name) {
        throw new AppError('NOT_FOUND', 'This provider is not in use.');
      }
      try {
        const result = s.payments.provider.readWebhook(body, query);
        if (result) await s.payments.settle(result);
      } catch (error) {
        if (!(error instanceof WebhookRefused)) throw error;
        logger.warn(`Payment message refused: ${error.message}`);
        throw new AppError('FORBIDDEN', 'The signature is not right.');
      }
      return { received: true };
    },
  ),

  // The provider sends the person here. It proves nothing; the webhook decides.
  forEveryone.get(
    '/payments/return',
    { query: z.record(z.string(), z.string()) },
    ({ s, query }) => {
      const name = query.renewal ? 'renewal' : query.trip ? 'trip' : 'booking';
      const search = new URLSearchParams({ [name]: query[name] ?? '' });
      const Location = `${s.config.APP_URL}${returnPages[name]}?${search}`;
      return new Response(null, { status: 303, headers: { Location } });
    },
  ),

  // The form of the demo payment page. It exists only while the demo provider is in use.
  forEveryone.post(
    '/payments/demo/:id',
    { body: demoForm, query: z.object({ key: z.string() }), status: 200 },
    async ({ s, params, query, body }) => {
      const { provider } = s.payments;
      const payment = await s.payments.demo(params.id, query.key);
      if (!payment || !(provider instanceof MockPaymentProvider)) {
        throw new AppError('NOT_FOUND', 'This payment does not exist.');
      }
      if (body.action === 'pay') {
        const failure =
          payment.method === 'WALLET'
            ? /^01[0125]\d{8}$/.test(body.phone) && body.phone !== '01000000000'
              ? undefined
              : ('PAYMENT_FAILED' as const)
            : provider.checkCard(body, new Date());
        const signed = provider.result(payment, failure);
        await s.payments.settle(provider.readWebhook(signed.body, signed.query));
      }
      return { next: s.payments.returnPath(payment) };
    },
  ),
];
