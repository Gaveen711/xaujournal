import { kv } from '@vercel/kv'
// @ts-ignore
import { admin, db, now } from './_firebase.js'
import { isSyncAllowed, isEmailVerificationEnforced } from './_auth.js'
import { hashToken } from './_security.js'
import { analyticsUpdate, subtractTradeAnalytics, subtractSessionAnalytics, sessionAnalyticsUpdate } from '../src/lib/tradeAnalytics.js'
import { computePips, outcomeForPnl } from '../src/lib/goldContract.js'
// sessionEngine.js, not goldSessions.js — goldSessions.js imports React.
import { SESSION_ENGINE_VERSION, resolveSessionAt } from '../src/lib/sessionEngine.js'

/**
 * Resolves an API key to a user UID.
 * Reads authoritative state on every request. Cached positive decisions must
 * not survive key revocation, account suspension/deletion, or plan expiry.
 */
export async function resolveKey(apiKey: string): Promise<string | null> {
  if (!apiKey || typeof apiKey !== 'string' || !apiKey.startsWith('xau_')) return null

  // Look up and cache by hash, so the plaintext secret is never written to
  // Firestore document ids or to the KV cache.
  const keyId = hashToken(apiKey)
  try {
    const doc = await db.collection('apiKeys').doc(keyId).get()
    if (!doc.exists) return null
    const uid = doc.data()?.uid
    if (typeof uid !== 'string' || !uid) return null
    const [account, userDoc] = await Promise.all([
      admin.auth().getUser(uid),
      db.collection('users').doc(uid).get(),
    ])
    const userData = userDoc.data()
    if (account.disabled || !userDoc.exists || !isSyncAllowed(userData)) return null
    if (isEmailVerificationEnforced() && userData?.requiresEmailVerification === true && !account.emailVerified) return null
    return uid
  } catch {
    // Missing accounts and unavailable authorization dependencies fail closed.
    return null
  }
}

/**
 * Invalidates the subscription sync allowed cache for a user.
 */
export async function invalidateUserCache(uid: string): Promise<void> {
  await kv.del(`auth:sync-allowed:${uid}`)
}

/**
 * Invalidates the API key cache and subscription cache for a user.
 */
export async function invalidateApiKeyCache(apiKey: string, uid: string): Promise<void> {
  await Promise.all([
    kv.del(`auth:apikey:${apiKey}`),
    kv.del(`auth:sync-allowed:${uid}`)
  ])
}

/**
 * Canonical ISO form of an EA/TV payload time. openTime/closeTime keep the
 * payload value verbatim (old clients read them); entryTimestampUtc is the
 * normalized instant, null rather than a fabricated time when unparseable.
 */
function isoOrNull(value: any): string | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

/**
 * Unified trade open sync helper. Works for MT5 and TradingView.
 */
export async function handleOpenTradeSync(tradeRef: any, payload: any, defaultSource: 'mt5' | 'tradingview') {
  const snap = await tradeRef.get()
  if (snap.exists) return { status: 'duplicate' }

  const source = payload.source || defaultSource
  const isTv = source === 'tradingview'

  await tradeRef.set({
    positionId: payload.positionId,
    openDealTicket: isTv ? null : (payload.ticket || null),
    symbol: payload.symbol,
    direction: String(payload.direction || '').toUpperCase(),
    lots: Number(payload.lots) || 0,
    openPrice: Number(payload.price) || 0,
    openTime: payload.time,
    status: 'open',
    commission: isTv ? 0 : (Number(payload.commission) || 0),
    swap: isTv ? 0 : (Number(payload.swap) || 0),
    comment: payload.comment || '',
    source,
    // Session tag (§2.2): resolved from the open event's time. 'Unknown' is an
    // analytics bucket, never a stored sessionCode — hence resolve ?? null.
    // No aggregate write here: open trades are analytics-ineligible.
    entryTimestampUtc: isoOrNull(payload.time),
    sessionCode: resolveSessionAt(payload.time)?.code ?? null,
    sessionSource: 'webhook',
    sessionEngineVersion: SESSION_ENGINE_VERSION,
    sessionResolvedAt: now(),
    createdAt: now(),
    updatedAt: now(),
  })

  return { status: 'created', positionId: payload.positionId }
}

