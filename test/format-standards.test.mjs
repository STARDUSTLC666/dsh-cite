import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { buildCitation, citationDate } from '../lib/format.js'

const base = { doi: '', type: 'journal-article', title: '', authors: [], containerTitle: '', publisher: '', year: 0, language: '', volume: '', issue: '', page: '', url: '', isbn: '' }
const person = (given, family) => ({ given, family, name: '' })
const latin = names => names.map(full => { const parts = full.split(' '); return person(parts.slice(0, -1).join(' '), parts.at(-1)) })
const zhWork = { ...base, title: '蓝田生物群：一个认识多细胞生物起源的新窗口', authors: [person('训来', '袁'), person('哲', '陈'), person('书海', '肖'), person('伟', '王')], containerTitle: '科学通报', year: 2012, volume: '55', issue: '34', page: '3219' }
const enWork = { ...base, doi: '10.1038/nature13308', title: 'The genome of Eucalyptus grandis', authors: latin(['Alexander A Myburg', 'Dario Grattapaglia', 'Gerald A Tuskan', 'Uffe Hellsten', 'Richard D Hayes', 'Jane Grimwood', 'Jerry Jenkins']), containerTitle: 'Nature', year: 2014, volume: '510', page: '356-362' }
const accessed = new Date('2026-12-01T17:30:00Z') // 2026-12-02 01:30 in Beijing

test('GB/T 7714: CJK names have no inner space; Western names are SURNAME + initials without dots', () => {
  assert.equal(buildCitation(zhWork, 'gb-t-7714', 'zh'), '袁训来, 陈哲, 肖书海, 等. 蓝田生物群：一个认识多细胞生物起源的新窗口[J]. 科学通报, 2012, 55(34): 3219.')
  assert.equal(buildCitation(enWork, 'gb-t-7714', 'zh'), 'MYBURG A A, GRATTAPAGLIA D, TUSKAN G A, et al. The genome of Eucalyptus grandis[J]. Nature, 2014, 510: 356-362.')
  const mixed = { ...enWork, authors: [person('Jean-Pierre', 'Dupont'), person('J. R. R.', 'Tolkien'), person('Ludwig', 'van der Berg')] }
  assert.match(buildCitation(mixed, 'gb-t-7714'), /^DUPONT J-P, TOLKIEN J R R, VAN DER BERG L\. /)
  const japanese = { ...base, title: '日本語の題名', authors: [person('太郎', '山田')], containerTitle: '雑誌', year: 2020 }
  assert.match(buildCitation(japanese, 'gb-t-7714'), /^山田太郎\. /)
  const institution = { ...enWork, authors: [{ given: '', family: '', name: 'World Health Organization' }] }
  assert.match(buildCitation(institution, 'gb-t-7714'), /^World Health Organization\. /)
})

test('GB/T 7714: 等 / et al. and 佚名 / Anonymous follow the cited work, not the UI language', () => {
  for (const lang of ['zh', 'en']) {
    assert.match(buildCitation(zhWork, 'gb-t-7714', lang), /肖书海, 等\. /)
    assert.match(buildCitation(enWork, 'gb-t-7714', lang), /TUSKAN G A, et al\. /)
    assert.match(buildCitation({ ...zhWork, authors: [] }, 'gb-t-7714', lang), /^佚名\. /)
    assert.match(buildCitation({ ...enWork, authors: [] }, 'gb-t-7714', lang), /^Anonymous\. /)
  }
  // Explicit metadata language wins over the script of the title.
  assert.match(buildCitation({ ...enWork, language: 'zh-CN' }, 'gb-t-7714', 'en'), /, 等\. /)
  assert.match(buildCitation({ ...zhWork, language: 'en' }, 'gb-t-7714', 'zh'), /, et al\. /)
  // Undetermined language codes fall through to the title.
  assert.match(buildCitation({ ...zhWork, language: 'und' }, 'gb-t-7714', 'en'), /, 等\. /)
  // A work with CJK authors and no title is Chinese, even though the English UI shows "(Untitled)".
  assert.match(buildCitation({ ...zhWork, title: '' }, 'gb-t-7714', 'en'), /^袁训来, 陈哲, 肖书海, 等\. \(Untitled\)/)
  // Without any language signal the UI language decides.
  assert.match(buildCitation(base, 'gb-t-7714', 'zh'), /^佚名\. \(无标题\)/)
  assert.match(buildCitation(base, 'gb-t-7714', 'en'), /^Anonymous\. \(Untitled\)/)
})

