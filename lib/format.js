/**
 * 基本参考文献格式：GB/T 7714-2015 / APA 7 / IEEE / MLA 9 / Chicago 17 note，以及 BibTeX。
 *
 * @module dsh-cite/format
 */
import { doiUrl } from './crossref.js';
export function readStyle(raw) {
    if (raw === undefined || raw === null || raw === '')
        return 'gb-t-7714';
    if (raw === 'gb-t-7714' || raw === 'apa' || raw === 'ieee' || raw === 'mla' || raw === 'chicago')
        return raw;
    throw new Error('style 只支持 gb-t-7714 / apa / ieee / mla / chicago，收到：' + String(raw));
}
// Han (incl. supplementary planes), kana, Hangul, bopomofo, CJK punctuation and full-width forms.
const CJK = /[\u1100-\u11ff\u2e80-\u2fdf\u3000-\u9fff\ua960-\ua97f\uac00-\ud7ff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]|[\ud840-\ud87f][\udc00-\udfff]/;
const hasCjk = (value) => CJK.test(value);
const isCjkName = (author) => hasCjk(author.family) || hasCjk(author.given);
/** 姓在前；中日韩文字姓名之间不加空格（张三），其他文字以空格分隔。 */
function familyFirst(author) {
    if (author.name !== '')
        return author.name;
    if (author.family !== '' && author.given !== '')
        return author.family + (isCjkName(author) ? '' : ' ') + author.given;
    return author.family !== '' ? author.family : author.given;
}
/** 名在前（Ada Lovelace）；中日韩文字姓名仍按姓在前书写（张三）。 */
function givenFirst(author) {
    if (author.name !== '')
        return author.name;
    if (author.family !== '' && author.given !== '')
        return isCjkName(author) ? author.family + author.given : author.given + ' ' + author.family;
    return author.family !== '' ? author.family : author.given;
}
/**
 * 名的首字母；连字符名保留连字符（Jean-Pierre → J.-P.）。
 * dotted=false 时用于 GB/T 7714：省略缩写点（J-P、A M）。
 */
