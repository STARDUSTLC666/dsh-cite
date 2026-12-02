// Build-time, behavior-preserving compaction for lib/client.js. No new dependencies:
// CSS uses a small tokenizer below; JS uses acorn, which the build already loads
// through @stardustlc/dsh-updates/build.
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const updatesBuild = require.resolve('@stardustlc/dsh-updates/build')
const { parse, tokenizer } = createRequire(updatesBuild)('acorn')

/**
 * Removes comments and insignificant whitespace. Strings, escapes and url() stay verbatim.
 * Whitespace is dropped only next to `{ } ; ,`, after `(`, before `)`, and after a
 * declaration colon outside parentheses. Spacing around `+ - * / > ~` and before
 * `!important` is kept, so calc() and selector combinators are unchanged.
 */
export function minifyCss(css) {
  let out = '', i = 0, depth = 0, pendingSpace = false
  const drop = new Set(['{', '}', ';', ','])
  const emit = text => {
    if (pendingSpace) {
      const last = out[out.length - 1], first = text[0]
      const keep = out !== '' && !drop.has(last) && !drop.has(first) && last !== '(' && first !== ')' && !(last === ':' && depth === 0)
      if (keep) out += ' '
      pendingSpace = false
    }
    out += text
  }
  while (i < css.length) {
    const ch = css[i]
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2)
      if (end < 0) throw new Error('Unterminated CSS comment')
      i = end + 2; pendingSpace = true; continue
    }
    if (/\s/.test(ch)) { i++; pendingSpace = true; continue }
    if (ch === '"' || ch === "'") {
      let j = i + 1
      while (j < css.length && css[j] !== ch) {
        if (css[j] === '\n') throw new Error('Unterminated CSS string')
        j += css[j] === '\\' ? 2 : 1
      }
      emit(css.slice(i, j + 1)); i = j + 1; continue
    }
    if (ch === '\\') {
      // Escape: up to six hex digits plus one optional whitespace, or one character.
      const hex = /^[0-9a-fA-F]{1,6}\s?/.exec(css.slice(i + 1, i + 8))
      const len = hex ? hex[0].length : 1
      emit(css.slice(i, i + 1 + len)); i += 1 + len; continue
    }
    if (/^url\(/i.test(css.slice(i, i + 4)) && !/["']/.test(css.slice(i + 4).trimStart()[0] ?? '')) {
      const end = css.indexOf(')', i)
      if (end < 0) throw new Error('Unterminated url()')
      emit(css.slice(i, end + 1).replace(/^url\(\s*/i, 'url(').replace(/\s*\)$/, ')')); i = end + 1; continue
    }
    if (ch === '(') depth++
    if (ch === ')') depth = Math.max(0, depth - 1)
    if (drop.has(ch) || ch === ')') pendingSpace = false
    emit(ch); i++
    if (drop.has(ch) || ch === '(' || (ch === ':' && depth === 0)) pendingSpace = false
  }
  return out.trim()
}

/** JS string literal using the quote that needs fewer escapes. */
export function jsString(text) {
  const quote = (text.match(/'/g) || []).length <= (text.match(/"/g) || []).length ? "'" : '"'
  const escapes = { '\\': '\\\\', '\n': '\\n', '\r': '\\r', '\u2028': '\\u2028', '\u2029': '\\u2029' }
  return quote + text.replace(/[\\\n\r\u2028\u2029]/g, ch => escapes[ch]).split(quote).join('\\' + quote) + quote
}

const word = /[A-Za-z0-9_$\u0080-\uffff\\]/
/** Tokens that must stay apart when written without whitespace. */
function needsSpace(prev, next) {
  const a = prev[prev.length - 1], b = next[0]
  if (word.test(a) && word.test(b)) return true
  if ((a === '+' || a === '-') && b === a) return true
  if (a === '/' && (b === '/' || b === '*')) return true
  if (a === '<' && b === '!') return true
  if (a === '-' && b === '>') return true
  if (/^\d/.test(prev) && !/[eExX.]/.test(prev) && b === '.') return true
  return false
}

// Punctuators after which a line break can never trigger automatic semicolon
// insertion (a semicolon there would be a syntax error). ++ and -- are excluded:
// they may be postfix operators, and a line break before them matters.
const SAFE_BEFORE_BREAK = new Set([';', '{', ',', ':', '(', '[', '=', '=>', '...', '?', '?.', '.', '!', '~', '+', '-', '*', '/', '%', '**', '<', '>', '<=', '>=', '==', '!=', '===', '!==', '&', '|', '^', '<<', '>>', '>>>', '&&', '||', '??', '+=', '-=', '*=', '/=', '%=', '**=', '<<=', '>>=', '>>>=', '&=', '|=', '^=', '&&=', '||=', '??='])

/**
 * Drops comments and indentation and joins tokens with the least whitespace that
 * keeps the token stream identical. A line break is kept wherever the source had
 * one, except after the punctuators in SAFE_BEFORE_BREAK or before a closing bracket,
 * where it cannot affect automatic semicolon insertion. Callers verify the result with sameProgram().
 */
export function minifyJs(source) {
  const options = { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true }
  let out = '', last = null
  for (const token of tokenizer(source, options)) {
    const text = source.slice(token.start, token.end)
    if (last !== null && text !== '') {
      const gap = source.slice(last.end, token.start)
      const prevText = source.slice(last.start, last.end)
      const lineBreak = /[\n\r\u2028\u2029]/.test(gap)
      const safeJoin = SAFE_BEFORE_BREAK.has(prevText) || text === '}' || text === ')' || text === ']'
      if (lineBreak && !safeJoin) out += '\n'
      else if (gap !== '' && needsSpace(prevText, text)) out += ' '
    }
    out += text
    if (text !== '') last = token
  }
  return out
}

function strip(node) {
  if (Array.isArray(node)) return node.map(strip)
  if (!node || typeof node !== 'object') return node
  const out = {}
  for (const [key, value] of Object.entries(node)) {
    if (key === 'start' || key === 'end' || key === 'loc' || key === 'range') continue
    out[key] = typeof value === 'bigint' ? String(value) + 'n' : strip(value)
  }
  return out
}

/** True when both sources parse to the same program (positions ignored). */
export function sameProgram(a, b) {
  const options = { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true }
  return JSON.stringify(strip(parse(a, options))) === JSON.stringify(strip(parse(b, options)))
}
