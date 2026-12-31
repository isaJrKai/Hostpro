/**
 * HostPro payment-provider boundary.
 *
 * Provider requests and webhook verification must be implemented from Criteria
 * Pay's merchant API specification. Do not infer endpoints, payloads, or
 * signature rules from marketing copy.
 */
export type CollectionChannel = 'MTN_MOMO' | 'AIRTEL_MONEY'

export interface CreateCollectionInput {
  businessId: string
  billId: string
  amount: string
  currency: string
  channel: CollectionChannel
  customerPhone: string
  idempotencyKey: string
}

export interface CreateCollectionResult {
  providerReference: string
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED'
  checkoutUrl?: string
}

export interface PaymentProvider {
  readonly id: string
  createCollection(input: CreateCollectionInput): Promise<CreateCollectionResult>
  verifyWebhook(request: Request): Promise<{
    eventId: string
    providerReference: string
    status: 'SUCCEEDED' | 'FAILED' | 'CANCELLED'
    amount: string
    currency: string
  }>
}

export class PaymentProviderNotConfiguredError extends Error {
  constructor(provider: string) {
    super(`${provider} payment integration is not configured with an approved API contract and credentials.`)
    this.name = 'PaymentProviderNotConfiguredError'
  }
}
