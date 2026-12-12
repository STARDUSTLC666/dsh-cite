import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCitationInput, buildCitation, resolveConfig } from '../lib/index.js'
import { assertDoi, CrossrefCache, extractDois } from '../lib/crossref.js'

test('DOI resolver URLs exclude tracking parameters and fragments; literal DOIs are not URLs', async () => {
  const link = 'https://doi.org/10.1000%2FData%23v1%3Fseries%2525?utm_source=test#section'
  const raw = '10.1000/Data#v1?series%25'
  assert.equal(assertDoi(link), raw)
  assert.equal(assertDoi('https://doi.org/doi:10.1000/legacy#ref'), '10.1000/legacy')
  assert.equal(assertDoi('https://doi.org/doi:%2010.1000/legacy'), '10.1000/legacy')
  assert.equal(assertDoi('doi: https://doi.org/10.1000/legacy'), '10.1000/legacy')
  assert.deepEqual(extractDois('See ' + link + ' for details.'), [raw])
  assert.deepEqual(extractDois('10.1000/a' + ')'.repeat(10000)), ['10.1000/a'])
  assert.equal(assertDoi(raw), raw)
  assert.equal(assertDoi('https://dx.doi.org/10.1000/x?via=foo#top'), '10.1000/x')
  assert.throws(() => assertDoi('https://doi.org/10.1000/a%20b'), /DOI/)
  const [record] = await parseCitationInput({ kind: 'doi', text: link })
  assert.equal(record.work.doi, raw.toLowerCase())
  assert.equal(assertDoi(record.work.url), record.work.doi)
  assert.ok(buildCitation(record.work, 'apa').includes(record.work.url))
})

test('equivalent resolver links reuse one request and encode the DOI exactly once', async () => {
  const cache = new CrossrefCache(), calls = []
  const fetcher = async url => { calls.push(url); return Response.json({ message: { title: ['Test'] } }) }
  for (const value of ['https://doi.org/10.1000/a%2Bb?x=1#more', '10.1000/a+b', 'doi:10.1000/a+b']) {
    const work = await cache.lookup(value, resolveConfig({}), fetcher)
    assert.equal(work.doi, '10.1000/a+b')
  }
  assert.deepEqual(calls, ['https://api.crossref.org/works/10.1000%2Fa%2Bb'])
})

test('clearing the cache detaches pending lookups without cancelling their existing callers', async () => {
  const cache = new CrossrefCache(), cfg = resolveConfig({}), doi = '10.1000/clear'
  let release
  const gate = new Promise(resolve => { release = resolve })
  const result = title => Response.json({ message: { DOI: doi, title: [title] } })
  const old = cache.lookup(doi, cfg, async () => { await gate; return result('old') })
  cache.clear()
  const current = cache.lookup(doi, cfg, async () => result('current'))
  release()
  assert.equal((await old).title, 'old')
  assert.equal((await current).title, 'current')
  assert.equal((await cache.lookup(doi, cfg, async () => result('miss'))).title, 'current')
})