function initials(given, dotted) {
    const dot = dotted ? '.' : '';
    return given
        .split(/\s+|\.(?!-)\s*/)
        .filter(part => part !== '')
        .map(part => part.split('-').filter(piece => piece !== '').map(piece => [...piece][0].toUpperCase() + dot).join('-'))
        .filter(part => part !== '')
        .join(' ');
}
/** 被引文献的语言：先看元数据 language，再看题名、作者用字；都没有时回退到界面语言。 */
function documentIsCjk(work, fallback) {
    const language = (work.language ?? '').trim().toLowerCase();
    // und / mul / zxx: undetermined, multiple or no linguistic content.
    if (language !== '' && !/^(?:und|mul|zxx|mis)(?![a-z])/.test(language)) {
        if (hasCjk(language) || /^(?:zh|chi|zho|chinese|cmn|yue|ja|jpn|japanese|ko|kor|korean)(?![a-z])/.test(language))
            return true;
        if (/^[a-z]{2,3}(?:[-_][a-z0-9]+)*$/.test(language) || /^[a-z]+$/.test(language))
            return false;
    }
    if (work.title.trim() !== '')
        return hasCjk(work.title);
    const names = work.authors.map(author => author.name + author.family + author.given).join('');
    if (names !== '')
        return hasCjk(names);
    return fallback !== 'en';
}
function gbtName(author) {
    // Literal names (institutions) are transcribed as given.
    if (author.name !== '')
        return author.name;
    if (isCjkName(author))
        return familyFirst(author);
    // GB/T 7714-2015 8.1.1: Western surname first, initials without dots (EINSTEIN A).
    const family = author.family.toLocaleUpperCase('en-US');
    const given = author.given !== '' ? initials(author.given, false) : '';
    if (family !== '' && given !== '')
        return family + ' ' + given;
    return family !== '' ? family : author.given;
}
function gbtAuthors(authors, cjk) {
    if (authors.length === 0)
        return cjk ? '佚名' : 'Anonymous';
    const names = authors.map(gbtName);
    return names.length <= 3 ? names.join(', ') : names.slice(0, 3).join(', ') + (cjk ? ', 等' : ', et al.');
}
function apaName(author) {
    if (author.name !== '' || isCjkName(author))
        return familyFirst(author);
    const family = author.family !== '' ? author.family : author.given;
    const initialsText = author.family !== '' && author.given !== '' ? initials(author.given, true) : '';
    return initialsText !== '' ? family + ', ' + initialsText : family;
}
function apaAuthors(authors) {
    const names = authors.map(apaName);
    if (names.length === 1)
        return names[0];
    if (names.length === 2)
        return names[0] + ', & ' + names[1];
    if (names.length <= 20)
        return names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1];
    return names.slice(0, 19).join(', ') + ', . . . ' + names[names.length - 1];
}
function mlaName(author, first) {
    // Literal names (including institutions) are not personal names to invert.
    if (author.name !== '' || isCjkName(author))
        return familyFirst(author);
    if (author.family !== '' && author.given !== '')
        return first
            ? author.family + ', ' + author.given
            : author.given + ' ' + author.family;
    return author.family || author.given;
}
function mlaAuthors(authors) {
    if (authors.length === 1)
        return mlaName(authors[0], true);
    if (authors.length === 2)
        return mlaName(authors[0], true) + ', and ' + mlaName(authors[1], false);
    return mlaName(authors[0], true) + ', et al.';
}
/** 英文名单：A and B；A, B, and C。 */
function serialList(names) {
    if (names.length <= 1)
        return names[0] ?? '';
    if (names.length === 2)
        return names[0] + ' and ' + names[1];
    return names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
}
function chicagoAuthors(authors) {
    // Chicago 17 14.76: notes list up to three authors; four or more use et al.
    if (authors.length <= 3)
        return serialList(authors.map(givenFirst));
    return givenFirst(authors[0]) + ' et al.';
}
function ieeeName(author) {
    if (author.name !== '' || isCjkName(author))
        return familyFirst(author);
    const givenInitials = author.given !== '' ? initials(author.given, true) : '';
    if (givenInitials !== '' && author.family !== '')
        return givenInitials + ' ' + author.family;
    return author.family || author.given;
}
function ieeeAuthors(authors) {
    if (authors.length === 0)
        return '';
    // IEEE Reference Guide: list up to six names; more than six use the first author and et al.
    if (authors.length > 6)
        return ieeeName(authors[0]) + ' et al.';
    return serialList(authors.map(ieeeName));
}
const TYPE_ALIASES = {
    'article-journal': 'journal-article',
    article: 'journal-article',
    'paper-conference': 'proceedings-article',
    chapter: 'book-chapter',
    thesis: 'dissertation',
    manuscript: 'posted-content',
    webpage: 'posted-content',
};
function canonicalType(type) {
    const cleaned = type.trim();
    if (cleaned === '')
        return 'other';
    return TYPE_ALIASES[cleaned] ?? cleaned;
}
const BOOK_TYPES = new Set(['book', 'monograph', 'edited-book']);
/** Works whose title is a standalone publication (italic in MLA / IEEE / Chicago, never quoted). */
const STANDALONE_TYPES = new Set(['book', 'monograph', 'edited-book', 'proceedings', 'dissertation', 'report', 'standard', 'patent', 'dataset']);
function gbtTypeLabel(type, work) {
    switch (type) {
        case 'journal-article': return '[J]';
        case 'book':
        case 'monograph':
        case 'edited-book':
        case 'book-chapter': return '[M]';
        case 'proceedings-article':
        case 'proceedings': return '[C]';
        case 'dissertation': return '[D]';
        case 'report': return '[R]';
        case 'standard': return '[S]';
        case 'patent': return '[P]';
        // GB/T 7714-2015 Table B.1: dataset = DS; online carriers add /OL.
        case 'dataset': return work.url !== '' ? '[DS/OL]' : '[DS]';
        default: return work.url !== '' ? '[EB/OL]' : '[Z]';
    }
}
function yearText(work) {
    return work.year > 0 ? String(work.year) : 'n.d.';
}
const RANGE = /^\s*([A-Za-z]{0,3}\d+[A-Za-z]{0,3})\s*(?:-+|[‐-―−])\s*([A-Za-z]{0,3}\d+[A-Za-z]{0,3})\s*$/;
/** APA / IEEE / Chicago 页码范围用 en dash；无法识别的页码原样保留。 */
function enDashPages(page) {
    const match = RANGE.exec(page);
    return match ? match[1] + '–' + match[2] : page;
}
function isPageRange(page) {
    return RANGE.test(page) || /[,–—-]/.test(page);
}
/** p. 5 / pp. 1–9 */
function pageLabel(page, dash) {
    return (isPageRange(page) ? 'pp. ' : 'p. ') + (dash ? enDashPages(page) : page);
}
function cleanupTitle(title) {
    return title.replace(/\s+/g, ' ').trim();
}
function titleOf(work) {
    const cleaned = cleanupTitle(work.title);
    return cleaned !== '' ? cleaned : '(无标题)';
}
/** 以 . 结尾的元素（et al. / J. R.）不再重复句点。 */
function sentence(text) {
    return /[.?!。？！]$/.test(text) ? text : text + '.';
}
/** YYYY-MM-DD in the local (or given) time zone, never the UTC date. */
export function citationDate(date = new Date(), timeZone) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', calendar: 'gregory', numberingSystem: 'latn' }).formatToParts(date);
    const part = (type) => parts.find(item => item.type === type)?.value ?? '';
    return part('year').padStart(4, '0') + '-' + part('month') + '-' + part('day');
}
/** GB/T 7714-2015 年、卷(期): 页码；无卷号时为 年(期)，只有页码时为 年: 页码。 */
function gbtSerialTail(work) {
    let text = yearText(work);
    if (work.volume !== '')
        text += ', ' + work.volume;
    if (work.issue !== '')
        text += '(' + work.issue + ')';
    if (work.page !== '')
        text += ': ' + work.page;
    return text;
}
/** 出版者, 出版年: 页码（数据模型没有出版地字段，因此不输出出版地）。 */
function gbtImprint(publisher, work, withPages) {
    let text = (publisher !== '' ? publisher + ', ' : '') + yearText(work);
    if (withPages && work.page !== '')
        text += ': ' + work.page;
    return text;
}
/** 生成基本 GB/T 7714-2015 参考文献条目。 */
function buildGbt(work, cjk, options) {
    const type = canonicalType(work.type);
    const authors = gbtAuthors(work.authors, cjk);
    const lead = sentence(authors) + ' ' + titleOf(work);
    const label = gbtTypeLabel(type, work);
    if (type === 'journal-article') {
        const tail = (work.containerTitle !== '' ? work.containerTitle + ', ' : '') + gbtSerialTail(work);
        return lead + label + '. ' + tail + '.';
    }
    if (type === 'book-chapter' || type === 'proceedings-article') {
        const container = work.containerTitle !== '' ? '//' + work.containerTitle : '';
        return lead + label + container + '. ' + gbtImprint(work.publisher, work, true) + '.';
    }
    if (BOOK_TYPES.has(type))
        return lead + label + '. ' + gbtImprint(work.publisher, work, false) + '.';
    if (type === 'proceedings' || type === 'dissertation' || type === 'report' || type === 'standard' || type === 'patent') {
        return lead + label + '. ' + gbtImprint(work.publisher !== '' ? work.publisher : work.containerTitle, work, true) + '.';
    }
    if (work.url === '') {
        // Not an online resource: no access date (GB/T 7714-2015 8.8).
        const imprint = work.publisher !== '' ? work.publisher : work.containerTitle;
        return lead + label + '. ' + gbtImprint(imprint, work, false) + '.';
    }
    // Electronic resource: (更新或修改日期)[引用日期]. 获取和访问路径.
    const issued = work.year > 0 ? '(' + work.year + ')' : '';
    const accessed = '[' + citationDate(options.accessed, options.timeZone) + ']';
    const imprint = work.publisher !== '' ? work.publisher + ', ' : '';
    return lead + label + '. ' + imprint + issued + accessed + '. ' + work.url + '.';
}
function apaLink(work) {
    const link = work.doi !== '' ? doiUrl(work.doi) : work.url;
    return link !== '' ? ' ' + link : '';
}
/** 生成基本 APA 7 参考文献条目。 */
function buildApa(work) {
    const type = canonicalType(work.type);
    const title = titleOf(work);
    const year = yearText(work);
    // APA 7 9.12: without an author, the title moves to the author position.
    const head = work.authors.length > 0
        ? sentence(apaAuthors(work.authors)) + ' (' + year + '). ' + sentence(title)
        : sentence(title) + ' (' + year + ').';
    const linkTail = apaLink(work);
    if (type === 'journal-article' && work.containerTitle !== '') {
        let text = head + ' ' + work.containerTitle;
        if (work.volume !== '')
            text += ', ' + work.volume;
        // Journals without volume numbers keep the issue in parentheses: Journal, (3), 12–15.
        if (work.issue !== '')
            text += (work.volume !== '' ? '' : ', ') + '(' + work.issue + ')';
        if (work.page !== '')
            text += ', ' + enDashPages(work.page);
        return text + '.' + linkTail;
    }
    if ((type === 'proceedings-article' || type === 'book-chapter') && work.containerTitle !== '') {
        let text = head + ' In ' + work.containerTitle;
        if (work.page !== '')
            text += ' (' + pageLabel(work.page, true) + ')';
        text += '.';
        if (work.publisher !== '')
            text += ' ' + sentence(work.publisher);
        return text + linkTail;
    }
    if (BOOK_TYPES.has(type))
        return head + (work.publisher !== '' ? ' ' + sentence(work.publisher) : '') + linkTail;
    let text = head;
    if (work.containerTitle !== '')
        text += ' ' + sentence(work.containerTitle);
    else if (work.publisher !== '')
        text += ' ' + sentence(work.publisher);
    return text + linkTail;
}
function doiLink(work) {
    return work.doi !== '' ? doiUrl(work.doi) : work.url;
}
/** 生成基本 MLA 9 参考文献条目。 */
function buildMla(work) {
    const type = canonicalType(work.type);
    const title = titleOf(work);
    // MLA 9: standalone works are italicized (plain text: unquoted); parts of a whole are quoted.
    const titlePart = STANDALONE_TYPES.has(type) ? sentence(title) : '"' + sentence(title) + '"';
    // MLA 9 5.21: a work without an author begins with its title.
    const parts = [];
    if (work.containerTitle !== '')
        parts.push(work.containerTitle);
    if (work.volume !== '')
        parts.push('vol. ' + work.volume);
    if (work.issue !== '')
        parts.push('no. ' + work.issue);
    // Journals omit the publisher; books, chapters and proceedings name it.
    if (work.publisher !== '' && (work.containerTitle === '' || type !== 'journal-article' && type !== 'posted-content'))
        parts.push(work.publisher);
    // MLA omits unknown dates rather than writing n.d.
    if (work.year > 0)
        parts.push(String(work.year));
    if (work.page !== '')
        parts.push(pageLabel(work.page, false));
    let text = work.authors.length > 0 ? sentence(mlaAuthors(work.authors)) + ' ' + titlePart : titlePart;
    if (parts.length > 0)
        text += ' ' + parts.join(', ') + '.';
    const link = doiLink(work);
    if (link !== '')
        text += ' ' + link + '.';
    return text;
}
/** 生成 Chicago 17（note 格式）引用。 */
function buildChicago(work) {
    const type = canonicalType(work.type);
    const title = titleOf(work);
    const standalone = STANDALONE_TYPES.has(type);
    const lead = work.authors.length > 0 ? chicagoAuthors(work.authors) + ', ' : '';
    let text;
    if (standalone) {
        // Book-like: Title (Publisher, Year), pages. Chicago 14.224 quotes thesis titles.
        const facts = (work.publisher !== '' ? work.publisher : work.containerTitle);
        text = lead + (type === 'dissertation' ? '"' + title + '"' : title) + ' (' + (facts !== '' ? facts + ', ' : '') + yearText(work) + ')';
        if (work.page !== '')
            text += ', ' + enDashPages(work.page);
    }
    else if (type === 'book-chapter' || type === 'proceedings-article') {
        // Chapter: "Title," in Book (Publisher, Year), pages.
        text = lead + '"' + title + ',"';
        if (work.containerTitle !== '')
            text += ' in ' + work.containerTitle;
        text += ' (' + (work.publisher !== '' ? work.publisher + ', ' : '') + yearText(work) + ')';
        if (work.page !== '')
            text += ', ' + enDashPages(work.page);
    }
    else {
        // Journal: "Title," Journal Volume, no. Issue (Year): pages.
        const container = work.containerTitle !== '' ? work.containerTitle : work.publisher;
        text = lead + '"' + title + (container !== '' ? ',"' : '"');
        if (container !== '')
            text += ' ' + container;
        if (work.volume !== '')
            text += ' ' + work.volume;
        if (work.issue !== '')
            text += ', no. ' + work.issue;
        text += ' (' + yearText(work) + ')';
        if (work.page !== '')
            text += ': ' + enDashPages(work.page);
    }
    const link = doiLink(work);
    if (link !== '')
        text += ', ' + link;
    return sentence(text);
}
/** 生成基本 IEEE 参考文献条目。 */
function buildIeee(work) {
    const type = canonicalType(work.type);
    const authors = ieeeAuthors(work.authors);
    const title = titleOf(work);
    const year = work.year > 0 ? String(work.year) : '';
    const pages = work.page !== '' ? pageLabel(work.page, true) : '';
    const lead = authors !== '' ? authors + ', ' : '';
    let text;
    if (BOOK_TYPES.has(type)) {
        // B. Klaus and P. Horn, Robot Vision. Publisher, 1986.
        text = lead + sentence(title) + ' ' + [work.publisher, year].filter(Boolean).join(', ');
    }
    else if (type === 'book-chapter') {
        // "Chapter," in Book. Publisher, year, pp. x–y.
        text = lead + '"' + title + ',"' + (work.containerTitle !== '' ? ' in ' + work.containerTitle + '.' : '');
        const tail = [work.publisher, year, pages].filter(Boolean).join(', ');
        if (tail !== '')
            text += ' ' + tail;
    }
    else {
        const parts = [];
        if (work.containerTitle !== '')
            parts.push(type === 'proceedings-article' ? 'in ' + work.containerTitle : work.containerTitle);
        else if (work.publisher !== '')
            parts.push(work.publisher);
        if (type === 'proceedings-article') {
            // Conference papers: year before pages.
            if (year !== '')
                parts.push(year);
            if (pages !== '')
                parts.push(pages);
        }
        else {
            if (work.volume !== '')
                parts.push('vol. ' + work.volume);
            if (work.issue !== '')
                parts.push('no. ' + work.issue);
            if (pages !== '')
                parts.push(pages);
            if (year !== '')
                parts.push(year);
        }
        text = lead + '"' + title + (parts.length > 0 ? ',"' : '"') + (parts.length > 0 ? ' ' + parts.join(', ') : '');
    }
    text = text.replace(/[,\s]+$/, '');
    if (work.doi !== '')
        return text + ', doi: ' + work.doi + '.';
    text = sentence(text);
    if (work.url !== '')
        text += ' [Online]. Available: ' + work.url;
    return text;
}
/** 按样式生成引文。lang 只决定缺失数据的占位词；「等 / et al.」按被引文献的语言选择。 */
export function buildCitation(work, style, lang = 'zh', options = {}) {
    const placeholderLang = lang === 'en' ? 'en' : 'zh';
    // Decide the document language before any UI placeholder is substituted.
    const cjk = documentIsCjk(work, placeholderLang);
    if (cleanupTitle(work.title) === '' && placeholderLang === 'en')
        work = { ...work, title: '(Untitled)' };
    switch (style) {
        case 'gb-t-7714': return buildGbt(work, cjk, options);
        case 'apa': return buildApa(work);
        case 'ieee': return buildIeee(work);
        case 'mla': return buildMla(work);
        case 'chicago': return buildChicago(work);
    }
}
function escapeLatex(value) {
    return value.replace(/[\\{}&%$#_~^]/g, (ch) => {
        switch (ch) {
            case '\\': return '\\textbackslash{}';
            case '{': return '\\{';
            case '}': return '\\}';
            case '&': return '\\&';
            case '%': return '\\%';
            case '$': return '\\$';
            case '#': return '\\#';
            case '_': return '\\_';
            case '~': return '\\textasciitilde{}';
            case '^': return '\\textasciicircum{}';
            default: return ch;
        }
    });
}
/** BibTeX 引用键只允许安全字符，空格/逗号/花括号等替换为下划线。 */
function sanitizeBibtexKey(value) {
    const cleaned = value.replace(/[^A-Za-z0-9_.:\/-]+/g, '_').replace(/^_+|_+$/g, '');
    return cleaned === '' ? 'work' : cleaned;
}
function bibtexType(work) {
    switch (canonicalType(work.type)) {
        case 'journal-article': return 'article';
        case 'book':
        case 'monograph':
        case 'edited-book': return 'book';
        case 'book-chapter': return 'incollection';
        case 'proceedings-article': return 'inproceedings';
        case 'proceedings': return 'proceedings';
        case 'dissertation': return 'phdthesis';
        case 'report': return 'techreport';
        default: return 'misc';
    }
}
/** 生成 BibTeX 条目。 */
export function buildBibtex(work, key) {
    const first = work.authors[0];
    const firstWord = titleOf(work).split(/[^\p{L}\p{N}]+/u).find((part) => part !== '') ?? 'work';
    const baseKey = key !== undefined && key.trim() !== '' ? sanitizeBibtexKey(key.trim()) : sanitizeBibtexKey(((first?.family || first?.name || 'author') + yearText(work) + firstWord).toLowerCase());
    const type = bibtexType(work);
    const fields = [];
    const authors = work.authors.map((author) => {
        // BibTeX interprets an unpunctuated personal name as First Last.
        // Preserve the provider's family/given boundary, including compound surnames.
        if (author.name !== '')
            return '{' + escapeLatex(author.name) + '}';
        if (author.family !== '' && author.given !== '')
            return escapeLatex(author.family) + ', ' + escapeLatex(author.given);
        return '{' + escapeLatex(author.family || author.given) + '}';
    }).join(' and ');
    if (authors !== '')
        fields.push('  author={' + authors + '}');
    fields.push('  title={' + escapeLatex(titleOf(work)) + '}');
    if (work.containerTitle !== '')
        fields.push(type === 'article' ? '  journal={' + escapeLatex(work.containerTitle) + '}' : '  booktitle={' + escapeLatex(work.containerTitle) + '}');
    if (work.year > 0)
        fields.push('  year={' + work.year + '}');
    if (work.volume !== '')
        fields.push('  volume={' + escapeLatex(work.volume) + '}');
    if (work.issue !== '')
        fields.push('  number={' + escapeLatex(work.issue) + '}');
    if (work.page !== '')
        fields.push('  pages={' + escapeLatex(work.page) + '}');
    if (work.publisher !== '')
        fields.push('  publisher={' + escapeLatex(work.publisher) + '}');
    if (work.isbn !== '')
        fields.push('  isbn={' + escapeLatex(work.isbn) + '}');
    if (work.doi !== '')
        fields.push('  doi={' + work.doi + '}');
    // BibTeX/biblatex URL fields are verbatim, unlike titles and personal names.
    if (work.url !== '')
        fields.push('  url={' + work.url.replaceAll('{', '%7B').replaceAll('}', '%7D') + '}');
    return '@' + type + '{' + baseKey + ',\n' + fields.join(',\n') + '\n}';
}
