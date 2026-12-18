import type { MiddlewareHandler } from 'hono'

export const MAX_API_BODY_BYTES = 1024 * 1024

/** Bound actual bytes, including chunked or misleading Content-Length bodies. */
export const boundedBody: MiddlewareHandler = async (c, next) => {
  const request = c.req.raw
  if (!request.body) return next()
  const reject = () => c.json({ error: 'Request body too large' }, 413)
  if (Number(request.headers.get('content-length')) > MAX_API_BODY_BYTES) {
    void request.body.cancel().catch(() => undefined)
    return reject()
  }
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_API_BODY_BYTES) {
        void reader.cancel().catch(() => undefined)
        return reject()
      }
      chunks.push(value)
    }
  } catch {
    return c.json({ error: 'Invalid request body' }, 400)
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  c.req.raw = new Request(request, { body: bytes })
  return next()
}
