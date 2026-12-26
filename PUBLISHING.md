# 写作与发布

把初稿交给能连接此仓库的 AI；AI 写好后，直接给你这一篇文章的预览链接。你可以在对话里提出修改，也可以在线编辑原文；满意后说“发布”，AI 完成发布并返回正式文章链接。

作者不用操作分支、Pull Request 或构建页面。这些步骤由 AI 处理。单篇预览直接打开文章，不要求从首页寻找；整站预览只用于改版验收。

同一篇稿件保留原分支和文章路径。工作流优先给出固定的分支预览地址，修改后等部署成功再刷新原链接。若 Cloudflare 只返回单次部署地址，AI 需要在每次修改后给出本次的新链接。正式发布后使用 huasushis.net 上的文章地址。

主站 GitHub 仓库目前公开，草稿分支里的原文和附件也可见。Cloudflare Access 只保护网页预览。涉及隐私的稿件请用 Meta 的受保护文章流程。

[语法与包示例](docs/formats.md)包括两种脚注、数学、表格、头图与 Typst 外部包。摘要优先使用 `description`，省略时从正文提取一段可独立阅读的原文。纯图或纯公式文章请手填。搜索正文时会显示命中位置附近的原文。

## Markdown

新文章放在 `content/Blog/文章名/index.md`。Muse 使用 `content/Muse/文章名/index.md`。图片放在文章自己的 `assets/` 目录。

```markdown
---
title: 文章标题
description: 摘要
date: 2026-12-10T20:00:00+08:00
category: 数学
tags: [代数, 音乐]
place: 合肥
timezone: Asia/Shanghai
draft: true
pinned: false
---

正文支持表格、脚注和公式。
```

`draft: true` 只在草稿分支预览中显示。正式发布时把它改成 `false`。默认按首次发布日期排序，`pinned: true` 的文章优先。分类和标签自动生成。Blog、Muse、历史归档各自保留入口。

## Typst

新稿复制 [examples/typst](examples/typst/) 两个文件。标题、摘要、日期及其他元数据写在 `post.yaml`，`index.typ` 只写模板入口与正文。旧稿的 `template.with(...)` 可以保留，改用新入口时把元数据一起移到 YAML，避免维护两份。

## 可选头图

Markdown 在文首的 YAML 中写，Typst 在同目录的 `post.yaml` 中写。文件放在本篇文章的 `assets/` 下，文件名可以用中文。

```yaml
cover: assets/海边.jpg
cover_alt: 海堤尽头的灯塔
```

没有头图就省略这两个字段。列表缩略图按 3∶2 居中裁切，阅读页显示完整图片。正文开头不用再插一次相同的图。可用 JPG、PNG、WebP、GIF 或 AVIF。构建会检查文件是否存在、能否公开以及路径是否留在本篇附件目录中。

## 分享文章

不需要为每个平台单独传图。文章有 `cover` 就沿用头图，最好把重要内容留在中央，`cover_alt` 写画面说明。没有头图时，横图会把文章标题排在默认插画旁边，方图单独取景。站内列表不会因此多出头图。

搜索和分享默认沿用文章摘要。需要一个更完整的说明时，可在 Markdown 文件头或 Typst 的 `post.yaml` 中写 `seo_description`。这会更新网页元信息和 RSS，站内列表摘要与正文保持原样。[查看尺寸和排查办法](docs/maintaining.md#搜索与分享预览)。

## 系列

把系列名称、篇目和顺序告诉 AI 即可。例如“给《线性映射》建一个分章系列，把这篇插到第二章后面”，或者“把这篇也放进乐理专题”。同一篇可以加入多个系列，原网址、栏目、归档和首页排序保持不变。

手动操作时在 [homepage/series.yaml](homepage/series.yaml) 写一次清单。下例的文章路径需要换成实际站内路径。

```yaml
linear-maps:
  title: 线性映射
  mode: book
  draft: true
  articles:
    - /Blog/vector-spaces/
    - /Blog/kernels/

music:
  title: 乐理笔记
  mode: topic
  draft: true
  articles:
    - /Muse/intervals/
    - /Blog/frequencies/
```

- 系列地址由开头的小写英文、数字和连字符组成。例如 `linear-maps` 对应 `/Series/linear-maps/`。改显示名只需改 `title`。可用 `description` 添加一段自己的简介。
- 分章系列用 `book`。按阅读顺序排列 `articles`。中途插章只需插入一行，构建时按可见篇目重排章号和前后链接。
- 长期专题用 `topic`。每次收录文章时追加原文路径，页面按首次发布时间倒序排列。全部文章都没有头图时显示紧凑列表。
- Blog、Muse、旧站快照可混排。写文章的站内规范路径，包括首尾斜线。中文可直接写，含特殊符号时给整行路径加引号。同一系列中一篇只填一次。
- 运行 `uv run build.py check` 检查路径。用 `uv run build.py build --drafts` 查看草稿版。系列清单的 `draft: true` 仅隐藏系列关系，原文可见性另由每篇自己的发布设置决定。正式站不显示草稿篇目、空系列和只含草稿的系列。发布系列时将该系列的 `draft` 改成 `false`。
- `/Series/` 是总目录。目录里有可见系列时，首页「按分类」旁边、文章页和 Muse 栏目页都会出现入口。读者也能从单篇文章标题下方直接回到所属系列。

## 按阶段归档

归档只在作者指定时进行。给 AI 阶段名称和文章范围，核对入选清单后把文章的原网址列到 [homepage/archives.yaml](homepage/archives.yaml)。例如，以下示意把两篇文章收进一个包。

```yaml
university:
  title: 大学
  articles:
    - /Blog/2026-08-24computewaves/
    - /Muse/2026-03-04-breakfastchange/
```

这段示例没有启用。每个包用独立的英文短名，目录地址为 `/Archive/短名/`。已有的高中快照另带可选的 `about` 链接。每篇只进一个包，原文件和永久链接留在原处。移出清单即可回到原分区。空包不出现在目录。年份、篇数、示例图片、搜索范围和归档顺序从实际可见文章生成。

首页先排当前文章，置顶优先，同组按首次发表时间倒序。其后接所有已归档文章，按首次发表时间倒序。每页 8 篇，归档里的 About 不计入。电脑第一页的选读从全部合格文章中选取，首篇和当前置顶文留在左栏。手机按时间线往下读。详见[选读规则](docs/maintaining.md#每周选读)。

## AI 工作约定

AI 在 `draft/文章名` 分支提交正文和图片，管理 Pull Request 并等待自动部署成功。工作流 Summary 输出具体文章链接；AI 验证页面后，直接交付该链接，不把 workflow 页面或站点首页当作日常预览入口。后续修改继续由 AI 提交并验证，只有作者明确要求发布后才合并。地点由作者提供，更新时间由 Git 历史生成。

## 本地预览

```sh
uv run build.py new Blog/linear-map --title "线性映射" --format md
uv run build.py check
uv run build.py preview Blog/linear-map
```

已有文章跳过第一条。Typst 使用 `--format typ`。服务运行时可在另一个终端用 `uv run build.py build --drafts` 更新文件，刷新单篇链接。正式输出用 `uv run build.py build -f`。