/**
 * Unified trade close sync helper. Works for MT5 and TradingView.
 */
export async function handleCloseTradeSync(tradeRef: any, payload: any, defaultSource: 'mt5' | 'tradingview') {
  const brokerPnl = Number(payload.profit) || 0
  const commission = Number(payload.commission) || 0
  const swap = Number(payload.swap) || 0
  const netPnl = brokerPnl + commission + swap
  const closePrice = Number(payload.price) || 0
  const source = payload.source || defaultSource
  const isTv = source === 'tradingview'
  const closeDate = new Date(payload.time || Date.now())
  const date = Number.isNaN(closeDate.getTime())
    ? new Date().toISOString().split('T')[0]
    : closeDate.toISOString().split('T')[0]
  let pips: number | null = null

  await db.runTransaction(async (transaction: any) => {
    const snap = await transaction.get(tradeRef)
    const previous = snap.exists ? snap.data() : null
    const direction = String(previous?.direction || payload.direction || '').toUpperCase()
    const openPrice = Number(previous?.openPrice ?? payload.openPrice)
    if (Number.isFinite(openPrice)) {
      const diff = direction === 'BUY' ? closePrice - openPrice : openPrice - closePrice
      // Shared pip rule (one decimal). This path used to round to integers
      // while manual logging kept a decimal — same move, two stored values.
      pips = computePips(diff)
    }

    const tradeData: any = {
      positionId: payload.positionId,
      symbol: payload.symbol,
      direction,
      lots: Number(payload.lots ?? previous?.lots) || 0,
      closePrice,
      closeTime: payload.time,
      date,
      pnl: brokerPnl,
      commission,
      swap,
      netPnl,
      pips,
      outcome: outcomeForPnl(netPnl),
      status: 'closed',
      source,
      updatedAt: now(),
    }
    if (!previous) {
      tradeData.partial = true
      tradeData.createdAt = now()
      // A close that creates the doc is its only timing record: resolve the
      // session from closeTime exactly like normalizeDeal (§2.2). When a
      // previous doc exists, tradeData carries NO session field — close events
      // never overwrite the open event's tag.
      tradeData.entryTimestampUtc = isoOrNull(payload.time)
      tradeData.sessionCode = resolveSessionAt(payload.time)?.code ?? null
      tradeData.sessionSource = 'webhook'
      tradeData.sessionEngineVersion = SESSION_ENGINE_VERSION
      tradeData.sessionResolvedAt = now()
    }
    if (!isTv && payload.ticket) tradeData.closeDealTicket = payload.ticket

    const nextTrade = { ...(previous || {}), ...tradeData }
    const delta = subtractTradeAnalytics(previous, nextTrade)
    // Open trades are analytics-ineligible, so this subtract is what moves an
    // open→closed trade into its session bucket (previous side is all zeros).
    const sessionDelta = subtractSessionAnalytics(previous, nextTrade)
    transaction.set(tradeRef, tradeData, { merge: true })
    const increment = (value: number) => admin.firestore.FieldValue.increment(value)
    // One update call: 'analytics.*' and 'sessionAnalytics.buckets.*' dot
    // paths (plus 'totalTradesLogged') cannot collide. sessionAnalyticsUpdate
    // drops zero counters, so an all-zero session delta contributes nothing.
    const userUpdate: any = Object.values(delta).some((value) => value !== 0)
      ? analyticsUpdate(delta, increment)
      : {}
    Object.assign(userUpdate, sessionAnalyticsUpdate(sessionDelta, increment))
    if (Object.keys(userUpdate).length) {
      transaction.update(tradeRef.parent.parent, userUpdate)
    }
  })

  return { status: 'updated', positionId: payload.positionId, pnl: brokerPnl, pips }
}
