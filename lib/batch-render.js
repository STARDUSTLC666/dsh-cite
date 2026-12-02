/**
 * Compact model-facing text for cite_batch results. The tool's `value` is unchanged;
 * only the rendered text the model reads is condensed:
 * - one compact JSON record per line, so a host that keeps only the head and tail of
 *   a large result still shows whole records;
 * - empty fields ('' / null / [] / {} / year 0) are omitted;
 * - export content and original source text are printed verbatim instead of JSON-escaped;
 * - the library revision is repeated on the last line for expectedRevision.
 *
 * @module dsh-cite/batch-render
 */
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Drop fields that carry no information. Keeps 0 / false except the unknown year. */
export function pruneEmpty(value) {
    if (Array.isArray(value))
        return value.map(item => pruneEmpty(item));
    if (!isRecord(value))
        return value;
    const out = {};
    for (const [k, v] of Object.entries(value)) {
        if (v === undefined || v === null || v === '')
            continue;
        if (k === 'year' && v === 0)
            continue;
        const pruned = pruneEmpty(v);
        if (Array.isArray(pruned) && pruned.length === 0)
            continue;
        if (isRecord(pruned) && Object.keys(pruned).length === 0)
            continue;
        out[k] = pruned;
    }
    return out;
}
const json = (value) => JSON.stringify(pruneEmpty(value)) ?? 'null';
function scalarFacts(value, skip) {
    const facts = [];
    for (const [key, v] of Object.entries(value)) {
        if (skip.has(key) || v === undefined || v === null || v === '')
            continue;
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
            facts.push(key + ' ' + (typeof v === 'string' && /[\s·]/.test(v) ? JSON.stringify(v) : String(v)));
    }
    return facts;
}
function renderExport(action, value) {
    let content = typeof value.content === 'string' ? value.content : '';
    // A backup is pretty-printed JSON for people; the same data compacts losslessly for the model.
    if (typeof value.type === 'string' && value.type.startsWith('application/json')) {
        try {
            content = JSON.stringify(JSON.parse(content));
        }
        catch { /* keep verbatim */ }
    }
    return 'cite_batch ' + action + ' · ' + String(value.filename ?? '') + ' · ' + String(value.type ?? '') + ' · ' + content.length + ' chars\n' + content.replace(/\n$/, '');
}
function renderSources(action, value) {
    const list = Array.isArray(value.sources) ? value.sources.filter(isRecord) : [];
    const sources = list.length > 0 ? list : isRecord(value.source) ? [value.source] : [];
    const lines = ['cite_batch ' + action + ' · ' + sources.length + ' source' + (sources.length === 1 ? '' : 's') + ' · original text verbatim between markers'];
    sources.forEach((source, index) => {
        const { text, ...meta } = source;
        const tag = 'source ' + (index + 1) + '/' + sources.length;
        lines.push('--- ' + tag + ' ' + json(meta));
        lines.push(typeof text === 'string' ? text.replace(/\n$/, '') : '');
        lines.push('--- end ' + tag);
    });
    return lines.join('\n');
}
export function renderBatchResult(args, value) {
    const action = isRecord(args) ? String(args.action ?? args.operation ?? 'result') : 'result';
    if (!isRecord(value))
        return 'cite_batch ' + action + ': ' + json(value);
    if (typeof value.content === 'string' && typeof value.filename === 'string')
        return renderExport(action, value);
    if (action === 'source' || (Array.isArray(value.sources) && value.sources.some(s => isRecord(s) && typeof s.text === 'string')))
        return renderSources(action, value);
    const arrays = Object.entries(value).filter(([, v]) => Array.isArray(v));
    const objects = Object.entries(value).filter(([, v]) => isRecord(v));
    const skip = new Set([...arrays.map(([k]) => k), ...objects.map(([k]) => k)]);
    const facts = scalarFacts(value, skip);
    for (const [key, list] of arrays)
        facts.push(key + ' ' + list.length);
    const lines = ['cite_batch ' + action + (facts.length > 0 ? ' · ' + facts.join(' · ') : '') + ' · empty fields omitted'];
    for (const [key, record] of objects)
        lines.push(key + ': ' + json(record));
    for (const [key, list] of arrays) {
        if (list.length === 0)
            continue;
        // removedIds and similar id lists stay on one line.
        if (list.every(item => typeof item === 'string' || typeof item === 'number')) {
            lines.push(key + ': ' + list.join(', '));
            continue;
        }
        lines.push(key + ':');
        for (const item of list)
            lines.push(json(item));
    }
    if (typeof value.revision === 'number' && lines.length > 2)
        lines.push('revision ' + value.revision);
    return lines.join('\n');
}
