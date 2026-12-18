import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ key: {}, user: {}, account: {}, getUser: vi.fn(), kvGet: vi.fn() }))
vi.mock('@vercel/kv', () => ({ kv: { get: mocks.kvGet, del: vi.fn() } }))
vi.mock('./_firebase.js', () => ({
  admin: { auth: () => ({ getUser: mocks.getUser }) }, now: () => '',
  db: { collection: name => ({ doc: () => ({ get: async () => name === 'apiKeys' ? mocks.key : mocks.user }) }) },
}))
import { resolveKey } from './_tradeService.ts'
describe('live API-key authorization', () => {
  beforeEach(() => {
    mocks.key = { exists: true, data: () => ({ uid: 'u' }) }
    mocks.user = { exists: true, data: () => ({ plan: 'pro' }) }
    mocks.account = { disabled: false, emailVerified: true }
    mocks.getUser.mockReset().mockImplementation(async () => mocks.account)
    mocks.kvGet.mockReset().mockResolvedValue(true)
  })
  it('accepts an active lifetime paid user without trusting warm caches', async () => {
    expect(await resolveKey('xau_test')).toBe('u')
    expect(mocks.kvGet).not.toHaveBeenCalled()
  })
  it('rejects disabled and deleted accounts after prior success', async () => {
    expect(await resolveKey('xau_test')).toBe('u')
    mocks.account.disabled = true
    expect(await resolveKey('xau_test')).toBeNull()
    mocks.getUser.mockRejectedValue(new Error('user-not-found'))
    expect(await resolveKey('xau_test')).toBeNull()
  })
  it('rejects revoked keys despite prior success', async () => {
    expect(await resolveKey('xau_test')).toBe('u')
    mocks.key = { exists: false }
    expect(await resolveKey('xau_test')).toBeNull()
  })
  it.each([
    { plan: 'pro', planExpiry: '2000-01-01T00:00:00.000Z' },
    { plan: 'pro', deletionState: 'pending' },
    { plan: 'pro', disabled: true },
    { plan: 'free' },
  ])('rejects current profile %j', async profile => {
    mocks.user = { exists: true, data: () => profile }
    expect(await resolveKey('xau_test')).toBeNull()
  })
  it('requires verified email for new keyed accounts', async () => {
    mocks.account.emailVerified = false
    mocks.user = { exists: true, data: () => ({ plan: 'pro', requiresEmailVerification: true }) }
    expect(await resolveKey('xau_test')).toBeNull()
  })
})
