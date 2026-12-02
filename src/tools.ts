/**
 * 五个面向模型的参考文献工具：
 * cite_lookup / cite_format / cite_bibtex / cite_check / cite_health。
 *
 * @module dsh-cite/tools
 */

import { optionalInteger, optionalString, requiredString, type ResolvedCiteConfig } from './config.js'
import { CrossrefCache, extractDois, lookupDoi, searchWorks, type FetchLike, type Work } from './crossref.js'
import { buildBibtex, buildCitation, readStyle } from './format.js'

export interface ContentBlock {
  type: 'text'
  text: string
}

export interface CiteToolDefinition {
  name: string
  description: string
  parameters: { type: 'object'; properties: Record<string, unknown>; required?: string[] }
  output: {
    schema: Record<string, unknown>
    render(args: unknown, value: unknown): ContentBlock[]
  }
  execute(args: unknown, exec: unknown): Promise<unknown>
  timeoutMs?: number
}

function compileParameters(spec: Record<string, any>): { type: 'object'; properties: Record<string, unknown>; required?: string[] } {
  const properties: Record<string, unknown> = {}
  const required: string[] = []
  for (const [key, prop] of Object.entries(spec)) {
    if (prop?.required === true) required.push(key)
    const node: Record<string, unknown> = {}
    if (typeof prop?.type === 'string') node.type = prop.type
    if (typeof prop?.description === 'string') node.description = prop.description
    if (prop?.enum !== undefined) node.enum = prop.enum
    properties[key] = node
  }
  return { type: 'object', properties, ...(required.length > 0 ? { required } : {}) }
}

const authorSchema = {
  type: 'object',
  properties: { given: { type: 'string' }, family: { type: 'string' }, name: { type: 'string' } },
  additionalProperties: true,
}

const workSchema = {
  type: 'object',
  properties: {
    doi: { type: 'string' },
    type: { type: 'string' },
    title: { type: 'string' },
    authors: { type: 'array', items: authorSchema },
    containerTitle: { type: 'string' },
    publisher: { type: 'string' },
    year: { type: 'integer' },
    language: { type: 'string' },
    volume: { type: 'string' },
    issue: { type: 'string' },
    page: { type: 'string' },
    url: { type: 'string' },
    isbn: { type: 'string' },
  },
  additionalProperties: true,
}

const lookupSchema = {
  type: 'object',
  properties: { count: { type: 'integer' }, works: { type: 'array', items: workSchema } },
  additionalProperties: true,
}

const formatSchema = {
  type: 'object',
  properties: { doi: { type: 'string' }, style: { type: 'string' }, citation: { type: 'string' }, work: workSchema },
  additionalProperties: true,
}

const bibtexSchema = {
  type: 'object',
  properties: { doi: { type: 'string' }, key: { type: 'string' }, bibtex: { type: 'string' } },
  additionalProperties: true,
}

const checkItemSchema = {
  type: 'object',
  properties: { doi: { type: 'string' }, ok: { type: 'boolean' }, title: { type: 'string' }, url: { type: 'string' }, error: { type: 'string' } },
  additionalProperties: true,
}

const checkSchema = {
  type: 'object',
  properties: { count: { type: 'integer' }, results: { type: 'array', items: checkItemSchema } },
  additionalProperties: true,
}

/** 以固定并发度执行异步任务并保持原顺序。 */
async function mapWithConcurrency<T, R>(items: T[], concurrency: number, fn: (item: T, index: number) => Promise<R>, signal?: AbortSignal): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      signal?.throwIfAborted()
      const index = next
      next += 1
      if (index >= items.length) return
      results[index] = await fn(items[index]!, index)
    }
  })
  await Promise.all(workers)
  return results
}

function executionSignal(exec: unknown): AbortSignal | undefined {
  if (typeof exec !== 'object' || exec === null) return undefined
  const signal = (exec as { signal?: unknown }).signal
  return signal instanceof AbortSignal ? signal : undefined
}

const CHECK_CONCURRENCY = 3
export const MAX_DOI_CHECKS = 50

export async function checkDois(text: string, cfg: ResolvedCiteConfig, limit: number, fetchImpl?: FetchLike, signal?: AbortSignal, cache?: CrossrefCache) {
  signal?.throwIfAborted()
  const dois = extractDois(text).slice(0, limit)
  const results = await mapWithConcurrency(dois, CHECK_CONCURRENCY, async (doi) => {
    try {
      const work = cache !== undefined ? await cache.lookup(doi, cfg, fetchImpl, signal) : await lookupDoi(doi, cfg, fetchImpl, signal)
      return { doi, ok: true, title: work.title, url: work.url }
    } catch (error) {
      signal?.throwIfAborted()
      return { doi, ok: false, title: '', url: '', error: error instanceof Error ? error.message : String(error) }
    }
  }, signal)
  return { count: results.length, results }
}

