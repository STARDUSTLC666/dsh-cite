/**
 * Crossref REST API 适配：按 DOI 查询 / 题录检索，统一归一化为 Work。
 *
 * @module dsh-cite/crossref
 */

import { type ResolvedCiteConfig } from './config.js'
import { providerText } from './citation-text.js'

export interface CiteAuthor {
  given: string
  family: string
  name: string
}

export interface Work {
  doi: string
  type: string
  title: string
  authors: CiteAuthor[]
  containerTitle: string
  publisher: string
  year: number
  language: string
  volume: string
  issue: string
  page: string
  url: string
  isbn: string
}

export type FetchLike = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<Response>

const CROSSREF_API = 'https://api.crossref.org/works/'
const DOI_PATTERN = /^10\.\d{4,9}\/[^\s{}\\\u0000-\u001f\u007f]+$/i
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024
class CrossrefResponseLimit extends Error {
  constructor() { super('Crossref 响应超过 2 MiB 大小上限，请缩小查询范围。') }
}

const DOI_RESOLVER = /^https?:\/\/(?:(?:www|dx)\.)?doi\.org\//i

// Escape URL delimiters only when building a resolver link. Raw DOIs are literal.
export function doiUrl(doi: string): string {
  return 'https://doi.org/' + doi.replace(/[%?#<>]/g, encodeURIComponent)
}

export function assertDoi(value: string): string {
  let doi = value.trim().replace(/^doi:\s*/i, '')
  if (DOI_RESOLVER.test(doi)) {
    const path = doi.replace(DOI_RESOLVER, '').split(/[?#]/, 1)[0]
    try { doi = decodeURIComponent(path).replace(/^doi:\s*/i, '') } catch { doi = '' }
  }
  if (!DOI_PATTERN.test(doi)) throw new Error('DOI 格式不正确：' + value + '（示例：10.1038/nature12345）。')
  return doi
}

function firstText(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) return firstText(value[0])
  return ''
}

function firstNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (Array.isArray(value)) return firstNumber(value[0])
  return 0
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
}

function normalizeAuthor(raw: unknown): CiteAuthor | null {
  const rec = record(raw)
  const family = typeof rec.family === 'string' ? rec.family.trim() : ''
  const given = typeof rec.given === 'string' ? rec.given.trim() : ''
  const name = typeof rec.name === 'string' ? rec.name.trim() : ''
  if (family === '' && given === '' && name === '') return null
  return { given, family, name }
}

function normalizeWork(raw: Record<string, unknown>): Work {
  const authorsRaw = Array.isArray(raw.author) ? raw.author : []
  const authors = authorsRaw.map(normalizeAuthor).filter((item): item is CiteAuthor => item !== null)
  const issued = record(raw.issued)
  const dateParts = Array.isArray(issued['date-parts']) ? issued['date-parts'] : []
  const year = firstNumber(Array.isArray(dateParts[0]) ? (dateParts[0] as unknown[])[0] : raw.year)
  const doi = typeof raw.DOI === 'string' ? raw.DOI.trim() : ''
  return {
    doi,
    type: typeof raw.type === 'string' ? raw.type : 'other',
    title: providerText(firstText(raw.title)),
    authors,
    containerTitle: providerText(firstText(raw['container-title'])),
    publisher: typeof raw.publisher === 'string' ? providerText(raw.publisher) : '',
    year: year || 0,
    language: typeof raw.language === 'string' ? raw.language.trim().toLowerCase() : '',
    volume: typeof raw.volume === 'string' ? raw.volume.trim() : '',
    issue: typeof raw.issue === 'string' ? raw.issue.trim() : '',
    page: typeof raw.page === 'string' ? raw.page.trim() : '',
    url: typeof raw.URL === 'string' ? raw.URL.trim() : (doi !== '' ? doiUrl(doi) : ''),
    isbn: firstText(raw.ISBN),
  }
}

function makeHeaders(cfg: ResolvedCiteConfig): Record<string, string> {
  return { 'user-agent': cfg.userAgent, accept: 'application/json' }
}

function requestSignal(timeoutMs: number, signal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  return signal === undefined ? timeoutSignal : AbortSignal.any([signal, timeoutSignal])
}

function withAbort<T>(value: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    value.then(result => { signal.removeEventListener('abort', abort); resolve(result) }, error => { signal.removeEventListener('abort', abort); reject(error) })
    if (signal.aborted) abort()
  })
}

