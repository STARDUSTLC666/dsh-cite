import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { CitationStore, CitationWorkbench, resolveConfig } from '../lib/index.js'

const storeModule = pathToFileURL(fileURLToPath(new URL('../lib/citation-store.js', import.meta.url))).href
const input = text => ({ kind: 'doi', text, label: 'DOI list' })
const row = doi => ({ index: 0, key: doi, warnings: [], work: { doi, type: 'other', title: 'T ' + doi, authors: [], containerTitle: '', publisher: '', year: 2024, language: '', volume: '', issue: '', page: '', url: '', isbn: '' } })

async function fresh(t) {
  const root = await fs.mkdtemp(path.join(import.meta.dirname, '.citation-store-cache-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  return new CitationStore(root)
}

test('an unchanged library is validated once; reads return independent mutable copies', async t => {
  const store = await fresh(t)
  await store.import(0, input('10.1000/a'), [row('10.1000/a')])
  const parsesAfterWrite = store.parses
  const first = await store.read(), second = await store.read()
  assert.equal(store.parses, parsesAfterWrite, 'our own write primes the cache')
  first.entries[0].work.title = 'mutated'
  first.entries.push(structuredClone(first.entries[0]))
  assert.equal(second.entries[0].work.title, 'T 10.1000/a')
  assert.equal((await store.read()).entries.length, 1)
  const shared = await store.read({ shared: true })
  assert.equal(shared, await store.read({ shared: true }))
  assert.ok(Object.isFrozen(shared.entries[0].work), 'shared snapshots are read-only')
  assert.throws(() => { shared.entries[0].work.title = 'x' }, TypeError)
  const reopened = new CitationStore(store.root)
  await reopened.read(); await reopened.read(); await reopened.read({ shared: true })
  assert.equal(reopened.parses, 1)
})

test('a write by another process is detected on the next read', async t => {
  const store = await fresh(t)
  await store.import(0, input('10.1000/a'), [row('10.1000/a')])
  assert.equal((await store.read()).revision, 1)
  const script = `const { CitationStore } = await import(${JSON.stringify(storeModule)})
const store = new CitationStore(${JSON.stringify(store.root)})
await store.edit(1, state => { state.entries[0].work.title = 'Edited by another process' })`
  execFileSync(process.execPath, ['--input-type=module', '-e', script], { stdio: 'pipe' })
  const after = await store.read()
  assert.equal(after.revision, 2)
  assert.equal(after.entries[0].work.title, 'Edited by another process')
  // Stale revisions are still rejected after the cache refresh.
  await assert.rejects(store.edit(1, () => {}), /另一窗口/)
})

test('in-place edits with the same size, corruption and deletion all bypass the cache', async t => {
  const store = await fresh(t)
  await store.import(0, input('10.1000/a'), [row('10.1000/a')])
  await store.read()
  const text = await fs.readFile(store.file, 'utf8')
  const sameSize = text.replace('T 10.1000/a', 'X 10.1000/a')
  assert.equal(sameSize.length, text.length)
  const handle = await fs.open(store.file, 'r+')
  try { await handle.write(sameSize, 0, 'utf8') } finally { await handle.close() }
  const later = new Date(Date.now() + 5000)
  await fs.utimes(store.file, later, later)
  assert.equal((await store.read()).entries[0].work.title, 'X 10.1000/a')

  await fs.writeFile(store.file, '{ broken')
  await assert.rejects(store.read(), /原文件已保留/)
  await assert.rejects(store.read(), /原文件已保留/, 'a failed parse is never cached as valid')
  await fs.rm(store.file)
  assert.deepEqual(await store.read(), { version: 1, revision: 0, entries: [], sources: [] })
})

test('workbench list and export stay correct across cached reads and edits', async t => {
  const store = await fresh(t)
  const w = new CitationWorkbench(resolveConfig({ timeoutMs: 2000 }), store.root, async () => { throw new Error('offline') })
  t.after(() => w.dispose())
  const preview = await w.preview({ kind: 'doi', text: '10.1000/one\n10.1000/two' })
  const saved = await w.import(preview.id, [0, 1])
  const listed = await w.list()
  listed.entries[0].work.title = 'caller-owned copy'
  assert.equal((await w.list()).entries[0].work.title, '')
  const updated = await w.update({ id: saved.entries[0].id, expectedRevision: saved.revision, work: { title: 'Renamed' } })
  assert.equal((await w.list()).entries[0].work.title, 'Renamed')
  assert.match((await w.export('references', 'apa', 'en')).content, /Renamed/)
  assert.equal(JSON.parse((await w.export('backup')).content).revision, updated.revision)
  assert.equal(w.store.parses, 0, 'only this workbench wrote the file, so nothing was re-parsed')
})
