import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { buildBatchTool, CitationWorkbench, resolveConfig } from '../lib/index.js'
import { pruneEmpty, renderBatchResult } from '../lib/batch-render.js'

const root = fileURLToPath(new URL('../.test-data/', import.meta.url))
await mkdir(root, { recursive: true })
const bib = Array.from({ length: 40 }, (_, i) => `@article{key${i}, title={A study of "topic" ${i}}, author={Smith, Jane and Doe, John}, journal={Journal of Examples}, year={2024}, volume={12}, pages={${i}-${i + 9}}, doi={10.1000/ex${i}}}`).join('\n') + '\n@misc{bare, title={No metadata}}'

async function setup(t) {
  const dir = await mkdtemp(join(root, 'render-'))
  const w = new CitationWorkbench(resolveConfig({ timeoutMs: 2000 }), dir, async () => { throw new Error('offline') })
  t.after(async () => { w.dispose(); await rm(dir, { recursive: true, force: true }) })
  const tool = buildBatchTool(w)
  const preview = await tool.execute({ action: 'preview', kind: 'bibtex', text: bib, label: 'refs.bib' }, {})
  const saved = await tool.execute({ action: 'import', preview: preview.id, selection: preview.rows.map(row => row.index) }, {})
  const render = (args, value) => tool.output.render(args, value)[0].text
  return { tool, preview, saved, render }
}

test('cite_batch render is compact, line-per-record and lossless apart from empty fields', async t => {
  const { tool, render } = await setup(t)
  const value = await tool.execute({ action: 'list' }, {})
  const text = render({ action: 'list' }, value)
  const lines = text.split('\n')
  assert.match(lines[0], /^cite_batch list · revision 1 · entries 41 · sources 1 · jobs 0 · empty fields omitted$/)
  assert.equal(lines.at(-1), 'revision 1', 'the tail of a spilled result still carries the revision')
  assert.doesNotMatch(text, /\n {2}/, 'no pretty-print indentation')
  const records = lines.filter(line => line.startsWith('{')).map(line => JSON.parse(line))
  assert.deepEqual(records, [...value.entries, ...value.sources].map(pruneEmpty))
  const bare = records.find(record => record.bibKey === 'bare')
  assert.deepEqual(Object.keys(bare.work), ['type', 'title'])
  assert.deepEqual(bare.warnings, ['missing_authors', 'missing_year', 'missing_doi'])
  // value itself keeps the full, backward-compatible shape.
  const fullWork = value.entries.find(entry => entry.bibKey === 'bare').work
  assert.deepEqual(Object.keys(fullWork).sort(), ['authors', 'containerTitle', 'doi', 'isbn', 'issue', 'language', 'page', 'publisher', 'title', 'type', 'url', 'volume', 'year'])
  assert.ok(text.length < JSON.stringify(value, null, 2).length * 0.6, 'at least 40% smaller than the old pretty JSON')
})

test('preview keeps index 0 and selectedDefault false; job and remove results stay readable', async t => {
  const { tool, preview, saved, render } = await setup(t)
  const previewLines = render({ action: 'preview' }, preview).split('\n')
  assert.match(previewLines[0], /^cite_batch preview · id [0-9a-f-]{36} · revision 0 · label refs\.bib · expiresInSeconds 600 · rows 41/)
  const first = JSON.parse(previewLines.find(line => line.startsWith('{')))
  assert.equal(first.index, 0)
  assert.equal(first.selectedDefault, true)
  const again = await tool.execute({ action: 'preview', kind: 'bibtex', text: bib }, {})
  const duplicate = JSON.parse(render({ action: 'preview' }, again).split('\n').find(line => line.startsWith('{')))
  assert.equal(duplicate.duplicate, 'library'); assert.equal(duplicate.selectedDefault, false)
  const removed = await tool.execute({ action: 'remove', ids: saved.entries.slice(0, 2).map(entry => entry.id), expectedRevision: saved.revision }, {})
  const removedText = render({ action: 'remove' }, removed)
  assert.match(removedText, /^cite_batch remove · revision 2 · removed 2 · entries 39 · sources 1 · removedIds 2/)
  assert.match(removedText, new RegExp('removedIds: ' + removed.removedIds.join(', ')))
  const job = { id: '00000000-0000-4000-8000-000000000000', state: 'done', total: 1, completed: 1, saved: 0, results: [{ id: 'x', doi: '10.1000/a', ok: false, error: '超时', errorEn: 'timed out' }] }
  assert.equal(renderBatchResult({ action: 'job' }, job), 'cite_batch job · id 00000000-0000-4000-8000-000000000000 · state done · total 1 · completed 1 · saved 0 · results 1 · empty fields omitted\nresults:\n{"id":"x","doi":"10.1000/a","ok":false,"error":"超时","errorEn":"timed out"}')
})

test('export content and original sources are rendered verbatim, once', async t => {
  const { tool, saved, render } = await setup(t)
  const references = await tool.execute({ action: 'export', kind: 'references', style: 'apa', lang: 'en' }, {})
  const refText = render({ action: 'export' }, references)
  assert.match(refText, /^cite_batch export · references-apa\.txt · text\/plain; charset=utf-8 · \d+ chars\n/)
  assert.ok(refText.endsWith(references.content.trimEnd()))
  assert.ok(refText.includes('A study of "topic" 0'), 'quotes are not JSON-escaped')
  const backup = await tool.execute({ action: 'export', kind: 'backup' }, {})
  const backupText = render({ action: 'export' }, backup)
  assert.deepEqual(JSON.parse(backupText.slice(backupText.indexOf('\n') + 1)), JSON.parse(backup.content))
  const source = await tool.execute({ action: 'source', id: saved.sources[0].id }, {})
  const sourceText = render({ action: 'source' }, source)
  assert.equal(sourceText.split(bib).length, 2, 'the original text appears exactly once, unescaped')
  assert.match(sourceText, /^cite_batch source · 1 source · original text verbatim between markers\n--- source 1\/1 \{/)
  assert.match(sourceText, /\n--- end source 1\/1$/)
})
