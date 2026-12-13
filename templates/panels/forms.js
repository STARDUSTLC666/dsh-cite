const CITE_SAMPLE_DOI = '10.1038/nature14539\n10.1145/3368089.3409749';
const CITE_SAMPLE_BIBTEX = [
  '@article{lecun2015deep,',
  '  title={Deep learning},',
  '  author={LeCun, Yann and Bengio, Yoshua and Hinton, Geoffrey},',
  '  journal={Nature},',
  '  volume={521},',
  '  number={7553},',
  '  pages={436--444},',
  '  year={2015},',
  '  doi={10.1038/nature14539}',
  '}',
  '',
  '@inproceedings{vaswani2017attention,',
  '  title={Attention Is All You Need},',
  '  author={Vaswani, Ashish and Shazeer, Noam and Parmar, Niki},',
  '  booktitle={Advances in Neural Information Processing Systems},',
  '  year={2017}',
  '}',
].join('\n');

function CiteImport({
  t, locked, kind, text, label, preview, chosen, dirty, conflict,
  changeImport, upload, onUploadFile, onPreview, onChoose, onRetry, onSave, onBack,
}) {
  const id = typeof React.useId === 'function' ? React.useId() : 'cite-import';
  const file = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const review = useRef(null);
  useEffect(() => {
    if (preview?.id) review.current?.scrollIntoView?.({ block: 'nearest' });
  }, [preview?.id]);
  const inputLabel = t('DOI / BibTeX 输入', 'DOI / BibTeX input');
  const noInput = !text.trim();
  const chosenRows = new Set(chosen);
  const selectableIndices = preview
    ? preview.rows.filter(row => !row.error && !row.duplicate).map(row => row.index)
    : [];
  const duplicateCount = preview?.rows.filter(row => row.duplicate).length || 0;
  const invalidCount = preview?.rows.filter(row => row.error).length || 0;
  function fillSample() {
    changeImport({
      kind,
      text: kind === 'bibtex' ? CITE_SAMPLE_BIBTEX : CITE_SAMPLE_DOI,
      label: t('示例文献', 'Sample references'),
    });
  }
  function hasDraggedFiles(event) {
    const dt = event?.dataTransfer;
    if (!dt) return false;
    if (dt.files && dt.files.length > 0) return true;
    const types = dt.types ? Array.from(dt.types) : [];
    return types.includes('Files');
  }
  function handleDragOver(event) {
    if (locked || !onUploadFile || !hasDraggedFiles(event)) return;
    event.preventDefault();
    if (!dragOver) setDragOver(true);
  }
  function handleDragLeave(event) {
    if (!dragOver) return;
    if (event?.currentTarget?.contains && event?.relatedTarget && event.currentTarget.contains(event.relatedTarget)) return;
    setDragOver(false);
  }
  function handleDrop(event) {
    setDragOver(false);
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    if (locked || !onUploadFile) return;
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) return onUploadFile(dropped);
  }
  return h(CiteSubpage, {
    title: t('导入文献', 'Import references'),
    description: t('先在本地检查重复和缺失字段，再勾选要保存的文献。', 'Review duplicates and missing fields locally, then select entries to save.'),
  },
    h('form', {
      onSubmit: event => { event.preventDefault(); if (!locked && !noInput && !conflict) return onPreview(); },
      onDragOver: handleDragOver,
      onDragLeave: handleDragLeave,
      onDrop: handleDrop,
    },
      h(CiteCard, {
        className: dragOver ? 'cite-drop-active' : '',
        title: t('1 · 输入文献', '1 · Add references'),
        actions: h('div', { className: 'cite-actions' },
          h(CiteButton, { icon: 'sparkles', disabled: locked, onClick: fillSample }, t('填入示例 DOI / BibTeX', 'Fill sample BibTeX / DOI')),
          h(CiteButton, { icon: 'upload', disabled: locked, onClick: () => file.current?.click() }, t('上传 .bib', 'Upload .bib')),
          h(CiteButton, { variant: 'primary', type: 'submit', icon: 'search', disabled: locked || noInput || conflict }, t('本地预览', 'Local preview')),
        ),
      },
        h('div', { className: 'cite-form-grid' },
          h('div', null,
            h('span', { className: 'cite-label' }, t('输入类型', 'Input type')),
            h(CiteSegmented, {
              id: id + '-kind',
              label: t('输入类型', 'Input type'),
              value: kind,
              disabled: locked,
              options: [
                { value: 'doi', label: t('DOI 列表', 'DOI list') },
                { value: 'bibtex', label: 'BibTeX / BibLaTeX' },
              ],
              onChange: value => changeImport({ kind: value }),
            }),
          ),
          h('div', null,
            h('label', { className: 'cite-label', htmlFor: id + '-source' }, t('来源名称（可选）', 'Source name (optional)')),
            h(CiteInput, {
              id: id + '-source',
              value: label,
              maxLength: 160,
              disabled: locked,
              placeholder: t('例如：开题参考文献', 'e.g. Manuscript draft'),
              onChange: event => changeImport({ label: event.target.value }),
            }),
          ),
          h('div', { className: 'cite-field-wide' },
            h('label', { className: 'cite-label', htmlFor: id + '-text' }, inputLabel),
            h('textarea', {
              id: id + '-text', className: 'cite-field cite-mono', rows: 7, value: text, disabled: locked,
              spellCheck: false, onChange: event => changeImport({ text: event.target.value }),
              placeholder: kind === 'doi'
                ? '10.1038/nature12345\nhttps://doi.org/10.1145/3368089.3409749'
                : '@article{key,\n  title={Your title},\n  author={Family, Given},\n  year={2026}\n}',
            }),
          ),
          h('label', { className: 'cite-sr-only', htmlFor: id + '-file' }, t('上传 BibTeX 文件', 'Upload BibTeX file')),
          h('input', { id: id + '-file', hidden: true, ref: file, type: 'file', accept: '.bib', onChange: upload }),
        ),
        h('p', { className: 'cite-muted cite-form-note' }, t('支持拖放 .bib 文件到此处；每批最多 256 KiB、100 条，文献库最多 500 条。', 'Drop a .bib file here or paste text. Up to 256 KiB and 100 entries per batch, and 500 entries per library.')),
        dirty ? h('p', { className: 'cite-muted' }, t('输入尚未保存入库，切页时会保留。', 'Unsaved input is retained when switching tabs.')) : null,
      ),
    ),
    conflict ? h(W.Status, { tone: 'error' },
      h('div', { className: 'cite-conflict' },
        h('span', null, t('文献库已在别处更新。当前输入已保留，请重新预览后保存。', 'The library changed elsewhere. Preview the retained input again before saving.')),
        h(CiteButton, { icon: 'refresh', disabled: locked || noInput, onClick: onRetry }, t('重新预览当前输入', 'Preview current input again')),
      ),
    ) : null,
    preview ? h(CiteCard, {
      title: t('2 · 确认入库', '2 · Review and save'),
      actions: h('div', { className: 'cite-actions' },
        h(CiteButton, {
          variant: 'ghost',
          disabled: locked || conflict || selectableIndices.length === 0 || chosen.length === selectableIndices.length,
          'data-preview-select-all': '',
          onClick: () => onChoose(selectableIndices),
        }, t('全选可导项', 'Select all valid')),
        chosen.length > 0 ? h(CiteButton, {
          variant: 'ghost',
          disabled: locked || conflict,
          'data-preview-clear': '',
          onClick: () => onChoose([]),
        }, t('清空勾选', 'Deselect all')) : null,
        h(CiteButton, { variant: 'ghost', icon: 'left', disabled: locked || conflict, onClick: onBack }, t('返回输入', 'Back to input')),
        h(CiteButton, {
          variant: 'primary', icon: 'check', disabled: locked || conflict || chosen.length === 0, onClick: onSave,
        }, t('保存所选 ', 'Save selected ') + chosen.length),
      ),
    },
      h('div', { ref: review, className: 'cite-review-summary', role: 'status' },
        h('strong', null, t('已选 ' + chosen.length + ' / ' + preview.rows.length + ' 条', 'Selected ' + chosen.length + '/' + preview.rows.length)),
        duplicateCount ? h('span', null, t('已跳过 ' + duplicateCount + ' 条重复 DOI', duplicateCount + ' duplicate DOI(s) skipped')) : null,
        invalidCount ? h('span', null, t(invalidCount + ' 条有误', invalidCount + ' invalid')) : null,
        preview.label ? h('span', { className: 'cite-muted' }, preview.label) : null,
      ),
      h('ul', { className: 'cite-plain-list' }, preview.rows.map(row => h('li', { key: row.index, 'data-dsh-row': '' },
        h('div', { className: 'cite-preview-row' },
          h(CiteCheckbox, {
            checked: chosenRows.has(row.index),
            disabled: locked || !!row.error || !!row.duplicate,
            hiddenLabel: true,
            label: t('保存预览条目 ', 'Save preview entry ') + (row.index + 1),
            onChange: checked => onChoose(checked ? [...chosen, row.index] : chosen.filter(index => index !== row.index)),
          }),
          h('span', { className: 'cite-preview-content' },
            h('strong', null, row.work?.title || row.work?.doi || row.key),
            row.work ? h('span', { className: 'cite-preview-meta' }, [authors(row.work), row.work.year, row.work.doi].filter(Boolean).join(' · ')) : null,
            h('span', { className: 'cite-chips' },
              row.duplicate ? h(CiteChip, { tone: 'warn' }, row.duplicate === 'library'
                ? t('DOI 已在库中', 'DOI already saved') : t('同批 DOI 重复', 'Repeated DOI in this batch')) : null,
              row.candidate ? h(CiteChip, { tone: 'warn' }, t('可能重复，请核对', 'Possible duplicate')) : null,
              row.warnings.map(code => h(CiteChip, { key: code, tone: 'warn' }, warningLabel(code, t))),
              row.error ? h(CiteChip, { tone: 'danger' }, t(row.error, row.errorEn || 'Invalid reference. Check the input.')) : null,
            ),
          ),
        ),
      ))),
    ) : null,
  );
}