test('GB/T 7714: access date uses the local calendar day and the standard [YYYY-MM-DD] form', () => {
  const web = { ...base, type: 'posted-content', title: '出版业信息化迈入快车道', authors: [person('钰', '萧')], year: 2001, url: 'https://example.org/news' }
  assert.equal(buildCitation(web, 'gb-t-7714', 'zh', { accessed, timeZone: 'Asia/Shanghai' }), '萧钰. 出版业信息化迈入快车道[EB/OL]. (2001)[2026-12-02]. https://example.org/news.')
  assert.match(buildCitation(web, 'gb-t-7714', 'en', { accessed, timeZone: 'UTC' }), /\(2001\)\[2026-12-01\]\. /)
  assert.doesNotMatch(buildCitation(web, 'gb-t-7714', 'en'), /cited|引用日期/)
  // Unknown issue dates are omitted instead of printing n.d.
  assert.match(buildCitation({ ...web, year: 0 }, 'gb-t-7714', 'zh', { accessed, timeZone: 'Asia/Shanghai' }), /\[EB\/OL\]\. \[2026-12-02\]\. https/)
  // Default: the process's local day, not the UTC day.
  const now = new Date()
  const local = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
  assert.ok([local, citationDate()].includes(citationDate(now)))
  const script = "import('./lib/format.js').then(m => process.stdout.write(m.citationDate(new Date('2026-12-01T17:30:00Z'))))"
  const beijing = execFileSync(process.execPath, ['-e', script], { cwd: new URL('..', import.meta.url), env: { ...process.env, TZ: 'Asia/Shanghai' }, encoding: 'utf8' })
  assert.equal(beijing, '2026-12-02')
  // Offline, non-online material has no access date.
  assert.equal(buildCitation({ ...web, url: '', type: 'other', publisher: 'Archive' }, 'gb-t-7714', 'zh', { accessed }), '萧钰. 出版业信息化迈入快车道[Z]. Archive, 2001.')
})

test('GB/T 7714: serial numbering, dataset label and no ISBN', () => {
  const noVolume = { ...base, title: '数字图书馆研究', authors: [person('明', '李')], containerTitle: '图书情报工作', year: 2010, issue: '3', page: '12-15' }
  assert.equal(buildCitation(noVolume, 'gb-t-7714'), '李明. 数字图书馆研究[J]. 图书情报工作, 2010(3): 12-15.')
  assert.equal(buildCitation({ ...noVolume, issue: '' }, 'gb-t-7714'), '李明. 数字图书馆研究[J]. 图书情报工作, 2010: 12-15.')
  const dataset = { ...base, type: 'dataset', title: 'Ocean temperature records', authors: [person('Ana', 'Silva')], publisher: 'Zenodo', year: 2023, url: 'https://doi.org/10.5281/zenodo.1' }
  assert.match(buildCitation(dataset, 'gb-t-7714', 'en', { accessed, timeZone: 'UTC' }), /^SILVA A\. Ocean temperature records\[DS\/OL\]\. Zenodo, \(2023\)\[2026-12-01\]\. https:\/\/doi\.org\/10\.5281\/zenodo\.1\.$/)
  const book = { ...base, type: 'book', title: 'Robot Vision', authors: [person('Berthold K. P.', 'Horn')], publisher: 'MIT Press', year: 1986, isbn: '978-0-262-08159-7' }
  assert.equal(buildCitation(book, 'gb-t-7714'), 'HORN B K P. Robot Vision[M]. MIT Press, 1986.')
})

test('APA 7: initials, 20-author rule, title-first without authors, en dash page ranges', () => {
  assert.equal(buildCitation(enWork, 'apa'), 'Myburg, A. A., Grattapaglia, D., Tuskan, G. A., Hellsten, U., Hayes, R. D., Grimwood, J., & Jenkins, J. (2014). The genome of Eucalyptus grandis. Nature, 510, 356–362. https://doi.org/10.1038/nature13308')
  const many = { ...enWork, authors: Array.from({ length: 22 }, (_, i) => person('Ann', 'Author' + i)) }
  assert.match(buildCitation(many, 'apa'), /Author18, A\., \. \. \. Author21, A\. \(2014\)/)
  assert.match(buildCitation({ ...enWork, authors: [person('Jean-Pierre', 'Dupont')] }, 'apa'), /^Dupont, J\.-P\. \(2014\)\. /)
  assert.equal(buildCitation({ ...enWork, authors: [] }, 'apa'), 'The genome of Eucalyptus grandis. (2014). Nature, 510, 356–362. https://doi.org/10.1038/nature13308')
  assert.match(buildCitation({ ...enWork, volume: '', issue: '3' }, 'apa'), /Nature, \(3\), 356–362\./)
  assert.match(buildCitation(zhWork, 'apa'), /^袁训来, 陈哲, 肖书海, & 王伟\. \(2012\)\. /)
})

