# 新子文鉴 · huasushis.net

[主站](https://huasushis.net/) · [写作手册](PUBLISHING.md) · [语法与包](docs/formats.md) · [构建和部署](docs/maintaining.md) · [English](README_en.md)

这是我的个人站点和构建程序。文章用 Markdown 或 Typst 写，按目录生成固定网址。Python 负责收稿、校验、调用 Typst、生成目录和搜索索引。浏览器读取静态页面。没有数据库或必须常驻的 Node 服务。Meta 独立维护。

## 写第一篇

本地需要 [uv](https://docs.astral.sh/uv/) 和 [Typst CLI](https://github.com/typst/typst/releases/tag/v0.14.2)。CI 用 Typst 0.14.2。Python 版本至少 3.10，建议 3.12。uv 会按脚本开头锁定的版本装 Python 依赖。中文排版建议安装 Noto CJK 字体。

```sh
git clone https://github.com/Huasushis/blog.git
cd blog
uv run build.py new Blog/linear-map --title "线性映射" --format md
```

编辑 [content/Blog](content/Blog) 下刚生成的 `linear-map/index.md`，然后运行

```sh
uv run build.py check
uv run build.py preview Blog/linear-map
```

浏览器直接打开 `http://127.0.0.1:8000/Blog/linear-map/`。底层会构建站点以解析跨文章链接。改好再开一个终端执行 `uv run build.py build --drafts`，刷新文章即可。按 Ctrl+C 结束服务。只要地址可以加 `--no-open`。

Typst 的对应流程如下。命令生成 `index.typ`、`post.yaml` 和空的 `assets/`。标题、日期和分类只写在 YAML 中。

```sh
uv run build.py new Muse/music --title "乐理笔记" --format typ
uv run build.py preview Muse/music
```

两种格式都默认 `draft: true`。创建时间只是草稿的初始日期。准备发布时核对 `date`，改为 `draft: false`，再提交给正式分支。改旧文保留首次发表时间。不要在一个目录同时放两种正文。

## 只用 GitHub

1. 从默认分支建 `draft/linear-map`，在 GitHub 网页或 github.dev 中复制 [Markdown 示例](examples/markdown/index.md) 到 `content/Blog/linear-map/index.md`。Typst 请一起复制 [两个文件](examples/typst/)。
2. 修改并提交到草稿分支。Actions 的 **Build and publish → Summary → 单篇文章预览** 会列出实际变化的文章。只有本仓库配置好 Pages 时才会生成在线预览。
3. 继续提交到同一分支。确认正式发布后再修改草稿状态、合并到 main。GitHub 公开仓库的分支和附件也公开，预览登录保护无法隐藏源稿。

让 AI 代办时，交给它[仓库约定](AGENTS.md)和初稿即可。它应直接返回单篇链接。

## 项目地图

| 想做的事 | 入口 |
| --- | --- |
| 编辑专业文章、随笔、个人介绍 | [Blog](content/Blog)、[Muse](content/Muse)、[About](content/About/index.typ) |
| 找表格、公式、脚注、头图、外部包示例 | [语法对照和兼容范围](docs/formats.md) |
| 新建分章系列或长期专题 | [系列清单](homepage/series.yaml)和[写作步骤](PUBLISHING.md#系列) |
| 按人生阶段收录旧文章 | [归档清单](homepage/archives.yaml)和[操作说明](PUBLISHING.md) |
| 改字段校验、新建命令或编译缓存 | [authoring.py](authoring.py)、[typst_backend.py](typst_backend.py) |
| 改 Markdown 解析、索引和站点页面 | [publishing.py](publishing.py)、[homepage](homepage/)、[样式](assets/site.css) |
| 改分享卡片、搜索摘要或站点地图 | [图片比例与规则](docs/maintaining.md#搜索与分享预览)、[模板](homepage/share/card.typ)、[字段](docs/formats.md#共用字段) |
| 了解文章坐标、首页排序和发布流程 | [维护文档](docs/maintaining.md) |
| 接入自己的域名、复现测试 | [部署与验收](docs/maintaining.md)、[工作流](.github/workflows/) |

```sh
uv run build.py build -f
uv run scripts/check_markdown.py
uv run scripts/check_markdown.py --packages
python scripts/test_preview_links.py
```

`_site/` 是构建结果，`.build-cache/` 是本地编译缓存。两者都可能包含草稿，不要提交。只部署干净的正式构建产物。

## 来源

代码沿用 [Tufted Blog Template](https://github.com/Yousa-Mirage/Tufted-Blog-Template) 的部分模板和工具，保留 [MIT 许可](LICENSE)。像素图标和部分样式来自 [Tania Rascia](assets/vendor/tania/LICENSE.txt)，另见 [MathJax](assets/vendor/mathjax/LICENSE)、[Tufte](assets/vendor/tufte/LICENSE) 和 [Font Awesome](assets/icons/Font-Awesome-LICENSE.txt) 的许可。文章、人物、头像和归档图片的使用权请分别确认。复制建站程序时应替换个人内容。

[上游历史记录](CHANGELOG.md)记录继承的模板版本。本项目当前命令以 `uv run build.py --help` 和本页为准。