function CiteCheck({ t, lang, text, report, onReport, onChange, onSendToImport, copy, copiedKey }) {
  const id = typeof React.useId === 'function' ? React.useId() : 'cite-check';
  const request = useRef(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => () => {
    if (typeof request.current?.abort === 'function') request.current.abort();
    request.current = null;
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (!text.trim() || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    onReport(null);
    setRunning(true);
    setError('');
    setCancelled(false);
    try {
      const result = await api({ action: 'check', text }, lang, controller.signal);
      if (!controller.signal.aborted) onReport(result);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setRunning(false);
      }
    }
  }

  function cancel() {
    request.current?.abort();
    request.current = null;
    setRunning(false);
    setCancelled(true);
  }

  const validDois = report ? report.results.filter(row => row.ok).map(row => row.doi) : [];
  const failedDois = report ? report.results.filter(row => !row.ok).map(row => row.doi) : [];
  const pass = validDois.length;
  return h(CiteSubpage, {
    title: t('文稿 DOI 核查', 'Manuscript DOI check'),
    description: t('从文稿或参考文献列表中提取 DOI，并通过 Crossref 查看登记结果。', 'Extract DOIs from a manuscript or reference list and check their Crossref records.'),
  },
    h('form', { onSubmit: submit },
      h(CiteCard, {
        title: t('核查输入', 'Text to check'),
        actions: running ? h(CiteButton, { icon: 'close', onClick: cancel }, t('取消核查', 'Cancel check'))
          : h(CiteButton, {
            variant: 'primary', type: 'submit', icon: 'check', disabled: !text.trim(),
          }, t('核查 DOI', 'Check DOIs')),
      },
        h('label', { className: 'cite-label', htmlFor: id }, t('含 DOI 的文本', 'Text containing DOIs')),
        h('textarea', {
          id, className: 'cite-field cite-mono', rows: 7, value: text, disabled: running, spellCheck: false,
          placeholder: t('粘贴文稿中的参考文献，或 DOI 列表…', 'Paste references from your manuscript or a list of DOIs…'),
          onChange: event => { onChange(event.target.value); setError(''); setCancelled(false); },
        }),
        h('p', { className: 'cite-muted cite-form-note' }, t('按首次出现的顺序核查前 50 个唯一 DOI。只将提取出的 DOI 发给 Crossref。',
          'Checks the first 50 unique DOIs in order of appearance. Sends only extracted DOIs to Crossref.')),
        running ? h('div', { className: 'cite-skeleton-wrap' },
          h(W.Skeleton, { variant: 'card', label: t('正在核查 DOI…', 'Checking DOIs…') }),
          h(W.Skeleton, { variant: 'row' }),
        ) : null,
        cancelled ? h('p', { className: 'cite-muted', role: 'status' }, t('已取消核查。', 'DOI check cancelled.')) : null,
        error ? h(W.Status, { tone: 'error' }, error) : null,
      ),
    ),
    report ? h(CiteCard, {
      title: t('核查结果', 'Check results'),
      actions: (pass > 0 && onSendToImport) || (failedDois.length > 0 && copy) ? h('div', { className: 'cite-actions' },
        failedDois.length > 0 && copy ? h(CiteButton, {
          icon: copiedKey === 'failed-dois' ? 'check' : 'copy',
          'data-copied': copiedKey === 'failed-dois' ? 'true' : undefined,
          onClick: () => copy(failedDois.join('\n'), t('失败 DOI', 'failed DOIs'), 'failed-dois'),
        }, copiedKey === 'failed-dois' ? t('已复制失败 DOI', 'Copied failed DOIs') : t('复制失败 DOI', 'Copy failed DOIs') + ' (' + failedDois.length + ')') : null,
        pass > 0 && onSendToImport ? h(CiteButton, {
          variant: 'primary',
          icon: 'right',
          onClick: () => onSendToImport(validDois),
        }, t('送入导入预览', 'Send to Import preview') + ' (' + pass + ')') : null,
      ) : null,
    },
      h('p', { className: 'cite-muted', role: 'status' }, report.count
        ? t('共 ' + report.count + ' 个 DOI，查到 ' + pass + ' 个。',
          'Found ' + pass + ' of ' + report.count + ' DOIs.')
        : t('输入中未提取到 DOI。', 'No DOIs were found in the input.')),
      h('ul', { className: 'cite-plain-list' }, report.results.map(row => h('li', { key: row.doi, className: 'cite-result-row', 'data-dsh-row': '' },
        h('div', null, h('code', null, row.doi),
          h('p', { className: 'cite-muted' }, row.ok ? row.title || t('未提供标题', 'Title unavailable') : t(row.error, row.errorEn)),
        ),
        h(CiteChip, { tone: row.ok ? 'success' : 'warn' }, row.ok ? t('已查到', 'Found') : t('查询失败', 'Lookup failed')),
      ))),
    ) : null,
  );
}

function CiteExport({ t, lang, entries, selected, style, setStyle, revision, scope, onScope, copy, copiedKey }) {
  const id = typeof React.useId === 'function' ? React.useId() : 'cite-export';
  const [copyingKind, setCopyingKind] = useState('');
  const [copyError, setCopyError] = useState('');
  const selectedIds = new Set(selected);
  const picked = entries.filter(entry => selectedIds.has(entry.id));
  // A selection can expire on refresh. Never broaden that request to the whole library.
  const onlySelected = scope === 'selected';
  const scoped = onlySelected ? picked : entries;
  const countLabel = t(scoped.length + ' 条', String(scoped.length));
  const scopeLabel = onlySelected ? t('仅所选', 'Selected only') : t('全部文献', 'Entire library');
  const preview = useCitationOutput({ kind: 'references', id: scoped[0]?.id, style, lang, revision });
  const checks = ['title', 'authors', 'year'].map(field => ({
    field, missing: scoped.filter(entry => entry.warnings.includes('missing_' + field)).length,
  }));
  const hasMissing = checks.some(check => check.missing > 0);
  const scopedIds = onlySelected ? picked.map(entry => entry.id) : undefined;
  const copyKey = kind => JSON.stringify([kind, scope, scopedIds, style, lang, revision]);
  const items = [
    { kind: 'references', label: t('参考文献文本', 'Reference text'), detail: styleLabel(style) + ' · .txt', ids: scopedIds },
    { kind: 'bibtex', label: 'BibTeX', detail: '.bib', ids: scopedIds },
  ];

  async function copyExport(item) {
    if (!copy || copyingKind) return;
    setCopyingKind(item.kind);
    setCopyError('');
    try {
      const value = await api({ action: 'export', kind: item.kind, style, lang, ...(item.ids ? { ids: item.ids } : {}) }, lang);
      const content = String(value?.content || '').trim();
      if (!content) throw new Error(t('没有可复制的内容。', 'Nothing to copy.'));
      await copy(content, item.label + ' · ' + countLabel, copyKey(item.kind));
    } catch (err) {
      setCopyError(err?.message || t('导出复制失败。', 'Could not copy export.'));
    } finally {
      setCopyingKind('');
    }
  }

  return h(CiteSubpage, {
    title: t('导出引文', 'Export citations'),
    description: t('导出范围适用于参考文献文本和 BibTeX。', 'The scope applies to text and BibTeX exports.'),
  },
    h(CiteCard, { title: t('导出前检查', 'Before you export') },
      h('div', { className: 'cite-form-grid' },
        h('div', null,
          h('span', { className: 'cite-label' }, t('导出范围', 'Export scope')),
          h(CiteSegmented, {
            id: id + '-scope',
            label: t('导出范围', 'Export scope'),
            value: scope,
            options: [
              { value: 'all', label: t('全部文献', 'Entire library') + ' · ' + entries.length },
              { value: 'selected', label: t('仅所选', 'Selected only') + ' · ' + picked.length, disabled: !picked.length },
            ],
            onChange: value => { setCopyError(''); onScope(value); },
          }),
        ),
        h('div', null,
          h('label', { className: 'cite-label', htmlFor: id + '-style' }, t('引文格式', 'Citation format')),
          h(CitePicker, { id: id + '-style', label: t('引文格式', 'Citation format'), value: style, options: citationStyles, onChange: setStyle }),
        ),
      ),
      onlySelected && picked.length ? h('details', { className: 'cite-picked' },
        h('summary', null, t('核对所选的 ' + picked.length + ' 条文献', 'Review selection (' + picked.length + ')')),
        h('ol', null, picked.map(entry => h('li', { key: entry.id }, referenceTitle(entry, t),
          h('span', { className: 'cite-muted' }, [entry.work.year, entry.bibKey].filter(Boolean).map(x => ' · ' + x).join('')),
        ))),
      ) : null,
      h('div', { className: 'cite-chips cite-form-note' }, checks.map(({ field, missing }) =>
        h(CiteChip, { key: field, tone: missing ? 'warn' : '' },
          t('缺' + fieldName(field, t) + ' ' + missing + ' 条', missing + ' missing ' + fieldName(field, t).toLowerCase())),
      )),
      hasMissing ? h('p', { className: 'cite-muted cite-form-note' }, t('含缺失字段的文献仍可导出，提交前请核对。',
        'Entries with missing fields can still be exported. Review them before submission.')) : null,
      scoped.length ? h('div', { className: 'cite-export-sample' },
        h('h4', { className: 'cite-label' }, t('首条引文预览', 'First citation preview')),
        h(CiteOutput, { output: preview, label: t('引文预览', 'Citation preview'), t }),
      ) : h('p', { className: 'cite-muted cite-form-note' }, t('当前范围没有文献。可在引文库勾选条目，或切换到全部文献。',
        'This scope is empty. Select entries in the library or choose the entire library.')),
    ),
    h(CiteCard, { title: t('复制与下载', 'Copy & download') + ' · ' + scopeLabel + ' ' + countLabel },
      copyError ? h(W.Status, { tone: 'error' }, copyError) : null,
      h('ul', { className: 'cite-plain-list cite-downloads' }, items.map(item => {
        const available = scoped.length > 0;
        const isCopied = copiedKey === copyKey(item.kind);
        return h('li', { key: item.kind, className: 'cite-result-row', 'data-dsh-row': '' },
          h('div', null, h('strong', null, item.label), h('p', { className: 'cite-muted' }, item.detail)),
          available ? h('div', { className: 'cite-export-actions' },
            copy ? h(CiteButton, {
              icon: isCopied ? 'check' : 'copy',
              'data-copied': isCopied ? 'true' : undefined,
              'data-export-copy': item.kind,
              disabled: Boolean(copyingKind),
              onClick: () => copyExport(item),
            }, isCopied ? t('已复制', 'Copied') : t('复制 ', 'Copy ') + countLabel) : null,
            h('a', {
              className: 'cite-download',
              'data-primary': String(item.kind === 'references'),
              href: download(item.kind, style, lang, item.ids),
              download: '',
              'aria-label': t('下载 ', 'Download ') + item.label,
            }, h(W.Icon, { name: 'download', size: 15 }), t('下载 ', 'Download ') + countLabel),
          ) : null,
        );
      })),
    ),
    h(CiteCard, { className: 'cite-backup-card', title: t('完整备份', 'Full backup') },
      h('div', { className: 'cite-result-row' },
        h('p', { className: 'cite-muted' }, t(
          '始终包含全库 ' + entries.length + ' 条文献和原始导入内容，与上方勾选无关。',
          'Always includes all ' + entries.length + ' references and the original inputs, regardless of selection.',
        )),
        entries.length ? h('a', {
          className: 'cite-download', download: '', 'aria-label': t('下载 完整备份', 'Download Full backup'),
          href: download('backup', style, lang),
        }, h(W.Icon, { name: 'download', size: 15 }), t('备份全库 .json', 'Back up all .json')) : null,
      ),
    ),
  );
}
