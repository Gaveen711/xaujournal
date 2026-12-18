// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { boundedBody, MAX_API_BODY_BYTES } from './_bodyLimit.ts'

const app = new Hono().use('*', boundedBody).post('/', async c => c.text(await c.req.text()))
describe('API request byte limit', () => {
  it('preserves legitimate request bytes, including multibyte text', async () => {
    const response = await app.request('/', { method: 'POST', body: 'hello λ' })
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('hello λ')
  })
  it.each([{}, { 'content-length': '1' }, { 'transfer-encoding': 'chunked' }])('rejects excessive actual bytes with headers %j', async headers => {
    const response = await app.request('/', { method: 'POST', headers, body: 'x'.repeat(MAX_API_BODY_BYTES + 1) })
    expect(response.status).toBe(413)
  })
  it('rejects an oversized declaration without consuming its stream', async () => {
    const response = await app.request('/', { method: 'POST', headers: { 'content-length': String(MAX_API_BODY_BYTES + 1) }, body: 'x' })
    expect(response.status).toBe(413)
  })
  it('cancels a chunked stream at the limit instead of reading the full body', async () => {
    let reads = 0
    let cancelled = false
    const body = new ReadableStream({
      pull(controller) { reads++; controller.enqueue(new Uint8Array(MAX_API_BODY_BYTES)); },
      cancel() { cancelled = true },
    })
    const response = await app.fetch(new Request('http://localhost/', { method: 'POST', body, duplex: 'half' }))
    expect(response.status).toBe(413)
    expect(cancelled).toBe(true)
    expect(reads).toBeLessThanOrEqual(3)
  })
})
