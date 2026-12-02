import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { unwrapClient } from '@stardustlc/dsh-updates/build'
import { jsString, minifyCss, minifyJs, sameProgram } from '../scripts/minify.mjs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const bundle = read('lib/client.js')
const sourceCss = read('templates/dsh-themes-motion.css') + '\n' + read('templates/workbench.css')

/** The uncompacted program, assembled as before 0.14.0 apart from the CSS literal (checked separately). */
function originalProgram() {
  const panels = readdirSync(new URL('../templates/panels/', import.meta.url)).filter(name => name.endsWith('.js')).sort().map(name => read('templates/panels/' + name)).join('\n')
  const marker = 'const W = createWorkbenchUI(React, require);'
  const client = read('templates/client.js').replace(marker, () => marker + '\nconst CITE_WORKBENCH_CSS = ' + jsString(minifyCss(sourceCss)) + ';\n' + panels)
  return '(function () {\n' + read('templates/dsh-style-switcher.js') + '\n' + read('templates/workbench-ui.js') + '\n' + client + '\n})();\n'
}

test('lib/client.js is the shared templates compacted without changing the program', () => {
  assert.ok(sameProgram(originalProgram(), unwrapClient(bundle)), 'rebuild with npm run build if the templates changed')
})

test('CSS compaction only removes comments and insignificant whitespace', () => {
  const literal = /const CITE_WORKBENCH_CSS=('(?:[^'\\]|\\.)*')/.exec(bundle)?.[1]
  assert.ok(literal, 'inline CSS literal present')
  const css = runInNewContext(literal)
  assert.equal(css, minifyCss(sourceCss))
  // Same non-whitespace characters in the same order (comments removed from the source).
  const noComments = sourceCss.replace(/\/\*[\s\S]*?\*\//g, ' ')
  assert.equal(css.replace(/\s+/g, ''), noComments.replace(/\s+/g, ''))
  // Every whitespace that separates two words or a combinator is still there.
  const significant = /[\w\-\])"'%*]\s+[\w\-[.#:*"'(>+~]/g
  for (const match of noComments.matchAll(significant)) {
    const [before, after] = [match[0][0], match[0].at(-1)]
    if (before === ')' && after === ')') continue
    const pair = before + ' ' + after
    assert.ok(css.includes(pair), 'kept separator ' + JSON.stringify(pair))
  }
  assert.ok(css.length < sourceCss.length * 0.8, 'at least 20% smaller: ' + css.length + ' / ' + sourceCss.length)
  for (const expression of ['calc(50% - 8px)', 'calc(100% + 4px)', 'calc(var(--cite-radius-sm) + 2px)']) assert.ok(css.includes(expression), 'calc() keeps its operator spacing: ' + expression)
})

test('JS compaction keeps every construct whose meaning depends on whitespace', () => {
  const cases = [
    'function f(){ return\n1 }; f()',
    'let a = 1, b = 2\n++b; [a, b]',
    'let x = n => n * 2\nlet y = x\n(21); y',
    'const s = `a ${ 1 + 1 } b\n  c`; s',
    'const r = /a b+/g.source; r',
    'let a = 3, b = 1; [a - -b, a + +b, a- --b, 1 .toString(), a < !--b]',
    'let q = 2; q\n--\nq; q',
    'let o = { a: 1 }\n[0]; o',
    'const t = (a, b) => a\n? b : a; t(0, 5)',
    'class A { get\nx() { return 1 } static\ny = 2 }; [new A().x, A.y]',
    'let n = 0; for (const k of [1, 2]) n += k\n;n',
  ]
  for (const source of cases) {
    const compact = minifyJs(source)
    assert.ok(sameProgram(source, compact), source)
    // Values come from separate VM contexts, so compare them serialized.
    assert.equal(JSON.stringify(runInNewContext(compact)), JSON.stringify(runInNewContext(source)), source)
  }
  assert.equal(minifyJs('// lead\nconst a = 1 /* inline */ + 2\n\n\n  ;a'), 'const a=1+2\n;a')
})

test('jsString round-trips quotes, backslashes and line terminators', () => {
  for (const value of ['plain', 'it\'s "quoted"', 'back\\slash \\:popover-open', 'line\nbreak\r  ', '']) {
    assert.equal(runInNewContext(jsString(value)), value)
  }
  assert.equal(jsString('say "hi"'), '\'say "hi"\'')
})

test('client bundle stays within its size budget', () => {
  const bytes = Buffer.byteLength(bundle)
  assert.ok(bytes < 440 * 1024, 'lib/client.js is ' + bytes + ' bytes (0.13.2: 524022)')
})
