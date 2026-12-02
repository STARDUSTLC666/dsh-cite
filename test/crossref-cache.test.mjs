import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { buildCiteTools, CitationWorkbench, CrossrefCache, lookupDoi, retryDelayMs, resolveConfig, searchWorks } from '../lib/index.js'

const cfg = resolveConfig({ timeoutMs: 3000 })
const message = doi => ({ message: { DOI: doi, type: 'journal-article', title: ['Cached title'], author: [{ given: 'Ada', family: 'Lovelace' }], 'container-title': ['Nature'], issued: { 'date-parts': [[2024]] } } })
const ok = doi => new Response(JSON.stringify(message(doi)), { status: 200, headers: { 'content-type': 'application/json' } })
const doiOf = url => decodeURIComponent(String(url).split('/works/')[1] || '')

test('cite_lookup → cite_format → cite_bibtex → cite_check for one DOI make a single Crossref request', async () => {
  const calls = []
  const tools = buildCiteTools(cfg, async url => { calls.push(url); return ok(doiOf(url)) })
  const run = (name, args) => tools.find(tool => tool.name === name).execute(args, {})
  await run('cite_lookup', { doi: '10.1038/Nature12345' })
  await run('cite_format', { doi: 'https://doi.org/10.1038/nature12345', style: 'apa' })
  await run('cite_bibtex', { doi: 'doi:10.1038/NATURE12345' })
  const check = await run('cite_check', { text: 'See 10.1038/nature12345.' })
  assert.equal(check.results[0].ok, true)
  assert.equal(calls.length, 1, 'DOIs are case-insensitive and share one cache entry')
})

test('concurrent lookups share one request and receive independent copies', async () => {
  let calls = 0, release
  const gate = new Promise(resolve => { release = resolve })
  const cache = new CrossrefCache()
  const fetcher = async url => { calls++; await gate; return ok(doiOf(url)) }
  const pending = [1, 2, 3].map(() => cache.lookup('10.1000/shared', cfg, fetcher))
  assert.equal(cache.pending, 1)
  release()
  const works = await Promise.all(pending)
  assert.equal(calls, 1)
  works[0].title = 'mutated by caller'
  works[0].authors.push({ given: '', family: 'Extra', name: '' })
  assert.equal(works[1].title, 'Cached title')
  const again = await cache.lookup('10.1000/shared', cfg, fetcher)
  assert.equal(again.title, 'Cached title'); assert.equal(again.authors.length, 1); assert.equal(calls, 1)
  assert.equal(cache.pending, 0)
})

test('one caller cancelling leaves the shared request to the others; the last one leaving aborts it', async () => {
  let transport, release
  const gate = new Promise(resolve => { release = resolve })
  const cache = new CrossrefCache()
  const fetcher = async (url, init) => { transport = init.signal; await gate; return ok(doiOf(url)) }
  const first = new AbortController(), reason = new Error('first caller left')
  const a = cache.lookup('10.1000/race', cfg, fetcher, first.signal)
  const b = cache.lookup('10.1000/race', cfg, fetcher)
  first.abort(reason)
  await assert.rejects(a, error => error === reason)
  assert.equal(transport.aborted, false, 'the remaining waiter keeps the request alive')
  release()
  assert.equal((await b).title, 'Cached title')

  let lone
  const stalled = new CrossrefCache()
  const lonely = new AbortController()
  const c = stalled.lookup('10.1000/lonely', cfg, async (_url, init) => { lone = init.signal; return new Promise(() => {}) }, lonely.signal)
  await new Promise(resolve => setImmediate(resolve))
  lonely.abort(new Error('nobody waits'))
  await assert.rejects(c, /nobody waits/)
  assert.equal(lone.aborted, true, 'the transport is released once nobody waits')
  assert.equal(stalled.pending, 0)
  assert.equal(stalled.size, 0)
})

test('failures are not cached; entries expire by TTL and are evicted LRU-first', async () => {
  let missing = true, calls = 0
  const cache = new CrossrefCache({ ttlMs: 40, maxEntries: 2 })
  const fetcher = async url => { calls++; return missing ? new Response('', { status: 404 }) : ok(doiOf(url)) }
  await assert.rejects(cache.lookup('10.1000/a', cfg, fetcher), /不存在/)
  missing = false
  await cache.lookup('10.1000/a', cfg, fetcher)
  assert.equal(calls, 2)
  await cache.lookup('10.1000/b', cfg, fetcher)
  await cache.lookup('10.1000/a', cfg, fetcher) // refreshes a; b is now least recent
  await cache.lookup('10.1000/c', cfg, fetcher) // evicts b
  assert.equal(cache.size, 2)
  const before = calls
  await cache.lookup('10.1000/a', cfg, fetcher)
  await cache.lookup('10.1000/b', cfg, fetcher)
  assert.equal(calls, before + 1, 'only the evicted DOI is fetched again')
  await new Promise(resolve => setTimeout(resolve, 60))
  await cache.lookup('10.1000/a', cfg, fetcher)
  assert.equal(calls, before + 2, 'expired entries are fetched again')
})

