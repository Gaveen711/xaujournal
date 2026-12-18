import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
const state = vi.hoisted(() => ({ docs: new Map(), provider: vi.fn() }))
vi.mock('./_paypal.js', () => ({ getPayPalSubscription: state.provider, cancelPayPalSubscription: vi.fn(), createPayPalSubscription: vi.fn() }))
vi.mock('./_firebase.js', () => {
  function ref(path) {
    return { path, get: async () => snapshot(path), collection: name => collection(`${path}/${name}`) }
  }
  function snapshot(path) {
    const value = structuredClone(state.docs.get(path))
    return { exists: value !== undefined, data: () => value, get: key => value?.[key] }
  }
  function collection(path) {
    return { doc: id => ref(`${path}/${id}`), where: () => ({ get: async () => ({ empty: true }) }) }
  }
  return { now: () => new Date().toISOString(), db: {
    collection,
    runTransaction: async fn => {
      const writes = []
      const result = await fn({
        get: async target => snapshot(target.path),
        create: (target, data) => writes.push(() => {
          if (state.docs.has(target.path)) throw new Error('duplicate create')
          state.docs.set(target.path, data)
        }),
        set: (target, data) => writes.push(() => state.docs.set(target.path, { ...state.docs.get(target.path), ...data })),
      })
      writes.forEach(write => write())
      return result
    },
  } }
})
import { hashToken } from './_security.ts'
import { processPayPalWebhook } from './_paypalSubscriptions.ts'
const planId = `P-${'A'.repeat(24)}`
const mappingPath = id => `paypalSubscriptions/${hashToken(id)}`
const paidAt = '2026-09-28T10:00:00.000Z'
function canonical(id = 'I-TEST') {
  return { id, plan_id: planId, status: 'ACTIVE',
    plan: { billing_cycles: [{ tenure_type: 'REGULAR', frequency: { interval_unit: 'MONTH', interval_count: 1 }, pricing_scheme: { fixed_price: { currency_code: 'USD', value: '22.99' } } }] },
    billing_info: { next_billing_time: '2026-10-28T10:00:00.000Z', last_payment: { time: paidAt, amount: { currency_code: 'USD', value: '22.99' } } },
  }
}
function sale(id = 'E-SALE', saleId = 'SALE1') {
  return { id, event_type: 'PAYMENT.SALE.COMPLETED', resource: { id: saleId, billing_agreement_id: 'I-TEST', create_time: paidAt, amount: { currency: 'USD', total: '22.99' } } }
}
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-09-29T00:00:00Z'))
  vi.stubEnv('PAYPAL_MONTHLY_PLAN_ID', planId)
  state.docs.clear()
  state.docs.set(mappingPath('I-TEST'), { userId: 'user1', planId: 'pro_monthly', providerPlanId: planId })
  state.docs.set('users/user1', { plan: 'free' })
  state.provider.mockReset().mockResolvedValue(canonical())
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })
describe('PayPal event ordering', () => {
  it('grants once for a legitimate sale, even with multiple event IDs', async () => {
    expect((await processPayPalWebhook(sale())).activated).toBe(true)
    const user = structuredClone(state.docs.get('users/user1'))
    expect((await processPayPalWebhook(sale())).deduped).toBe(true)
    expect((await processPayPalWebhook(sale('E-REPLAY'))).activated).toBe(false)
    expect(state.docs.get('users/user1')).toEqual(user)
    expect(user.plan).toBe('pro')
  })
  it.each(['REFUNDED', 'REVERSED'])('never grants a sale already %s before completion', async type => {
    await processPayPalWebhook({ id: `E-${type}`, event_type: `PAYMENT.SALE.${type}`, resource: { sale_id: 'SALE1', billing_agreement_id: 'I-TEST', create_time: paidAt } })
    expect((await processPayPalWebhook(sale())).activated).toBe(false)
    expect(state.docs.get('users/user1').plan).toBe('free')
  })
  it('revokes the current paid sale on refund and rejects a later completion replay', async () => {
    await processPayPalWebhook(sale())
    await processPayPalWebhook({ id: 'E-REFUND', event_type: 'PAYMENT.SALE.REFUNDED', resource: { sale_id: 'SALE1', billing_agreement_id: 'I-TEST', create_time: paidAt } })
    expect(state.docs.get('users/user1').plan).toBe('free')
    await processPayPalWebhook(sale('E-LATE'))
    expect(state.docs.get('users/user1').plan).toBe('free')
  })
  it('does not roll back current entitlement for an older sale', async () => {
    await processPayPalWebhook(sale())
    const current = structuredClone(state.docs.get('users/user1'))
    const old = sale('E-OLD', 'OLD-SALE')
    old.resource.create_time = '2026-08-28T10:00:00.000Z'
    expect((await processPayPalWebhook(old)).activated).toBe(false)
    expect(state.docs.get('users/user1')).toEqual(current)
  })
  it('does not cancel a replacement subscription through an old subscription event', async () => {
    const user = { plan: 'pro', paypalSubscriptionId: 'I-NEW', planExpiry: '2026-11-28T10:00:00.000Z' }
    state.docs.set('users/user1', user)
    state.provider.mockResolvedValue({ ...canonical(), status: 'CANCELLED' })
    await processPayPalWebhook({ id: 'E-CANCEL', event_type: 'BILLING.SUBSCRIPTION.CANCELLED', resource: { id: 'I-TEST' } })
    expect(state.docs.get('users/user1')).toEqual(user)
  })
  it('rejects a stale in-flight provider response without consuming its event', async () => {
    state.provider.mockImplementation(async () => {
      state.docs.set(mappingPath('I-TEST'), { ...state.docs.get(mappingPath('I-TEST')), reconciliationVersion: 1 })
      return canonical()
    })
    await expect(processPayPalWebhook(sale())).rejects.toThrow('retry with fresh provider state')
    expect(state.docs.has(`webhookEvents/${hashToken('paypal:E-SALE')}`)).toBe(false)
    expect(state.docs.get('users/user1').plan).toBe('free')
  })
  it('retains retries when canonical payment data has not caught up', async () => {
    const provider = canonical()
    provider.billing_info.last_payment.time = '2026-08-28T10:00:00.000Z'
    state.provider.mockResolvedValue(provider)
    await expect(processPayPalWebhook(sale())).rejects.toThrow('not yet canonical')
  })
})