test('IEEE: two names without serial comma, et al. beyond six, comma before doi, unquoted books', () => {
  const two = { ...enWork, authors: latin(['Ada Lovelace', 'Grace Hopper']) }
  assert.equal(buildCitation(two, 'ieee'), 'A. Lovelace and G. Hopper, "The genome of Eucalyptus grandis," Nature, vol. 510, pp. 356–362, 2014, doi: 10.1038/nature13308.')
  const three = { ...two, authors: latin(['Ada Lovelace', 'Grace Hopper', 'Alan Turing']) }
  assert.match(buildCitation(three, 'ieee'), /^A\. Lovelace, G\. Hopper, and A\. Turing, "/)
  assert.match(buildCitation(enWork, 'ieee'), /^A\. A\. Myburg et al\., "/)
  const book = { ...base, type: 'book', title: 'Robot Vision', authors: latin(['Berthold Horn']), publisher: 'MIT Press', year: 1986 }
  assert.equal(buildCitation(book, 'ieee'), 'B. Horn, Robot Vision. MIT Press, 1986.')
  const paper = { ...base, type: 'proceedings-article', title: 'Fast Indexing', authors: latin(['Wei Li']), containerTitle: 'Proc. SIGIR', year: 2025, page: '7' }
  assert.equal(buildCitation(paper, 'ieee'), 'W. Li, "Fast Indexing," in Proc. SIGIR, 2025, p. 7.')
})

test('MLA 9: title-first without authors, unquoted standalone works, publisher for chapters, final period', () => {
  assert.equal(buildCitation(enWork, 'mla'), 'Myburg, Alexander A, et al. "The genome of Eucalyptus grandis." Nature, vol. 510, 2014, pp. 356-362. https://doi.org/10.1038/nature13308.')
  assert.equal(buildCitation({ ...enWork, authors: [], page: '356', year: 0 }, 'mla'), '"The genome of Eucalyptus grandis." Nature, vol. 510, p. 356. https://doi.org/10.1038/nature13308.')
  const book = { ...base, type: 'book', title: 'Robot Vision', authors: latin(['Berthold Horn']), publisher: 'MIT Press', year: 1986 }
  assert.equal(buildCitation(book, 'mla'), 'Horn, Berthold. Robot Vision. MIT Press, 1986.')
  const chapter = { ...base, type: 'book-chapter', title: 'Spatial Libraries', authors: latin(['Lin Chen']), containerTitle: 'Handbook of Knowledge Tools', publisher: 'Academic Press', year: 2026, page: '45-68' }
  assert.equal(buildCitation(chapter, 'mla'), 'Chen, Lin. "Spatial Libraries." Handbook of Knowledge Tools, Academic Press, 2026, pp. 45-68.')
})

test('Chicago 17 notes: and / serial comma / et al., commas inside quotes, DOI as last element', () => {
  const two = { ...enWork, authors: latin(['Ada Lovelace', 'Grace Hopper']), issue: '7505' }
  assert.equal(buildCitation(two, 'chicago'), 'Ada Lovelace and Grace Hopper, "The genome of Eucalyptus grandis," Nature 510, no. 7505 (2014): 356–362, https://doi.org/10.1038/nature13308.')
  assert.match(buildCitation({ ...two, authors: latin(['Ada Lovelace', 'Grace Hopper', 'Alan Turing']) }, 'chicago'), /^Ada Lovelace, Grace Hopper, and Alan Turing, "/)
  assert.match(buildCitation(enWork, 'chicago'), /^Alexander A Myburg et al\., "/)
  assert.match(buildCitation({ ...enWork, authors: [] }, 'chicago'), /^"The genome of Eucalyptus grandis," Nature/)
  const chapter = { ...base, type: 'book-chapter', title: 'Spatial Libraries', authors: latin(['Lin Chen']), containerTitle: 'Handbook of Knowledge Tools', publisher: 'Academic Press', year: 2026, page: '45-68' }
  assert.equal(buildCitation(chapter, 'chicago'), 'Lin Chen, "Spatial Libraries," in Handbook of Knowledge Tools (Academic Press, 2026), 45–68.')
  const book = { ...base, type: 'book', title: 'Robot Vision', authors: latin(['Berthold Horn']), publisher: 'MIT Press', year: 1986 }
  assert.equal(buildCitation(book, 'chicago'), 'Berthold Horn, Robot Vision (MIT Press, 1986).')
})