function workLabel(work: Work): string {
  const title = work.title !== '' ? work.title : '(无标题)'
  return title + '（' + (work.year > 0 ? work.year + ', ' : '') + (work.containerTitle !== '' ? work.containerTitle : work.publisher) + '）'
}

/** cache 在 cite_lookup / cite_format / cite_bibtex / cite_check 之间共享同一 DOI 的查询结果。 */
export function buildCiteTools(cfg: ResolvedCiteConfig, fetchImpl?: FetchLike, cache: CrossrefCache = new CrossrefCache()): CiteToolDefinition[] {
  const citeLookup: CiteToolDefinition = {
    name: 'cite_lookup',
    description: '查询文献元数据：给 DOI 精确查询，或给题录文本（标题/作者/刊名）到 Crossref 检索。返回归一化后的作者、标题、期刊、年份、卷期页、DOI 等信息。',
    parameters: compileParameters({
      doi: { type: 'string', description: 'DOI（可选；与 query 至少给一个，例如 10.1038/nature12345）。' },
      query: { type: 'string', description: '题录检索文本（可选；与 doi 至少给一个）。' },
      limit: { type: 'integer', description: 'query 检索返回条数 1-10（默认 5）。' },
    }),
    output: { schema: lookupSchema, render: (_args, value) => {
      const rec = (value ?? {}) as Record<string, unknown>
      const works = Array.isArray(rec.works) ? rec.works as Work[] : []
      return [{ type: 'text', text: works.map((work, index) => (index + 1) + '. ' + workLabel(work)).join('\n') }]
    } },
    async execute(rawArgs: unknown, exec: unknown) {
      const args = (rawArgs ?? {}) as Record<string, unknown>
      const doi = optionalString(args, 'doi')
      const query = optionalString(args, 'query')
      if (doi === undefined && query === undefined) throw new Error('cite_lookup 需要 doi 或 query 参数（至少一个）。')
      if (doi !== undefined) {
        const work = await cache.lookup(doi, cfg, fetchImpl, executionSignal(exec))
        return { count: 1, works: [work] }
      }
      const queryDoi = extractDois(query!)[0]
      if (queryDoi !== undefined) {
        const work = await cache.lookup(queryDoi, cfg, fetchImpl, executionSignal(exec))
        return { count: 1, works: [work], matchedDoi: queryDoi }
      }
      const limit = optionalInteger(args, 'limit', '返回条数', 1, 10, 5)
      const works = await searchWorks(query!, limit, cfg, fetchImpl, executionSignal(exec))
      for (const work of works) cache.remember(work)
      if (works.length === 0) throw new Error('Crossref 没有找到匹配文献，请尝试更精确的标题/作者。')
      return { count: works.length, works }
    },
    timeoutMs: cfg.timeoutMs + 2000,
  }

  const citeFormat: CiteToolDefinition = {
    name: 'cite_format',
    description: '按 DOI 生成规范参考文献条目。style 支持 gb-t-7714（默认，中国论文标准）、apa、ieee、mla、chicago；lang 为 zh 或 en（只影响缺失数据占位词，如 佚名/Anonymous；GB/T「等 / et al.」按被引文献语言选择，电子文献引用日期按本机日期写成 [YYYY-MM-DD]）。',
    parameters: compileParameters({
      doi: { type: 'string', required: true, description: '文献 DOI（必填）。' },
      style: { type: 'string', enum: ['gb-t-7714', 'apa', 'ieee', 'mla', 'chicago'], description: '引用格式（默认 gb-t-7714）。' },
      lang: { type: 'string', enum: ['zh', 'en'], description: '语言（默认 zh）。' },
    }),
    output: { schema: formatSchema, render: (_args, value) => {
      const rec = (value ?? {}) as Record<string, unknown>
      return [{ type: 'text', text: typeof rec.citation === 'string' ? rec.citation : '' }]
    } },
    async execute(rawArgs: unknown, exec: unknown) {
      const args = (rawArgs ?? {}) as Record<string, unknown>
      const doi = requiredString(args, 'doi', 'DOI')
      const style = readStyle(args.style)
      const lang = args.lang === 'en' ? 'en' : 'zh'
      const work = await cache.lookup(doi, cfg, fetchImpl, executionSignal(exec))
      const citation = buildCitation(work, style, lang)
      return { doi: work.doi || doi, style, citation, work }
    },
    timeoutMs: cfg.timeoutMs + 2000,
  }

  const citeBibtex: CiteToolDefinition = {
    name: 'cite_bibtex',
    description: '按 DOI 生成 BibTeX 条目。key 可选，缺省用第一作者 + 年份 + 标题首词生成。',
    parameters: compileParameters({
      doi: { type: 'string', required: true, description: '文献 DOI（必填）。' },
      key: { type: 'string', description: 'BibTeX 引用键（可选）。' },
    }),
    output: { schema: bibtexSchema, render: (_args, value) => {
      const rec = (value ?? {}) as Record<string, unknown>
      return [{ type: 'text', text: typeof rec.bibtex === 'string' ? rec.bibtex : '' }]
    } },
    async execute(rawArgs: unknown, exec: unknown) {
      const args = (rawArgs ?? {}) as Record<string, unknown>
      const doi = requiredString(args, 'doi', 'DOI')
      const key = optionalString(args, 'key')
      const work = await cache.lookup(doi, cfg, fetchImpl, executionSignal(exec))
      const bibtex = buildBibtex(work, key)
      return { doi: work.doi || doi, ...(key !== undefined ? { key } : {}), bibtex }
    },
    timeoutMs: cfg.timeoutMs + 2000,
  }

  const citeCheck: CiteToolDefinition = {
    name: 'cite_check',
    description: '从一段文本中提取所有 DOI 并逐个到 Crossref 校验是否存在，返回每个 DOI 的状态与标题。用于检查参考文献清单里的 DOI 是否有效。',
    parameters: compileParameters({
      text: { type: 'string', required: true, description: '要检查的文本（参考文献列表或任意含 DOI 的文本）。' },
      maxChecks: { type: 'integer', description: '最多校验多少个 DOI，1-50（默认 10）。' },
    }),
    output: { schema: checkSchema, render: (_args, value) => {
      const rec = (value ?? {}) as Record<string, unknown>
      const results = Array.isArray(rec.results) ? rec.results : []
      return [{ type: 'text', text: 'DOI 校验：' + results.map((item) => {
        const row = (item ?? {}) as Record<string, unknown>
        return (row.ok === true ? '✅' : '❌') + ' ' + row.doi + (typeof row.title === 'string' && row.title !== '' ? ' — ' + row.title : '')
      }).join('\n') }]
    } },
    async execute(rawArgs: unknown, exec: unknown) {
      const args = (rawArgs ?? {}) as Record<string, unknown>
      const text = requiredString(args, 'text', '待检查文本')
      const maxChecks = optionalInteger(args, 'maxChecks', '校验数量', 1, MAX_DOI_CHECKS, 10)
      return checkDois(text, cfg, maxChecks, fetchImpl, executionSignal(exec), cache)
    },
    timeoutMs: cfg.timeoutMs * Math.ceil(MAX_DOI_CHECKS / CHECK_CONCURRENCY) + 5000,
  }

  const citeHealth: CiteToolDefinition = {
    name: 'cite_health',
    description: 'dsh-cite 自检：向 Crossref API 发一个最小请求验证连通性（rows=1），报告延迟。遇到问题时先运行本工具定位。',
    parameters: compileParameters({}),
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => {
        const rec = (value ?? {}) as Record<string, unknown>
        const rawChecks = Array.isArray(rec.checks) ? rec.checks : []
        const checks = rawChecks.map((item) => (item ?? {}) as Record<string, unknown>)
        const lines = ['dsh-cite 自检' + (rec.ok === true ? '：正常。' : '：发现问题。')]
        for (const c of checks) {
          lines.push('- ' + c.name + '：' + (c.ok === true ? '✅' : '❌ ' + String(c.detail ?? '')))
        }
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    async execute(_rawArgs: unknown, exec: unknown) {
      const checks: Array<Record<string, unknown>> = []
      let ok = true
      const startedAt = Date.now()
      const signal = executionSignal(exec)
      try {
        const fetcher = fetchImpl ?? (globalThis.fetch as unknown as FetchLike)
        const response = await fetcher('https://api.crossref.org/works?rows=1&select=DOI', {
          headers: { 'user-agent': cfg.userAgent },
          signal: signal === undefined
            ? AbortSignal.timeout(Math.min(cfg.timeoutMs, 15000))
            : AbortSignal.any([signal, AbortSignal.timeout(Math.min(cfg.timeoutMs, 15000))]),
        })
        // Health only needs the status line; release the response stream immediately.
        await response.body?.cancel().catch(() => {})
        signal?.throwIfAborted()
        if (response.ok) {
          checks.push({ name: 'Crossref API', ok: true, detail: 'HTTP ' + response.status + '，' + (Date.now() - startedAt) + 'ms' })
        } else {
          ok = false
          checks.push({ name: 'Crossref API', ok: false, detail: 'HTTP ' + response.status })
        }
      } catch (error) {
        signal?.throwIfAborted()
        ok = false
        checks.push({ name: 'Crossref API', ok: false, detail: (error instanceof Error ? error.message : String(error)) + '（网络需要特殊代理时请配置系统代理后重启）' })
      }
      checks.push({ name: '请求配置', ok: true, detail: 'timeoutMs=' + cfg.timeoutMs + '，UA 已配置' })
      return { ok, plugin: 'dsh-cite', checks }
    },
    timeoutMs: Math.min(cfg.timeoutMs + 5000, 30000),
  }

  return [citeLookup, citeFormat, citeBibtex, citeCheck, citeHealth]
}
