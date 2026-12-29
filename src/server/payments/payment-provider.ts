import type { PaymentMethod } from '../../generated/mysql/client';

export type PaymentFailure = 'CARD_INVALID' | 'PAYMENT_FAILED';

/** The provider's page to pay on, and the provider's own id for this order. */
export interface OpenedPayment {
  checkoutUrl: string;
  order: string;
}

export interface PaymentRequest {
  /** Our payment id. The provider repeats it in every answer. */
  reference: string;
  amountPiastres: number;
  method: Exclude<PaymentMethod, 'AT_CLUB'>;
  description: string;
  customer: { fullName: string; email: string };
  expiresInSeconds: number;
  /** The provider calls this address with the result. */
  webhookUrl: string;
  /** The person's browser goes here afterwards. It proves nothing about the payment. */
  returnUrl: string;
}

/** A result that the provider has signed. */
export interface PaymentResult {
  reference: string;
  /** Part of what is signed, unlike the reference in some providers. */
  order: string;
  providerRef: string;
  amountPiastres: number;
  currency: string;
  success: boolean;
  failure?: PaymentFailure;
}

/** The person pays on the provider's own page, so card numbers never reach Sportex. */
export abstract class PaymentProvider {
  abstract readonly name: string;
  abstract start(request: PaymentRequest): Promise<OpenedPayment>;
  /** `null` is a genuine message that changes nothing. Throws when the signature is wrong. */
  abstract readWebhook(body: unknown, query: Record<string, unknown>): PaymentResult | null;
  /** Gives the whole amount back. Asking twice must not pay twice. */
  abstract refund(providerRef: string, amountPiastres: number): Promise<string>;
}

export class WebhookRefused extends Error {}
