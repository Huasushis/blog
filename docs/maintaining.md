# 构建和维护

[新建和预览](../README.md) · [写作](../PUBLISHING.md) · [语法](formats.md) · [部署工作流](../.github/workflows/deploy.yml)

## 从稿件到网页

| 文件 | 职责 |
| --- | --- |
| [build.py](../build.py) | Python 命令行入口，组织编译、构建和本地单篇预览。`check` 检查源稿配置，不代替编译。 |
| [authoring.py](../authoring.py) | 处理新建、旧模板字段、YAML、日期、头图、附件与冲突。 |
| [typst_backend.py](../typst_backend.py) | 调用 Typst 生成 HTML，根据编译器版本和依赖文件状态复用中间结果。 |
| [publishing.py](../publishing.py) | 发现文章，筛选草稿，解析 Markdown，生成文章数据。 |
| [homepage/reader.py](../homepage/reader.py) | 处理两种格式的编号、重复脚注和摘要。 |
| [homepage](../homepage/) | 生成导航、列表、阅读页、归档和 Atlas 数据。`assets/site.css` 与 `assets/site.js` 负责显示和交互。 |

修改 CSS 不需要改模板语法。旧 Typst 的 `config.typ` 控制中间模板，最终导航在 `homepage/__init__.py`。`.build-cache/typst` 存编译缓存，`_site/` 存公开产物。两者都不用提交。换字体、升级包或怀疑缓存时用 `uv run build.py build -f`。不要把含草稿的预览目录直接发到正式站。

## 搜索与分享预览

[页面元信息](../homepage/metadata.py)从 `config.typ` 读取 `website-title`、`author`、`description` 和 `website-url`。每个值单独一行，使用双引号。正式网址也用于预览构建中的 canonical、Open Graph 和结构化数据。它们不会指向临时的 Pages 域名。

- 普通文章和旧站快照都从最终记录生成标题、摘要和 `BlogPosting`。首页使用 `WebSite`，关于页使用 `ProfilePage`。文章可选 `seo_description`，站内列表继续使用 `description` 或摘录。
- `article:published_time` 来自文章的首次发布日期。正文入口文件的最后一次 Git 提交给出修改时间。快照不沿用迁移时间。无可靠时间的页面不写 `lastmod`。站点地图按 canonical 去重，忽略搜索页和草稿，分页保留独立地址。
- [分享图生成器](../homepage/share/)按原图内容复用相同图片。有头图时给原图居中取景，正文不变。无头图时用 `observatory.png` 和 [Typst 模板](../homepage/share/card.typ)排版，标题作为纯文本传入。极长标题只在图片里截短，页面中保留全名。方图和 4∶3 只保留插画。换插画时要同时核对构图、取景中心和 `ART_DESC`。
- `_site/share-images/` 属于构建输出。换头图或模板会改变文件名。正式重建清理不再使用的图，包括先前草稿独占的图片。旧链接在平台的缓存可能需要时间才刷新。Cloudflare Access 保护的预览页面可能只向外部抓取器返回登录页，可在 Actions 的 `site` 产物里确认生成的 HTML 和图片。

