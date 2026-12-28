# 更新记录

## 0.15.2 (2026-12-29)

- 升级共享更新组件至 0.2.14。在支持按包名筛选的 DSH 上，周期检查只读取受管插件，减少空闲时的主线程停顿。见 [dsh-suite#3](https://github.com/STARDUSTLC666/dsh-suite/issues/3)。
- Limit periodic update scans to managed bundles on hosts that support filtering by name.

## 0.15.1 (2026-12-27)

- 修复 DSH 0.3.0-rc.3 启动时更新组件读取未注入的 root 导致的崩溃。服务端和网页端均兼容 Cordis 4.1 和 4.2。
- Update the host and browser hooks to @stardustlc/dsh-updates 0.2.13 to avoid reading an undeclared root service on Cordis 4.2.

## 0.15.0 (2026-12-13)

- 勾选文献后，文本和 BibTeX 默认只导出所选项。可核对标题与条数，也可切换为整库导出。完整备份单独列出，始终包含原始来源。生成引文失败时保留原剪贴板内容。
- 窄屏默认打开列表，星图索引卡初始收起。导入预览标明重复和错误数量，保存后回到列表。跨筛选选择会保留之前的勾选，并标明列表外的已选数量。
- Text and BibTeX exports follow the checked references. Review titles and counts before exporting, or choose the entire library. Full backups remain separate. A formatting error leaves the clipboard unchanged.
- Narrow panels open in List with an optional constellation and a folded detail card. Import previews summarize duplicates and errors. Selections survive filtering, with a count of checked entries outside the list.

## 0.14.1 (2026-12-12)

- 导入和查询 DOI 链接时去掉跟踪参数与片段，正确处理编码路径。清除缓存后，旧查询不再污染新结果；长串右括号仅需线性处理。
- Normalize DOI resolver links without changing literal identifiers. Detach stale lookups on cache clear and trim unmatched trailing parentheses in linear time.
- 关闭本插件的自动检查时，同时取消排队与进行中的后台检查，忽略迟到结果。手动检查和其他插件不受影响；重启时保留完整的插件更新缓存并跳过损坏记录。
- Cancel queued and in-flight background checks per plugin without interrupting manual checks or other plugins. Keep the complete update cache across restarts and skip malformed records.

## 0.14.0 (2026-12-02)

- **引文格式对照 GB/T 7714-2015、APA 7、IEEE、MLA 9、Chicago 17 逐项修正**：
  - GB/T 7714：中日韩文字姓名不再插入空格（「张三」而非「张 三」）；西文姓名按标准写成「SMITH J」「PEEBLES P Z」，连字符名写成「J-P」；「等 / et al.」与「佚名 / Anonymous」改按被引文献的语言选择（依次看元数据 `language`、题名用字、作者用字，都没有时才看界面语言）。
  - GB/T 7714：电子文献引用日期改用本机日历日期，北京时间凌晨不再差一天；按标准写成 `(2001)[2026-12-02]`，不再带「引用日期 / cited」字样；非在线资源不再输出引用日期；无卷号的期刊写成 `2010(3): 12-15`，只有页码时写成 `2010: 12-15`；数据集使用 `[DS]` / `[DS/OL]`；图书不再附 ISBN（不属于 GB/T 7714 著录项）。
  - APA 7：无作者时题名移到作者位置；连字符名缩写为 `J.-P.`；页码范围用 en dash；只有期号时写成 `Journal, (3), 12–15`。
  - IEEE：两位作者写成「A and B」，三位及以上用连续逗号；DOI 写成 `…, 2024, doi: 10.xxxx/xxx.`；图书题名不加引号；会议论文与图书章节先写年份再写页码；单页写 `p. 5`。
  - MLA 9：无作者时以题名开头；图书、学位论文等独立作品题名不加引号；图书章节与会议论文补出版者；缺失年份时省略，不写 `n.d.`；单页写 `p.`；DOI / URL 后补句点。
  - Chicago 17 注释格式：两位作者用 `and`，三位用连续逗号，四位及以上用 `et al.`；逗号放进引号内；DOI 作为最后一个元素用逗号连接并以句点结尾；图书章节写成「in 书名 (出版者, 年份)」，图书写成「书名 (出版者, 年份)」，学位论文题名加引号；无作者时以题名开头。
  - `buildCitation` 新增可选第 4 个参数 `{ accessed, timeZone }`，新增导出 `citationDate()`；`cite_format` 的 `lang` 现在只决定缺失数据的占位词。数据模型没有出版地字段，图书类条目仍不输出出版地。
- **Crossref 缓存、并发合并与限流重试**：
  - 新增 `CrossrefCache`：同一 DOI 的成功结果在插件进程内缓存 10 分钟（LRU，最多 256 个 DOI，大小写不敏感），`cite_lookup` / `cite_format` / `cite_bibtex` / `cite_check` 与工作台补全共用；`lookup → format → bibtex` 从 3 次请求降为 1 次，题录检索结果也会预热缓存。失败结果不缓存。
  - 并发的同一 DOI 查询合并为一次请求；某个调用者取消只影响它自己，最后一个等待者离开时才中止共享请求并释放连接。
  - HTTP 429 / 500 / 502 / 503 / 504 按 `Retry-After`（秒数或 HTTP 日期；缺省时 300 ms、600 ms 退避）最多重试 2 次。所有尝试共用 `timeoutMs` 期限，等待时间超出剩余期限时直接报告真实状态码；每次失败响应的响应体都会释放。
- **文献库按文件身份缓存**：`library.json` 校验通过后按 dev / ino / size / mtime 缓存快照，文件未变时 `list` / `export` / `preview` / `source` / `enrich` 不再整库重读和重新校验；其他进程或窗口的写入（包括同尺寸的原地改写）会在下一次读取时被发现并重新完整校验，本进程自己的写入直接更新缓存。500 条、约 8 MiB 的库上，`list()` 由 33 ms 降到 5.6 ms，`export(references)` 由 33 ms 降到 3.2 ms。`CitationStore.read()` 默认仍返回可变副本，新增 `read({ shared: true })` 只读快照。
- **`cite_batch` 紧凑渲染**：模型读到的文本由 `JSON.stringify(value, null, 2)` 改为每行一条紧凑 JSON 记录、省略空字段、导出内容与原始来源原文直出（不再 JSON 转义，`source` 也不再输出两遍）、末行重复修订号，宿主只保留头尾时仍能读到完整记录和修订号；工具返回的 `value` 结构不变。60 条文献的测试库上，`list` 渲染减少约 51%，`preview` 约 59%，`source` 约 50%，完整备份约 42%。
- **前端包体积**：构建时对内联 CSS 和工作台脚本做等价压缩，只去掉注释和无意义空白，共享模板源码不改；内联 CSS 改用单引号字面量，不再转义双引号。`lib/client.js` 由 524,022 字节降到 425,509 字节（−18.8%），其中内联 CSS 由约 165 KiB 降到约 126 KiB。构建会比对压缩前后程序的 AST，不一致时拒绝写出；dsh-updates 的共享包装代码保持原样。
- 测试由 88 项增至 116 项。
- **Standards-checked citations, Crossref cache and retries, library snapshot cache, compact `cite_batch` output, smaller client**:
  - GB/T 7714: no space inside CJK names; Western names as `SMITH J`; `等` / `et al.` and `佚名` / `Anonymous` follow the cited work's language; access dates use the local calendar day in the standard `[YYYY-MM-DD]` form. APA 7, IEEE, MLA 9 and Chicago 17 fixes cover author lists, no-author entries, quoting of standalone titles, DOI placement, page labels and en dash ranges.
  - One cached, coalesced Crossref request per DOI across all tools and workbench enrichment; 429 / 5xx retries honor `Retry-After` within `timeoutMs`.
  - `library.json` snapshots are keyed by dev / ino / size / mtime, so unchanged libraries are not re-read or re-validated, while writes by other processes are still detected: `list()` 33 ms → 5.6 ms on a 500-entry, 8 MiB library.
  - `cite_batch` renders one compact JSON record per line with empty fields omitted; `value` is unchanged. `lib/client.js` shrinks from 524,022 to 425,509 bytes through AST-verified build-time compaction.

## 0.13.2 (2026-11-28)

- 更新详情页现在会保留较新检查的结果，慢轮询返回时不再把版本或任务状态退回旧值。
- Keep newer update-check results and job status when an older background request finishes later.

## 0.13.1 (2026-11-27)

- **真实 Chromium 实测与星图 500 篇性能彻底修复**：
  - 将 `computeConstellationLayout` 排斥与收尾扫掠重构为精确空间哈希网格（O(N) 3×3 邻域碰撞），并将 `computeConstellationEdges` 改为作者/刊物/年份倒排桶构建：500 篇密集文献排布从 ~4.05 秒且残留 13 对重叠优化至 ~220ms 且**全视口 0 重叠**（提速约 18 倍）。
  - 星图滚轮缩放由 React 合成被动 `onWheel` 改为原生非被动 `addEventListener('wheel', ..., { passive: false })`，彻底消除 Chromium `Unable to preventDefault inside passive event listener` 报错；新增触控板微步阻尼与指针锚点缩放（不再因轻滑触控板瞬间顶到 155%）。
  - 为 `.cite-filament` 补齐 `pointer-events: visibleStroke` 与悬停高亮，修复 `.cite-filaments { pointer-events: none }` 导致 SVG `<title>` 引力线关系提示无法触发的缺陷。
- **引文格式 CSL 兼容、双视图差异消解与表单/窄屏修复**：
  - `format.ts` 与 `normalizeWork` 统一识别标准 CSL 文献类型别名（`paper-conference`、`article-journal`、`chapter`、`thesis`、`manuscript`、`webpage`），修复已有库中 CSL 会议论文误落回 `[Z] [引用日期]` 与 `@misc` 的问题；修复纯空白标题及缺失刊名的 `[J]`/`[C]`/`[M]` 误拼 `[引用日期]` 的边界缺陷，并补齐剩余 8 条后端错误英文翻译。
  - 默认星图的悬浮 Zettelkasten 索引卡新增 Crossref 差异徽章与折叠差异列表，支持在默认视图内直接逐字段 1 键「采用」；列表视图按作者/标题排序时将缺失空值沉底而非置顶。
  - 修复导入区拖放拦截普通文本拖拽进入 `<textarea>` 以及滑过子元素时高亮闪烁的问题；修复 409 元数据刷新失败时误清冲突提示及条目被他窗删除时的状态同步；修复 390px 窄屏顶栏按钮右溢裁切、英文导出行换行、宿主 `P.Input` 表单双层边框与独立回退模式搜索框半宽折叠问题，并刷新 DSH Web 实拍中英文界面截图。
- **Live Chromium Audit Fixes, 500-Paper Constellation Scaling & CSL Type Parity**:
  - Replace O(N²) pairwise sweeps in `computeConstellationLayout` with an exact spatial-hash grid and inverted author/venue/year buckets in `computeConstellationEdges`, cutting 500-paper dense layout from ~4.05s with 13 overlaps to ~220ms with **0 overlaps** across viewports.
  - Replace React's passive synthetic `onWheel` handler with a native `{ passive: false }` wheel listener, eliminating Chromium passive-event console errors while adding trackpad damping and cursor-anchored zoom; set `pointer-events: visibleStroke` on `.cite-filament` so SVG `<title>` tooltips actually appear on hover.
  - Normalize CSL-JSON work type aliases (`paper-conference`, `article-journal`, `chapter`, `thesis`, `manuscript`, `webpage`) in `format.ts` and `normalizeWork`, fix whitespace-only titles and empty-container GB/T 7714 fallbacks, and complete missing English error translations.
  - Surface Crossref conflict badges with collapsible 1-click **Use** resolution directly inside the Constellation Zettelkasten card; push blank authors/titles to the bottom when sorting List view; only intercept file drops (not plain text drops) and stop child-hover flicker in Import; keep 409 refresh errors inside the metadata modal and handle externally deleted entries cleanly; fix 390px header wrapping, English Export row wrapping, host `P.Input` double borders, and fallback input width, and refresh live DSH Web screenshots.

## 0.13.0 (2026-11-27)

- **外观与字体默认策略刷新**：重绘晴空薄荷（`mint`）、晴昼琉璃（`glass`）与晴空水晶（`frutiger`）皮肤并升级云母流光（`win98`）视觉（同步修复星图卡片残留旧版 bevel 边框）；默认字体切为「跟随风格专属字（`auto`）」，原有幼圆等宽仍可选且保留用户显式偏好。
- **引文与 BibTeX 全文献类型增强**：
  - `GB/T 7714`、`APA`、`IEEE`、`MLA`、`Chicago` 完整补齐图书章节（`book-chapter`）、会议论文（`proceedings-article` 含出版社/页码）、会议论文集（`proceedings`）、学位论文（`[D]`）、报告（`[R]`）、标准（`[S]`）与专利（`[P]`）格式，不再误落回网页 `[引用日期]` 模板，并补齐非期刊条目的 DOI/URL 输出。
  - `buildBibtex` 支持 `@incollection`、`@proceedings` 与 `isbn` 导出，并对 `volume`/`number`/`pages`/`isbn` 做安全 LaTeX 转义；`assertDoi` 兼容 `https://www.doi.org/...`；DOI 列表导入自动清洗 `bibKey` 去除 URL/`DOI:` 前缀。
- **星图性能与交互升级**：
  - 为 16–500 篇中大型文献库增加确定性引力线优先级与节点度上限（同作者 > 同刊物 > 同期），消除大图 SVG 路径 O(N²) 爆炸并保持流畅拖拽；拖拽节点坐标随筛选/视口自动夹紧防止越界。
  - 星图画布新增滚轮缩放（自动跳过索引卡滚动）、`◎` 居中选中节点按钮、搜索命中离屏自动平移以及 SVG 引力线关系 `<title>` 提示。
- **工作台效率、冲突消解与工具契约补齐**：
  - `cite_batch` 模型工具参数与描述补齐 `update` / `source` 动作，与后端 `dispatch()` 及 UI 工作台完全对齐。
  - 列表详情的 Crossref 差异表新增逐字段 1 键「采用 / Use」按钮；元数据更新时自动清理已消解的 Crossref 差异，并在变更/清空 DOI 时清除过期的 Crossref 核查标记。
  - 元数据编辑弹窗补齐 `isbn` / `language` 字段与严格年份校验（1–9999），并修复 409 冲突刷新时重建弹窗丢失未保存草稿的问题。
  - 「导出备份」页新增参考文献与 BibTeX 1 键「复制全部」；「导入预览」新增 `.bib` 拖放导入与「全选可导项 / 清空勾选」；「DOI 核查」新增失败 DOI 1 键复制；「列表」视图新增多维排序。
  - 修复 `englishCitationError` 中重复 DOI 编辑错误被前置正则吞掉的死代码缺陷并补齐安全/容量边界英文提示；移除 `fetchCrossref` 冗余双缓冲以保留 `crossref.ts` 对卡死流的即时取消与 2 MiB 上限保护。
- **Theme Refresh, Full Document-Type Citations, Constellation Scaling & Workbench Boost**:
  - Refresh Mint, Glass, Aqua Crystal, and Mica Fluent skins (removing stale Retro 98 bevel overrides on Constellation cards) and switch the default font pairing to style-matched (`auto`).
  - Expand `GB/T 7714`, `APA`, `IEEE`, `MLA`, `Chicago`, and `BibTeX` (`@incollection`, `@proceedings`, `isbn`, LaTeX-escaped fields) across book chapters, conference papers/proceedings, dissertations, reports, standards, and patents; support `www.doi.org` links and clean DOI-list citation keys.
  - Cap dense Constellation filament graphs deterministically for 16–500 paper libraries, clamp dragged node positions across filter/viewport changes, and add wheel zoom, center-on-active (`◎`), off-screen search auto-pan, and filament `<title>` tooltips.
  - Expose `update` and `source` in the `cite_batch` tool schema; add 1-click Crossref conflict resolution (**Use**), automatic conflict pruning / stale-Crossref cleanup on DOI change, `isbn`/`language` + year validation + draft-preserving 409 refresh in the metadata editor, 1-click **Copy all** on Export, `.bib` drag-and-drop & bulk preview selection on Import, **Copy failed DOIs** on DOI Check, and List sorting.
  - Fix dead-code duplicate-DOI English error translation ordering in `englishCitationError` and remove redundant double-buffering in `fetchCrossref` so stalled-stream abort handling remains effective.

## 0.12.5 (2026-11-25)

- 为文献库读取设置字节上限，并在解析前核对已打开文件的身份。
- Bound citation-library reads and verify opened file identity before parsing.


## 0.12.4 (2026-11-25)

- 修复读库期间的并发请求绕过单任务限制：解析与 Crossref 补全在异步读取前预留任务，失败或取消后释放；插件卸载后不再启动延迟补全任务。
- Reserve parser and Crossref enrichment jobs before asynchronous library reads, release reservations after failures or cancellation, and reject delayed starts after plugin disposal.

## 0.12.3 (2026-11-25)

- Crossref 健康检查读取响应状态后立即释放响应体，覆盖成功和失败响应，避免反复检查时占用网络连接。
- Release successful and failed Crossref health response bodies immediately after checking their status so repeated checks do not retain network connections.

## 0.12.2 (2026-11-25)

- 修复引文导入表单、元数据双列网格与窄屏筛选栏排版：为 `.cite-metadata`、`.cite-form-grid` 与 `.cite-filters` 补充 `align-items: start`，避免分段控件与输入框同行时纵向拉伸错位。
- Fix multi-column form and filter alignment by adding `align-items: start` to `.cite-metadata`, `.cite-form-grid`, and `.cite-filters` so segmented controls and inputs align cleanly along the top edge.

## 0.12.1 (2026-11-23)

- 修复「原始输入 / Raw source」弹窗前后端契约：后端新增按需读取接口 `action: "source"`（保持 `summary()` 轻量不返回整库原文），星图卡片与列表详情共用 `CiteRawSourceModal` 按需加载真实原始输入并恢复「复制原文 / Copy source」按钮。
- 补齐元数据编辑弹窗全部 14 种后端文献类型（新增 `book-chapter`、`dataset`、`patent`、`standard`、`monograph`、`edited-book`、`proceedings` 等）；清理构建脚本死代码与测试临时目录残留，并同步更新中英文使用与参考文档及源码注释。
- Fix the **Raw source** modal backend contract by adding on-demand `action: "source"` (keeping `summary()` lightweight) and loading real raw import text with the **Copy source** button across both Constellation and List views.
- Add all missing backend `workTypes` (`book-chapter`, `dataset`, `patent`, `standard`, `monograph`, `edited-book`, `proceedings`) to the metadata editor, clean up dead build-script code and test temp dirs, and align bilingual usage/reference docs and source comments.

## 0.12.0 (2026-11-22)

- **全新默认视图「文献引力星图画布」Spatial Citation Constellation（支持一键切回经典三栏「列表」视图）**：
  - 全幅点阵星域画布与柔和径向光晕，采用确定性无重叠布局算法平稳适配 1–50+ 篇文献，自动避开悬浮控制台与悬浮卡片盒，告别传统三栏表格边界束缚。
  - 实时计算并绘制曲线 SVG 文献引力连线，自动关联同作者、同刊物、同期（±2 年）与 Crossref 质量聚类；点击任意节点点亮 `✦` 光晕、邻域与主色发光连线并柔化无关节点，支持 `setPointerCapture` 指针拖拽任意节点实时带动连线追踪。
  - 左上悬浮星图控制台集成 `星图 / 列表` 切换、`GB/T 7714 / APA / IEEE / MLA / Chicago` 格式切换（新增 `IEEE` 引文格式）、即时高亮搜索与质量筛选胶囊；右下悬浮 Zettelkasten 索引卡支持实时引文预览与一键「复制引文」「复制 BibTeX」「Crossref 补全」「编辑元数据」（新增带 HTTP 409 版本冲突保护与重复 DOI 校验的原子 `update` 接口）。
  - 同步升级顶栏 `? 引导` 4 步星图聚光灯导览、使用流程文档与中英文界面截图，完整保留经典三栏「列表」视图、13 套工作台风格、8 套字体搭配与 `prefers-reduced-motion: reduce` 适配。
- **New Default Spatial Citation Constellation View (with 1-Click Classic 3-Pane List Toggle)**:
  - Full-bleed dot-matrix starfield canvas with deterministic non-overlapping orbital layout (1–50+ papers) and HUD clearance, live curved SVG relationship filaments (shared authors, venues, ±2-year eras, Crossref/quality clusters), and real-time `setPointerCapture` node dragging.
  - Top-left Floating Control Capsule with `Constellation / List` toggle, citation format switcher (adding `IEEE` alongside `GB/T 7714`, `APA`, `MLA`, and `Chicago`), live starfield search highlighting, and quality filter pills; bottom-right Floating Zettelkasten Card HUD with live citation preview and 1-click Copy citation, Copy BibTeX, Enrich from Crossref, and atomic revision-guarded Edit metadata (`action: "update"`).
  - Updated 4-step `? Tour` constellation coachmark spotlights, workflow guides/SVGs, and refreshed ZH/EN README screenshots while preserving the classic 3-pane List view, all 13 styles, 8 font pairings, and reduced-motion compliance.

## 0.11.6 (2026-11-20)

- 升级共享更新组件至 0.2.10，移除跨插件右下角浮动提醒，保留工作台及插件详情页更新控制。

- Crossref 工具响应改为有界流式读取，超过 2 MiB 时中止并释放响应，保留错误映射及调用取消。

## 0.11.5 (2026-11-20)

- DOI 查询和 Crossref 检索失败时主动释放未读取响应，避免批量错误查询占用连接；清理失败仍保留原始 HTTP 错误。
- Release unread Crossref error responses without masking their original HTTP status.
- 同步共享更新组件 0.2.9，修复取消窗口和失败响应清理，并确保运行中旧协调器在空闲后接管修复。

## 0.11.4 (2026-11-20)

- 升级共享更新组件至 `@stardustlc/dsh-updates@0.2.7`：对话页「有新版本」提醒浮卡支持无交互 15 秒自动收起（悬停、聚焦、查看记录或确认弹窗时自动暂停，安装成功提示 6 秒收起，安装中/失败/需要重启仍保持常驻不隐藏）。
- Upgrade `@stardustlc/dsh-updates` to `0.2.7`: auto-dismiss idle update reminder cards after 15s and silent complete cards after 6s while pausing on hover/focus/notes/dialogs and keeping active, failed, or restart-required cards pinned.

## 0.11.3 (2026-11-20)

- 升级共享更新组件至 `@stardustlc/dsh-updates@0.2.6`：端到端验收修复浮卡与日历按钮重叠、详情页/工作台挂载时瞬时让位及 `package-moved` / 包管理器报错诊断文案，继续保持过期检查自动刷新与 `bundle-in-use` 指导。
- Upgrade `@stardustlc/dsh-updates` to `0.2.6`: E2E-verified fixes for floating Calendar FAB clearance, immediate reminder yield on native detail/workbench mount, and clearer `package-moved` / package-manager error messages, alongside auto-refresh and `bundle-in-use` guidance.

## 0.11.2 (2026-11-20)

- 在备用弹窗中，子菜单优先处理 Escape，避免误关外层表单。
- Let nested controls consume Escape before closing a fallback dialog.

## 0.11.1 (2026-11-19)

- 修复首次未找到宿主控件后永久使用 fallback 的缓存问题；支持同一加载器下宿主迟到、卸载、替换与重载。
- Refresh cached controls when the host becomes available, unloads or is replaced.

## 0.11.0 (2026-11-18)

- **工作台 UI v3：13 套明亮风格 × 8 套双层中英文字体搭配（默认 `幼圆等宽 / YouYuan Mono`）**：
  - 在原有风格基础上新增 `晴昼琉璃 / Glass`、`护眼墨水屏 / E-Ink`、`工程晒图 / Blueprint`、`波普孔版 / Riso Zine`、`千禧复古 / Retro 98`、`宋韵朱砂 / Song Xuan`、`晴空水晶 / Aqua Gloss`、`铅字晨报 / Gazette` 等共 **13 套明亮工作台预设**，统一支持 48px 单行顶栏、可拖拽分栏分隔条（`DshSplitResizer`）、滑动 Tab 指示器、骨架屏微光加载、行悬停快捷操作与干净精简行复选框。
  - 新增独立 `FontSwitcher`（`字` / `Aa`），支持 8 套双层中英文排版（默认 `arcade` 幼圆等宽 + `auto` 跟随风格专属字 / `songkai` / `fangsong` / `poster` / `retro98` / `serif` / `modern`）并跨插件与弹窗同步。
- **Workbench UI v3: 13 Bright Presets × 8 Dual-Layer Chinese/Latin Font Pairings (default `arcade` YouYuan Mono)**:
  - Expand the theme system to **13 bright daylight presets** (adding `glass`, `eink`, `blueprint`, `risograph`, `win98`, `songhui`, `frutiger`, and `gazette`) alongside a unified 48px single-row header, resizable split pane (`DshSplitResizer`), sliding tab indicator, shimmer skeletons, row hover quick actions, and clean icon-only row checkboxes.
  - Add standalone `FontSwitcher` (`字` / `Aa`) with 8 Windows-verified Chinese/Latin font pairings (`arcade` YouYuan Mono default, `auto` match-style, `songkai`, `fangsong`, `poster`, `retro98`, `serif`, `modern`), synced across workbenches and portaled overlays.

## 0.10.4 (2026-11-18)

- 升级共享更新组件至 `@stardustlc/dsh-updates@0.2.5`：独立安装插件详情页底栏去重（保留组合包组件委派与对话页热更新卡片），补齐 `bundle-in-use` 组合包占用提示说明，并在检查结果过期或远端版本变更时自动刷新元数据，彻底消除 `check-first` 卡顿。
- Upgrade `@stardustlc/dsh-updates` to `0.2.5`: deduplicate standalone native plugin detail footers while keeping Suite delegation and in-chat reminder cards, surface clear `bundle-in-use` guidance, and automatically refresh expired update checks without `check-first` stalls.

## 0.10.3 (2026-11-18)

- 升级共享更新组件至 `@stardustlc/dsh-updates@0.2.4`：对话页新增一键热更新提醒卡片，自动检查周期缩短至 6 小时，手动热更新后可顺手开启包含兼容功能小版本的空闲自动更新。
- Upgrade `@stardustlc/dsh-updates` to `0.2.4`: add an actionable in-chat hot-update reminder card, 6-hour background update checks, compatible minor+patch idle auto-updates, and a post-update opt-in prompt.

## 0.10.2 (2026-11-18)

- **交互式聚光灯 + 自动转向箭头分步引导（Coachmark Tour）**：顶栏新增 `? 引导` 按钮，首次进入工作台温和引导一次（跳过或完成后写入 `localStorage` 永久不再打扰），支持真实按钮聚光灯高亮、视口边缘自动翻转小箭头、键盘 `←`/`→`/`Esc` 导航与气泡内一键复制对话指令；移除占高度的静态折叠流程说明框。
- **Interactive Spotlight + Directional Arrow Coachmark Tour**: add a header **? Tour** trigger with one-time non-intrusive first-visit onboarding (`localStorage` persisted), live target spotlighting, auto-flipping directional arrows, keyboard `←`/`→`/`Esc` navigation, and inline 1-click prompt copy, replacing the static collapsible workflow box.

## 0.10.1 (2026-11-18)

- 同步 `@stardustlc/dsh-updates` 0.2.3：侧边栏工作台平时默认隐藏底部更新栏（零高度占用），仅在检测到兼容新版本或执行更新时浮现单行精简提示条；完整更新设置与检查入口统一保留在 DSH「插件」详情页底部。
- Sync `@stardustlc/dsh-updates` 0.2.3: keep the sidebar workbench update footer hidden by default when up-to-date, surfacing a single-line compact strip only for actionable updates or active jobs while retaining full controls in native Plugin Details.

## 0.10.0 (2026-11-18)

- 新增文献条目安全删除（`remove` 操作，支持单条与批量删除、二次确认弹窗、修订号 `409` 冲突保护与孤立原始源清理，删除后可干净重导）。
- 打通「DOI 核查 → 一键送入导入预览」流转，导入页新增「填入示例 DOI / BibTeX」零门槛按钮，并补充可折叠四步论文引用工作流与一键复制对话指令。
- Add atomic citation removal (`remove` action/operation with single & batch delete confirmation, `409` revision guards, and orphan source pruning).
- Add 1-click verified-DOI handoff from DOI Check to Import preview, a sample BibTeX/DOI starter button, and a collapsible 4-step workflow guide with copyable chat prompt chips.

## 0.9.4 (2026-11-18)

- 更新区底部新增克制、无打扰的 GitHub 点赞与问题反馈快捷链接，并完善中英文检索关键词。
- Add subtle, non-intrusive GitHub Star and issue feedback links in the update footer, and expand search keywords.

## 0.9.3 (2026-11-18)

- 同步 `@stardustlc/dsh-updates` 0.2.1：恢复 Suite 整包统一更新（移除独立拆包迁移），保留整包与独立插件的原地热更新与失败自动回滚。
- Sync `@stardustlc/dsh-updates` 0.2.1: restore unified Suite bundle updates (removing standalone conversion) while retaining in-place hot reload and automatic rollback.

## 0.9.2 (2026-11-18)

- 同步发布 0.9.0 原生引文工作台 UI v2 增强版（保留原有三栏布局与交互流程，含 5 套界面风格切换、柔和岩板深色模式与 DSH `>=0.2.2-rc.3` 深度适配）。
- Publish the enhanced 0.9.0 native citation workbench UI v2 release (preserving the original three-pane layout and workflows with five switchable styles, soft-slate dark mode, and DSH `>=0.2.2-rc.3` host integration).

## 0.9.0 (2026-11-18)

- 升级引文工作台 UI v2 并深度适配 DeepSeek Harness `>=0.2.2-rc.3`：新增 5 套可切换界面风格（原生清透 / 米白纸感 / Claude 暖书卷 / 8-Bit 像素 / 晴空薄荷）并支持跨插件同步，深色模式采用柔和透气岩板色（告别纯黑背景）。
- 接入宿主原生控件（延迟按需解析与弹窗样式同步）、窗口顶栏与侧栏安全留白、按钮按压与小图标微交互动效，以及 Cordis 4 `ctx.effect` 热重载卸载清理。
- Upgrade the citation workbench to UI v2 with deep DeepSeek Harness `>=0.2.2-rc.3` integration: add five switchable visual themes (`harness`, `cream`, `claude`, `pixel8bit`, `mint`) synced across plugins and a soft breathable slate dark mode instead of pitch black.
- Wire lazy native host UI primitives with portaled overlay sync, window frame clearances, tactile button and SVG icon micro-animations, reduced-motion support, and Cordis 4 `ctx.effect` unload cleanup.

## 0.8.1 (2026-11-17)

- 在工作台单独检查和安装兼容版本。自动安装默认关闭，可为该插件开启空闲时的稳定补丁更新。
- Check and install compatible versions separately from the workbench. Automatic installation is off by default. Enable it for this plugin to apply stable patches while idle.

## 0.8.0 (2026-11-16)

- 新版原生引文工作台包含格式与状态筛选、文献列表和详情三栏，支持在详情复制当前格式的引文或 BibTeX。窄屏可以在列表和详情之间切换。
- 新增 DOI 核查页，按首次出现的顺序向 Crossref 查询前 50 个唯一 DOI。导入页保留去重预览和冲突恢复，导出页支持按范围检查和下载。
- The native workbench has panes for format and status filters, the reference list, and details. Copy a formatted citation or BibTeX from the details pane. Narrow layouts let you switch between the list and details.
- The DOI check tab queries Crossref for the first 50 unique DOIs in order of appearance. The import tab previews duplicates and recovers from save conflicts. The export tab checks and downloads the chosen scope.

## 0.7.10 (2026-11-14)

- 适配 DSH 0.2.2-rc.3：最低 Harness 版本声明提升至 0.2.2-rc.3，运行时代码未变。
- Support DSH 0.2.2-rc.3: raise the minimum Harness declaration to 0.2.2-rc.3; runtime code is unchanged.

## 0.7.9 (2026-11-04)

- 同步共享界面：嵌入设置时继承宿主底色，输入框跟随主题，空状态保持可读宽度；新版 DSH 可显示插件设置图标。
- Align embedded surfaces, themed inputs, readable empty states and optional native settings icons.
- 新增 hideWorkbench 选项，保留工具、设置与更新控制。
- Add hideWorkbench while retaining tools, Settings and update controls.


## 0.7.8 (2026-10-30)

- 引文工作台：「引文与下载」页新增导出前检查（可切换全部 / 仅所选范围，显示范围条数、引文格式、缺标题 / 作者 / 年份条目数与完整备份范围），下载按钮改为工作台按钮并在空库时给出说明；冲突提示改用工作台状态组件并只保留一条恢复路径，冲突期间「保存所选」禁用并说明原因；补全进度条补上标签和除零保护，键盘聚焦轮廓改用主题强调色。
- Pre-export checks with explicit scope, conflict recovery that cannot resubmit a stale revision, labelled progress and theme-based focus rings in the reference workbench.

- 同步共享 workbench-ui v1.1：Page 外的 Empty / Dialog / Status 自带样式与 `.dshw` 主题作用域，Status 新增 warn 色调。
- Sync workbench-ui v1.1: Empty / Dialog / Status now carry their own styles and `.dshw` theme scope outside Page, and Status gains a warn tone.

## 0.7.7 (2026-10-30)

- 重整中英文首页：用途、三步流程图、安装入口与操作示例；详细配置与边界集中到完整说明。
- 保留下载统计、独立更新选择、问题反馈和贡献入口；原封面与运行功能保留。
- Refresh bilingual landing pages, workflow artwork, quick starts and reference navigation.


## 0.7.6 (2026-10-30)

- 原生插件列表与详情新增专门生成的鲸鱼娘图标：大头像、独立功能符号、透明留白，适合 30 / 36 px 显示；原封面保留。
- Add purpose-made whale-girl artwork with a distinct function emblem, transparent padding and small-size readability; preserve the original cover.


[返回简介](README.md) · [使用说明](docs/USAGE.md) · [验证记录](docs/VALIDATION.md)

[历史英文记录](docs/CHANGELOG.en.md)

## 0.7.5 (2026-10-29)

- 补齐中英文使用流程：准备、入口、具体操作与结果核对；新增累计 npm 下载徽章并保留月统计。
- Add practical getting-started workflows and lifetime npm download badges alongside monthly counts.

## 0.7.4 (2026-10-29)

- 同步仓库与 npm 的简明介绍、中英文 README 和反馈入口；本次为文档与包元数据更新。
- Sync npm descriptions and both README guides with the repository, including issue and pull-request links.

## 0.7.3 (2026-10-27)

- 修复分批更新时的新旧更新控件混用：保留原页面、草稿与安装保护，空闲后接管旧控制器，兼容旧入口。

## 0.7.2 (2026-10-27)

- 更新控件移至原有工作台或原生插件详情页底部；更新记录与选项原地展开，移除独立更新菜单与页面。
- 保留原页面操作与草稿，自动安装默认关闭；安装前确认，遇到未保存修改或运行任务时暂停。

## 0.7.1 (2026-10-27)

- Keep this component's own update entry visible when installed transitively through Suite. Confirm whole-Suite update scope before opening its controls.
- Keep automatic installation off by default and preserve independent installation behavior.

## 0.7.0 (2026-10-26)

- Add this plugin’s own update controls and independent preferences. Automatic installation stays off until explicitly enabled.
- Confirm manual installs, preserve local sources and disabled state, pause for tasks or unsaved changes, and use native DSH recovery without forced restarts.
- Require the public DSH 0.2.1-rc.3 update APIs; Suite components remain managed through Suite.

## 0.6.1（2026-10-26）

- 文献正文与标识符分开规范化：保留数学比较符、SICI DOI 和 URL 中的特殊字符。只在明确的元数据入口处理已知格式标签，BibTeX 导出可再次导入。
- Windows 回归 47 项通过、0 项跳过；宿主与未验收范围见[本次记录](docs/validation-0.6.1.md)。

## 0.6.0（2026-10-25）

- 引文主工作台，文献列表、元数据、来源与引文预览分栏；搜索与导入后的选中状态一致。
- 提供 DSH 原生侧栏入口，保留设置页；统一中英、深浅色、窄屏、键盘焦点与真实空/失败状态。
- 浏览器源码移至 templates/client.js、templates/panels/ 与共享组件，独立构建为 lib/client.js；移除重复的首次引导。
- 官方 DSH 0.2.1-rc.3 Web 逐项实际操作验收，账户模拟和未验收范围见 [工作台说明](docs/WORKBENCH.md)。

## 0.5.0（2026-10-17）

- 设置面板顶部新增「首次使用」分步引导：一次只讲一步，支持上一步/下一步/跳过，看完记在本机不再出现。
- 引导内容与该插件的实际用法一致；可在开发者工具里清掉 `dsh-first-run:dsh-cite:v1` 重新查看。
## 0.4.2 (2026-10-05)

- 保留 DOI 内合法的成对括号，正确剥除正文外层标点；Crossref 响应读取也受取消与超时控制。

## 0.4.1 (2026-10-03)

- 修复含多个出版社名称的 BibTeX 导出后再导入失败，保留出版社名称及原始来源。41 项 Windows 测试与真实下载文件的再导入通过。

## 0.4.0 (2026-10-03)

- 新增中文 / English 文献工作台和 `cite_batch`：DOI / BibTeX 批量导入、本地预览、选择保存、搜索及格式切换。原有五个工具保留。
- DOI 精确去重，缺少 DOI 时提示可能重复；原始来源随完整备份保留，BibTeX 导出使用唯一引用键。
- 在线补全需明确操作，只补空字段并保留差异；支持进度、取消及失败重试，文献库修订检查避免覆盖其他窗口的修改。
- 使用 Citation.js 的本地 BibTeX 解析器，限制输入和解析时间，不自动请求输入中的链接。
- 修复 MLA 机构名称与复合姓氏被按空格拆分的问题；Chicago note 保留名字、姓氏边界，英文缺失信息提示不再混入中文。
- 官方 DSH RC2 / 0.2.1-alpha.1 SDK、Windows 测试及真实浏览器导入、Crossref 查询、中英文切换和下载通过。原生桌面新界面尚未实际操作验收，见[验证记录](docs/VALIDATION.md)。

## 0.3.5 (2026-09-28)

- 更新官方 Harness 0.2.0-rc.1 的兼容声明和共同加载验证；运行时代码未变。验证范围见[验证记录](docs/VALIDATION.md)。

## 0.3.4 (2026-09-27)

修复 BibTeX 作者姓名顺序，保留复合姓氏；机构作者使用独立括号，避免被拆成人名。

## 更早的改动

完整历史可查阅 [GitHub 提交记录](https://github.com/STARDUSTLC666/dsh-cite/commits/master)。