function fetchResponse(fetcher: FetchLike, url: string, headers: Record<string, string>, signal: AbortSignal): Promise<Response> {
  const pending = fetcher(url, { headers, signal }).then(response => {
    // An injected transport may resolve after the caller has already left.
    if (signal.aborted) void response.body?.cancel().catch(() => {})
    return response
  })
  return withAbort(pending, signal)
}

/** Rate limits and transient gateway failures; 501/505 and 4xx are permanent. */
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504])
export const CROSSREF_MAX_RETRIES = 2
const RETRY_BASE_MS = 300
const MAX_RETRY_DELAY_MS = 10000

/** Retry-After 支持秒数与 HTTP 日期；缺省时指数退避（300 ms、600 ms）。 */
export function retryDelayMs(retryAfter: string | null | undefined, attempt: number, now = Date.now()): number {
  const value = retryAfter?.trim()
  if (value) {
    if (/^\d+$/.test(value)) return Number(value) * 1000
    const at = Date.parse(value)
    if (Number.isFinite(at)) return Math.max(0, at - now)
  }
  return RETRY_BASE_MS * 2 ** attempt
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return }
    const done = () => { signal.removeEventListener('abort', abort); resolve() }
    const timer = setTimeout(done, ms)
    const abort = () => { clearTimeout(timer); reject(signal.reason) }
    signal.addEventListener('abort', abort, { once: true })
  })
}

/**
 * One Crossref request with bounded retries. All attempts share the caller's
 * deadline, so a long Retry-After surfaces the HTTP status instead of stalling the tool.
 */
async function requestWithRetry(fetcher: FetchLike, url: string, headers: Record<string, string>, deadline: AbortSignal, budgetEndsAt: number): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetchResponse(fetcher, url, headers, deadline)
    if (response.ok || !RETRY_STATUSES.has(response.status) || attempt >= CROSSREF_MAX_RETRIES) return response
    const delay = retryDelayMs(response.headers?.get('retry-after'), attempt)
    if (delay > MAX_RETRY_DELAY_MS || Date.now() + delay >= budgetEndsAt - 50) return response
    // Release the unread error body before waiting so the connection can be reused.
    void response.body?.cancel().catch(() => {})
    await sleep(delay, deadline)
  }
}