| 页面声明 | 本站提供的 JPEG |
| --- | --- |
| [Open Graph](https://ogp.me/) | 首选 1200 × 630，另列 800 × 800 作为备选，带尺寸与替代文字 |
| `twitter:card` 的大图 | 1200 × 600 |
| [文章结构化数据](https://developers.google.com/search/docs/appearance/structured-data/article?hl=zh-cn) | 1200 × 675、960 × 720、800 × 800 |

平台自行决定是否采用和怎样裁切。以上尺寸是本站的输出约定。构建在 CI 安装 Noto CJK，uv 按脚本声明安装 Pillow。验证时用 `uv run scripts/check_metadata.py` 检查实际 HTML、图像尺寸、JSON-LD、站点地图与草稿排除。

## 归档、搜索和文章坐标

`scripts/import_archive.py` 是高中旧站的一次性导入器，保留当年的渲染结果和图片。普通阶段归档只要按[写作手册](../PUBLISHING.md#按阶段归档)维护清单，保留原路径，不必重跑导入。另一个静态 HTML 快照可以在清单里指定 `snapshot`，其值是相对 `homepage/` 的文章 JSON 路径。快照的正文放在 `content/Archive/阶段名/`，元数据格式见 `archived-posts.json`。可选的 `taxonomy` 以包内相对网址为键，值为分类和标签列表。`thumbnails` 指向 `homepage/atlas/` 下的缩略图文件夹，`aliases` 将旧版短网址映射到包内相对路径。修改文章标题不会影响这些别名。搜索、选读和 Atlas 共用这份文章记录。改栏目时核对首页、分区页、搜索、读者页、坐标和订阅。RSS 目前只订阅 Blog。

`search.json` 含可见文章的正文纯文本。搜索时先匹配标题、分类、标签和正文，再用纯文本标出命中的上下文。图片内文字、数学图形和 PDF 不做 OCR。坐标入口为 `/Topics/Atlas/`，传统分类目录在 `/Topics/`。布局数据由 [atlas.py](../homepage/atlas.py) 生成，手动拖动只影响当前视图。

## 每周选读

`homepage/selection.py` 从整站有图文章选至多两篇。略过草稿、阶段 About、时间线首篇与当前置顶文章。每满三篇可有一个选读位。优先避开前四周出现过的文章。同周重建保留仍有资格的选择，文章删除或不再合格时补位。分页每页八篇，选读不改变时间线的先后关系。

1. 第一篇按上周末前 28 天的网页浏览量选。昨天权重为 1，每往前 7 天减半。加权总和取 `log(1 + x)`，再乘以 `0.25 + 0.75 × 2^(-文龄天数/180)`。没有有效统计或同分时优先当前分区，再取较新的文章。
2. 第二篇优先不同日期、不同主题和不同阶段，最后用本周一日期与文章地址的哈希打破平局。
3. `scripts/weekly.py` 读取正式站 `/featured.json` 的最近记录和 Cloudflare Web Analytics 的按日、路径汇总。结果留在构建环境的 `.build-cache/weekly.json`。公开的历史只存周一日期和入选网址的短哈希。浏览量不是读完人数。首次部署、权限不足、查询失败或结果截断时仍可生成站点。

## 部署和迁移到新账号

- 从仓库根目录运行。先在 `config.typ` 的 `website-url` 填写带 HTTPS 的根域名（如 `"https://example.org/"`）。页面地址、页眉域名、正式文章链接、RSS、统计和选读历史都从此处读取。替换个人内容、About、图片、归档清单、Typst 站点信息、首页与导航。用 `git grep -n -E 'huasushis\.net|Huasushis|myblog' -- '*.py' '*.typ' '.github'` 核对域名、文章链接、所有者和部署条件。移除不需要的高中数据及导入脚本，核对 Atlas 的分类映射。
- 默认分支上的计划每周一北京时间 09:31 触发。`main` 或 `master` 的推送按正式构建处理。`draft/**`、`codex/**` 构建含草稿。PR 事件只构建检查，不部署。实际线上分支须和 Pages 的生产分支一致。不要用两个生产分支。
- Fork 默认跳过部署。先在 Pages 创建支持 Direct Upload 的项目。把项目名写入 GitHub Actions 变量 `CF_PAGES_PROJECT`，账户 ID 和仅该账户的 Pages 编辑令牌分别写入 Secrets 的 `CLOUDFLARE_ACCOUNT_ID` 与 `CLOUDFLARE_API_TOKEN`。配置预览访问策略后再提交草稿。公开仓库的源码和构建产物另行可见。
- 选读统计是可选项。先启用 Web Analytics，在 Actions 仓库密钥 `CF_ANALYTICS_READ_TOKEN` 中单独保存账户分析读取令牌。账户授权范围大于单个主机，脚本只查指定域名。复制项目时调整工作流中统计步骤的仓库和分支条件，检查 `config.typ` 的正式域名。不要把密钥写入源文件、公开产物、命令行参数或日志。
- Actions 中查看 `Read aggregate article views and previous selections` 步骤。`Page aggregates available` 表示已读到页面统计，构建步骤的 `Article aggregates available` 表示有匹配的文章统计，`No article views` 表示该区间没有匹配条目，`permission unavailable` 表示需核对权限。轮换记忆从首次发布 `featured.json` 后生效。

## 回归检查

```sh
uv run build.py check
uv run build.py build -f
uv run scripts/check_metadata.py
uv run scripts/check_markdown.py
uv run scripts/check_markdown.py --packages
python scripts/test_preview_links.py
python scripts/test_selection.py
```

混合格式检查在临时目录运行，覆盖建稿、草稿隔离、跨页链接、公式、脚注、归档、头图和依赖变更。包测试首次运行需要联网。浏览器检查见 [工作流目录](../.github/workflows/)，在远端运行，下载产物核对电脑、手机、深色模式下的长公式、侧注、表格和正文搜索。测试样稿不进入部署目录。
