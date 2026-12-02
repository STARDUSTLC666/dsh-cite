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
/** Drop fields that carry no information. Keeps 0 / false except the unknown year. */
export declare function pruneEmpty(value: unknown): unknown;
export declare function renderBatchResult(args: unknown, value: unknown): string;