test('bibliographic search results seed the cache for the follow-up format call', async () => {
  const calls = []
  const fetcher = async url => {
    calls.push(url)
    if (String(url).includes('query.bibliographic=')) return new Response(JSON.stringify({ message: { items: [message('10.1000/found').message] } }))
    return ok(doiOf(url))
  }
  const tools = buildCiteTools(cfg, fetcher)
  await tools.find(tool => tool.name === 'cite_lookup').execute({ query: 'cached title lovelace' }, {})
  const formatted = await tools.find(tool => tool.name === 'cite_format').execute({ doi: '10.1000/found', style: 'ieee' }, {})
  assert.match(formatted.citation, /Cached title/)
  assert.equal(calls.length, 1)
})

test('the workbench shares the tool cache', async t => {
  const root = fileURLToPath(new URL('../.test-data/', import.meta.url))
  await mkdir(root, { recursive: true })
  const dir = await mkdtemp(join(root, 'cache-'))
  let calls = 0
  const fetcher = async url => { calls++; return ok(doiOf(url)) }
  const cache = new CrossrefCache()
  const w = new CitationWorkbench(cfg, dir, fetcher, cache)
  t.after(async () => { w.dispose(); await rm(dir, { recursive: true, force: true }) })
  await buildCiteTools(cfg, fetcher, cache).find(tool => tool.name === 'cite_lookup').execute({ doi: '10.1000/shared-wb' }, {})
  const preview = await w.preview({ kind: 'doi', text: '10.1000/shared-wb' })
  const state = await w.import(preview.id, [0])
  const job = await w.enrich([state.entries[0].id], state.revision)
  for (let i = 0; i < 200 && w.job(job.id).state === 'running'; i++) await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(w.job(job.id).state, 'done')
  assert.equal((await w.list()).entries[0].work.title, 'Cached title')
  assert.equal(calls, 1)
})

test('429 / 5xx responses are retried after Retry-After, within the request deadline', async () => {
  const statuses = [429, 503, 200], seen = []
  const work = await lookupDoi('10.1000/retry', cfg, async url => {
    const status = statuses[seen.length]
    seen.push(status)
    if (status === 200) return ok(doiOf(url))
    return new Response('slow down', { status, headers: { 'retry-after': status === 429 ? '0' : new Date(Date.now() - 1000).toUTCString() } })
  })
  assert.equal(work.title, 'Cached title')
  assert.deepEqual(seen, [429, 503, 200])

  // A Retry-After longer than the remaining budget fails fast with the real status.
  let attempts = 0
  const started = Date.now()
  await assert.rejects(lookupDoi('10.1000/limited', cfg, async () => { attempts++; return new Response('', { status: 429, headers: { 'retry-after': '120' } }) }), /HTTP 429/)
  assert.equal(attempts, 1); assert.ok(Date.now() - started < 1000)

  // Permanent errors and exhausted retries are reported, not hidden.
  let permanent = 0
  await assert.rejects(searchWorks('query', 2, cfg, async () => { permanent++; return new Response('', { status: 501 }) }), /HTTP 501/)
  assert.equal(permanent, 1)
  let exhausted = 0
  await assert.rejects(lookupDoi('10.1000/down', cfg, async () => { exhausted++; return new Response('', { status: 502, headers: { 'retry-after': '0' } }) }), /HTTP 502/)
  assert.equal(exhausted, 3)

  // Cancelling during the back-off wait stops immediately with the caller's reason.
  const controller = new AbortController(), reason = new Error('stop waiting')
  const waiting = lookupDoi('10.1000/wait', cfg, async () => { setTimeout(() => controller.abort(reason), 20); return new Response('', { status: 503, headers: { 'retry-after': '2' } }) }, controller.signal)
  await assert.rejects(waiting, error => error === reason)
})

test('retryDelayMs reads seconds and HTTP dates and backs off exponentially without a header', () => {
  const now = Date.parse('2026-12-01T00:00:00Z')
  assert.equal(retryDelayMs('3', 0, now), 3000)
  assert.equal(retryDelayMs('Tue, 01 Dec 2026 00:00:02 GMT', 0, now), 2000)
  assert.equal(retryDelayMs('Mon, 30 Nov 2026 23:59:00 GMT', 0, now), 0)
  assert.equal(retryDelayMs(null, 0, now), 300)
  assert.equal(retryDelayMs('soon', 1, now), 600)
})
