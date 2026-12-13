# dsh-cite usage guide

[Overview](../README.en.md) · [Changelog](../CHANGELOG.md) · [Validation](VALIDATION.md)

## Identifier fidelity

BibTeX import/export retains URLs and DOIs. Mathematical comparisons are not treated as arbitrary HTML. Known Crossref JATS formatting is handled separately from raw identifiers.

## Current improvements

DOIs with balanced parentheses can be queried directly. Transport or parsing timeouts are explicit, and cancellation stops waiting. Offline library import and external Crossref lookup are verified separately.

## Citation workbench

1. Open **Reference library** from the sidebar or **Settings → Cite**. Wide panels start in Constellation and narrow panels in List. Switch views in the header. Saving an import opens List with the new references checked.
2. Open **Import** to paste DOIs, paste BibTeX, upload or **drag-and-drop a `.bib` file**, or click **Fill sample BibTeX / DOI**. Choose **Local preview** to review duplicates and missing fields offline (with **Select all valid / Deselect all**), then **Save selected**. Uploading does not modify the original file.
3. On the **Spatial Citation Constellation**, drag any orbital node freely, wheel-zoom, or click `◎` to center the active paper while curved SVG filaments track shared authors, venues, eras (±2y), and status clusters (density-capped deterministically for large libraries up to 500 entries). Use the top-left **Floating Control Capsule** to switch citation styles (`GB/T 7714`, `APA`, `IEEE`, `MLA`, `Chicago`), highlight and auto-center search matches, or filter by metadata status.
4. Click any node to spotlight its `✦` neighborhood, then use the bottom-right **Floating Zettelkasten Card** for 1-click **Copy citation**, **Copy BibTeX**, **Enrich from Crossref** (fills empty fields only and surfaces conflicts), **Edit metadata** (atomic revision-checked updates with ISBN/language, strict year validation, draft-preserving 409 refresh, and duplicate-DOI guards), **Raw source**, or **Remove**. Switch to **List** view for multi-select batch actions, sorting, and 1-click per-field **Use** conflict resolution.
5. Open titles for details. Check the boxes to choose exports. **Select visible** keeps previous selections, up to 100 entries. The footer counts selections outside the current list. Use **Export selected** or **Export** to review the titles, check for missing fields and copy or download text or BibTeX. Choose **Entire library** for all entries. Full JSON backups always contain all references and original inputs.

The UI follows DSH's Chinese / English preference. Bibliographic content stays in its original language and shares one library. The five built-in styles (`GB/T 7714`, `APA`, `IEEE`, `MLA`, `Chicago`) are basic templates; check institution, journal and document-type requirements separately.

Limits: 256 KiB / 100 entries per batch, 500 saved entries, five seconds for local parsing. Data lives in `DSH_HOME/data/dsh-cite/library.json`. Revision checks prevent stale previews from overwriting concurrent edits. On a conflict, retain input, refresh and preview again. Invalid library files are preserved rather than silently reset.

Local BibTeX parsing uses Citation.js, including macros, nested braces, literal institutional authors and compound surnames. The workbench maps common fields. Unmapped custom fields remain in the backup's original source text; generated BibTeX is not a verbatim round trip. JSON backups currently provide inspection and preservation, without a one-click restore UI.

## Tools

| Tool | Purpose | Key parameters |
| :-- | :-- | :-- |
| `cite_lookup` | Look up metadata by DOI or bibliographic query | `doi` or `query`; `limit` 1-10, default 5 |
| `cite_format` | Generate a basic formatted citation | `doi`; `style`: gb-t-7714 / apa / ieee / mla / chicago |
| `cite_bibtex` | Generate a BibTeX entry | `doi`; `key` optional |
| `cite_check` | Extract DOIs from text and validate them | `text`; `maxChecks` 1-50, default 10 |
| `cite_health` | Self-check: probe Crossref connectivity and report latency | none |
| `cite_batch` | Local library shared with the settings page | `action` (or `operation`): list / source / preview / import / enrich / update / remove / job / cancel / export |

`preview` accepts `kind: doi / bibtex`, `text` and optional `label`, returning a preview ID and zero-based row indices. `import` accepts that `preview` and a `selection` array. `source` fetches raw import text on demand by `id`/`sourceId` or `ids`. `enrich` accepts saved entry `ids` and the current `revision`, returning a job ID; use `job` / `cancel` to inspect or cancel it. `update` atomically edits entry metadata (`id`, `work`, optional `bibKey`/`citekey`) with `expectedRevision` conflict protection, automatically pruning resolved Crossref conflicts and clearing stale Crossref status when the DOI changes. `remove` deletes entries atomically by `id`, unique `citekey`, or `ids` with `expectedRevision` conflict protection. `export` accepts `kind: bibtex / references / backup`, optional `style` / `lang`, and optional entry `ids`; full backups cannot be scoped to a selection.

The text the model reads from `cite_batch` is compact: one JSON record per line, empty fields omitted, export content and original sources verbatim, and the revision repeated on the last line. The returned `value` keeps its shape.

GB/T 7714 writes CJK names without an inner space (张三) and Western names as `SMITH J`. `等` / `et al.` and `佚名` / `Anonymous` follow the cited work's language (metadata `language`, then the script of the title and authors), not the UI language. Access dates use the local calendar day as `[YYYY-MM-DD]`. The data model has no place-of-publication field, so book-like entries omit it.

## Network and data

Import, deduplication, formatting and backups work offline. Explicit enrichment sends selected DOIs to Crossref. Successful Crossref lookups are cached in the plugin process for 10 minutes (up to 256 DOIs) and shared by `cite_lookup`, `cite_format`, `cite_bibtex`, `cite_check` and workbench enrichment; concurrent lookups of one DOI share a single request. HTTP 429 / 500 / 502 / 503 / 504 responses are retried up to twice, honoring `Retry-After` (otherwise 300 ms, then 600 ms), within `timeoutMs`. Existing lookup, search and health tools also contact Crossref. The plugin does not upload BibTeX files, original source text or the entire library. No separate API key is needed.

No VPN or proxy is required by the plugin. Online queries depend on whether your network can reach Crossref; failures preserve saved data and can be retried later. The plugin and its new Citation.js / proper-lockfile dependencies are MIT licensed.

## Install

```bash
dsh plugin --profile web add dsh-cite
```

## Uninstall

```bash
dsh plugin --profile web remove dsh-cite
```

Then restart the web service. To clean up fully, also remove the plugin entry from your profile `cordis.patch.yml` if you overrode it.

## Configuration

```yaml
- id: cite
  name: 'dsh-cite'
  config:
    timeoutMs: 15000      # Crossref request timeout in ms (default 15000; or DSH_CITE_TIMEOUT_MS)
    # userAgent: ''       # Custom User-Agent (contact email recommended; or DSH_CITE_USER_AGENT)
    hideWorkbench: false  # Set to true to hide the sidebar Reference library entry (keeps Settings & tools)
```

## License

MIT (see [LICENSE](../LICENSE))