/** Bound both declared and chunked responses before allocating a JSON document. */
async function responseJson(response: Response, signal: AbortSignal): Promise<unknown> {
  if (signal.aborted) void response.body?.cancel().catch(() => {})
  signal.throwIfAborted()
  if (Number(response.headers?.get('content-length')) > MAX_RESPONSE_BYTES) {
    void response.body?.cancel().catch(() => {})
    throw new CrossrefResponseLimit()
  }
  // Keep the existing lightweight injected fetch response seam working.
  if (!response.body) return withAbort(response.json(), signal)
  const reader = response.body.getReader(), chunks: Uint8Array[] = []
  let total = 0
  const abort = () => { void reader.cancel(signal.reason).catch(() => {}) }
  signal.addEventListener('abort', abort, { once: true })
  try {
    for (;;) {
      signal.throwIfAborted()
      const chunk = await withAbort(reader.read(), signal)
      signal.throwIfAborted()
      if (chunk.done) break
      total += chunk.value.byteLength
      if (total > MAX_RESPONSE_BYTES) throw new CrossrefResponseLimit()
      chunks.push(chunk.value)
    }
    return JSON.parse(Buffer.concat(chunks, total).toString('utf8'))
  } finally {
    signal.removeEventListener('abort', abort)
    void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

/** 按 DOI 查询 Crossref 并归一化。 */
export async function lookupDoi(doi: string, cfg: ResolvedCiteConfig, fetchImpl?: FetchLike, signal?: AbortSignal): Promise<Work> {
  const clean = assertDoi(doi)
  signal?.throwIfAborted()
  const budgetEndsAt = Date.now() + cfg.timeoutMs
  const deadline = requestSignal(cfg.timeoutMs, signal)
  const fetcher = fetchImpl ?? (globalThis.fetch as unknown as FetchLike)
  let response: Response
  try {
    response = await requestWithRetry(fetcher, CROSSREF_API + encodeURIComponent(clean), makeHeaders(cfg), deadline, budgetEndsAt)
  } catch (error) {
    signal?.throwIfAborted()
    if (deadline.aborted) throw new Error('Crossref 请求超时，请稍后重试；本地文献已保留。')
    const code = error instanceof Error && typeof (error.cause as any)?.code === 'string' && /^[A-Z0-9_]+$/.test((error.cause as any).code) ? ' (' + (error.cause as any).code + ')' : ''
    throw new Error('Crossref 请求失败：' + (error instanceof Error ? error.message : String(error)) + code)
  }
  if (!response.ok) {
    // Failed lookups/check batches still own a response stream. Release it so
    // repeated 404/rate-limit responses do not retain the HTTP connection.
    void response.body?.cancel().catch(() => {})
    if (response.status === 404) throw new Error('DOI 在 Crossref 中不存在：' + clean)
    throw new Error('Crossref 返回 HTTP ' + response.status + '，无法完成查询。')
  }
  let payload: unknown
  try {
    payload = await responseJson(response, deadline)
  } catch (error) {
    signal?.throwIfAborted()
    if (deadline.aborted) throw new Error('Crossref 响应读取超时，请稍后重试；本地文献已保留。')
    if (error instanceof CrossrefResponseLimit) throw error
    throw new Error('Crossref 响应不是合法 JSON。')
  }
  const message = record(payload).message
  if (typeof message !== 'object' || message === null) throw new Error('Crossref 响应缺少 message 字段。')
  const work = normalizeWork(message as Record<string, unknown>)
  if (work.doi === '') work.doi = clean
  return work
}

/** 按题录文本检索 Crossref，返回归一化结果。 */
export async function searchWorks(query: string, limit: number, cfg: ResolvedCiteConfig, fetchImpl?: FetchLike, signal?: AbortSignal): Promise<Work[]> {
  const q = query.trim()
  signal?.throwIfAborted()
  const budgetEndsAt = Date.now() + cfg.timeoutMs
  const deadline = requestSignal(cfg.timeoutMs, signal)
  if (q === '') throw new Error('检索词不能为空。')
  const url = CROSSREF_API + '?query.bibliographic=' + encodeURIComponent(q) + '&rows=' + String(limit)
  const fetcher = fetchImpl ?? (globalThis.fetch as unknown as FetchLike)
  let response: Response
  try {
    response = await requestWithRetry(fetcher, url, makeHeaders(cfg), deadline, budgetEndsAt)
  } catch (error) {
    signal?.throwIfAborted()
    if (deadline.aborted) throw new Error('Crossref 请求超时，请稍后重试；本地文献已保留。')
    throw new Error('Crossref 检索失败：' + (error instanceof Error ? error.message : String(error)))
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => {})
    throw new Error('Crossref 返回 HTTP ' + response.status + '，无法完成检索。')
  }
  let payload: unknown
  try {
    payload = await responseJson(response, deadline)
  } catch (error) {
    signal?.throwIfAborted()
    if (deadline.aborted) throw new Error('Crossref 响应读取超时，请稍后重试；本地文献已保留。')
    if (error instanceof CrossrefResponseLimit) throw error
    throw new Error('Crossref 响应不是合法 JSON。')
  }
  const items = record(payload).message
  const list = Array.isArray(items) ? items : (typeof items === 'object' && items !== null ? record(items).items : [])
  if (!Array.isArray(list)) return []
  return list.map((item) => normalizeWork(record(item)))
}

export interface CrossrefCacheOptions {
  /** 成功结果的保留时间，默认 10 分钟。 */
  ttlMs?: number
  /** 最多缓存多少个 DOI（LRU），默认 256。 */
  maxEntries?: number
}

interface Flight { promise: Promise<Work>; controller: AbortController; waiters: number; settled: boolean }

/**
 * DOI 元数据缓存：同一 DOI 在 TTL 内只请求一次，并发查询合并为一个 Crossref 请求。
 * 只缓存成功结果；每个调用者拿到独立副本。某个调用者取消只影响它自己，
 * 最后一个等待者离开时才中止共享请求并释放连接。
 */
export class CrossrefCache {
  readonly ttlMs: number
  readonly maxEntries: number
  private entries = new Map<string, { work: Work; expiresAt: number }>()
  private flights = new Map<string, Flight>()
  constructor(options: CrossrefCacheOptions = {}) {
    this.ttlMs = Math.max(0, options.ttlMs ?? 10 * 60 * 1000)
    this.maxEntries = Math.max(0, Math.floor(options.maxEntries ?? 256))
  }
  get size(): number { return this.entries.size }
  get pending(): number { return this.flights.size }
  clear(): void {
    this.entries.clear()
    // Existing callers can finish, but new lookups must not join stale requests.
    this.flights.clear()
  }
  /** Seed the cache with complete records, e.g. bibliographic search results. */
  remember(work: Work): void {
    if (work.doi === '' || this.maxEntries === 0 || this.ttlMs === 0) return
    let key: string
    try { key = assertDoi(work.doi).toLowerCase() } catch { return }
    this.entries.delete(key)
    this.entries.set(key, { work: structuredClone(work), expiresAt: Date.now() + this.ttlMs })
    while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value!)
  }
  async lookup(doi: string, cfg: ResolvedCiteConfig, fetchImpl?: FetchLike, signal?: AbortSignal): Promise<Work> {
    const clean = assertDoi(doi)
    signal?.throwIfAborted()
    const key = clean.toLowerCase()
    const hit = this.entries.get(key)
    if (hit !== undefined) {
      this.entries.delete(key)
      if (hit.expiresAt > Date.now()) { this.entries.set(key, hit); return structuredClone(hit.work) }
    }
    let flight = this.flights.get(key)
    if (flight === undefined) {
      const controller = new AbortController()
      const created: Flight = { controller, waiters: 0, settled: false, promise: lookupDoi(clean, cfg, fetchImpl, controller.signal) }
      // Registered before any waiter, so it runs first: waiters see `settled` already set.
      const settle = (work?: Work) => {
        created.settled = true
        if (this.flights.get(key) !== created) return
        this.flights.delete(key)
        if (work !== undefined && !controller.signal.aborted) this.remember(work)
      }
      created.promise.then(settle, () => settle())
      this.flights.set(key, created)
      flight = created
    }
    const joined = flight
    joined.waiters++
    try {
      return structuredClone(signal === undefined ? await joined.promise : await withAbort(joined.promise, signal))
    } finally {
      joined.waiters--
      if (joined.waiters === 0 && !joined.settled) {
        // Nobody is waiting any more: stop the shared transport and forget the flight.
        if (this.flights.get(key) === joined) this.flights.delete(key)
        joined.controller.abort(signal?.reason ?? new Error('Crossref 查询已取消。'))
      }
    }
  }
}

/** 从任意文本里提取 DOI。 */
export function extractDois(text: string): string[] {
  const pattern = /\b(?:https?:\/\/(?:(?:www|dx)\.)?doi\.org\/10\.\d{4,9}(?:\/|%2f)[-._;()/:A-Za-z0-9<>%+]+|10\.\d{4,9}\/[-._;()/:A-Za-z0-9<>%+]+)/gi
  const seen = new Set<string>()
  const result: string[] = []
  for (const match of text.match(pattern) ?? []) {
    let clean = match.replace(/[.,;:\]}'">]+$/, '').trim()
    if (clean.endsWith(')')) {
      let extra = (clean.match(/\)/g)?.length ?? 0) - (clean.match(/\(/g)?.length ?? 0)
      let end = clean.length
      while (extra > 0 && clean[end - 1] === ')') { end--; extra-- }
      clean = clean.slice(0, end)
    }
    try { clean = assertDoi(clean) } catch { continue }
    if (seen.has(clean.toLowerCase())) continue
    seen.add(clean.toLowerCase())
    result.push(clean)
  }
  return result
}
