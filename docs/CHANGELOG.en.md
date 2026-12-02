# Historical release notes

[Current changelog](../CHANGELOG.md) · [Overview](../README.en.md)

These English notes preserve the earlier translations. The main changelog contains the consolidated version history.

## 0.14.0 (2026-12-02)

- **Citation formats checked against GB/T 7714-2015, APA 7, IEEE, MLA 9 and Chicago 17**:
  - GB/T 7714: CJK names no longer get an inner space (张三, not 张 三). Western names follow the standard's `SMITH J` / `PEEBLES P Z` form; hyphenated given names become `J-P`. `等` / `et al.` and `佚名` / `Anonymous` now follow the cited work's language: metadata `language` first, then the script of the title, then of the author names, and only then the UI language.
  - GB/T 7714: access dates use the local calendar day, so early-morning Beijing time no longer produces the previous day. They are written as `(2001)[2026-12-02]` without a "引用日期 / cited" label, and only for online resources. Journals without a volume read `2010(3): 12-15`, page-only entries `2010: 12-15`. Datasets use `[DS]` / `[DS/OL]`. Books no longer append an ISBN, which is not a GB/T 7714 element.
  - APA 7: without authors, the title moves to the author position; hyphenated given names become `J.-P.`; page ranges use an en dash; issue-only journals read `Journal, (3), 12–15`.
  - IEEE: two authors read "A and B", three or more use a serial comma; DOIs read `…, 2024, doi: 10.xxxx/xxx.`; book titles are not quoted; conference papers and chapters give the year before the pages; single pages use `p. 5`.
  - MLA 9: entries without authors start with the title; standalone works are not quoted; chapters and conference papers name the publisher; unknown years are omitted instead of `n.d.`; single pages use `p.`; the DOI or URL ends with a period.
  - Chicago 17 notes: "and" for two authors, a serial comma for three, `et al.` for four or more; commas inside quotation marks; the DOI is the last element after a comma and the note ends with a period; chapters read `in Book (Publisher, Year)`, books `Title (Publisher, Year)`, thesis titles are quoted; entries without authors start with the title.
  - `buildCitation` accepts an optional fourth argument `{ accessed, timeZone }`, and `citationDate()` is exported. The `lang` argument of `cite_format` now only selects placeholders for missing data. The data model has no place-of-publication field, so book-like entries still omit it.
- **Crossref cache, request coalescing and rate-limit retries**:
  - New `CrossrefCache`: successful lookups are kept in the plugin process for 10 minutes (LRU, up to 256 DOIs, case-insensitive) and shared by `cite_lookup`, `cite_format`, `cite_bibtex`, `cite_check` and workbench enrichment. `lookup → format → bibtex` now makes one request instead of three, and bibliographic search results seed the cache. Failures are not cached.
  - Concurrent lookups of one DOI share a single request. A caller that cancels only detaches itself; the shared request is aborted, and its connection released, when the last waiter leaves.
  - HTTP 429 / 500 / 502 / 503 / 504 responses are retried up to twice, honoring `Retry-After` in seconds or as an HTTP date (otherwise 300 ms, then 600 ms). All attempts share the `timeoutMs` deadline; a wait longer than the remaining time reports the real status at once. Every failed response body is released.
- **Library snapshot cache**: after validation, `library.json` is cached by dev / ino / size / mtime. While the file is unchanged, `list`, `export`, `preview`, `source` and `enrich` skip the full re-read and re-validation. Writes by other processes or windows, including same-size in-place edits, are detected on the next read and validated again; this process's own writes update the cache directly. On a 500-entry, 8 MiB library, `list()` drops from 33 ms to 5.6 ms and `export(references)` from 33 ms to 3.2 ms. `CitationStore.read()` still returns a mutable copy by default; `read({ shared: true })` returns the read-only snapshot.
- **Compact `cite_batch` output**: the text the model reads changes from `JSON.stringify(value, null, 2)` to one compact JSON record per line, with empty fields omitted, export content and original sources printed verbatim (no JSON escaping, and `source` no longer prints the text twice), and the revision repeated on the last line, so a host that keeps only the head and tail still shows whole records. The returned `value` is unchanged. On a 60-entry test library, rendered `list` output is about 51% smaller, `preview` 59%, `source` 50% and a full backup 42%.
- **Smaller client bundle**: the build compacts the inline CSS and workbench script equivalently, removing only comments and insignificant whitespace, without editing the shared templates; the CSS literal uses single quotes, so double quotes need no escaping. `lib/client.js` shrinks from 524,022 to 425,509 bytes (−18.8%), the inline CSS from about 165 KiB to 126 KiB. The build compares the ASTs before and after compaction and refuses to write a different program; the shared dsh-updates wrapper is left as is.
- Tests grow from 88 to 116.

## 0.4.2 (2026-10-05)

- Preserve balanced parentheses inside DOIs while removing surrounding prose punctuation. Crossref response parsing respects cancellation and timeouts.

## 0.4.1 (2026-10-03)

Fixes re-importing exported BibTeX containing publisher lists. Publisher names and original sources remain intact. All 41 Windows tests and re-importing the actual browser download pass.

## 0.4.0 (2026-10-03)

Adds a Chinese / English citation workbench and `cite_batch` for offline DOI / BibTeX preview, selective import, duplicate review, search and basic citation exports. Explicit Crossref enrichment fills empty fields, retains local differences and supports progress, cancellation and retry. Original input is preserved in full backups; revision checks protect concurrent changes. The existing five tools remain available.

Official RC2 / alpha SDK checks, Windows tests and visible browser flows pass. Native desktop interaction with this new workbench remains unverified; see the [validation record](VALIDATION.md).

## 0.3.4 (2026-09-27)

Preserves given/family name boundaries and compound surnames in BibTeX. Corporate authors are protected with braces instead of being parsed as personal names.

Validation host: Harness `0.2.0-rc.1` built from official sources (commit `407e65c8`) with Node `24.16.0` on 2026-09-28. All 25 plugin tests pass in an isolated environment; all 18 plugins mount together in one host registering 5 tools, with tool schemas and health-check contracts passing. No live ports or external services were exercised in this round.
