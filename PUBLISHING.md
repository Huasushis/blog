# 写作与发布

AI 或作者在 `draft/文章名` 分支写稿，推送后 GitHub Actions 自动构建并发布 Cloudflare 预览。打开 workflow 的 Summary 查看预览链接。作者可以在 GitHub 在线编辑文件，提交后预览自动更新。确认后合并 Pull Request 到 `main`，现有工作流自动发布主站。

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

继续使用 `index.typ` 和现有模板。在同一文件夹的 `post.yaml` 写分类、标签、地点、时区、草稿和置顶状态。标题、摘要、首次发布日期仍可来自 `template.with(...)`。

## AI 工作约定

在草稿分支提交正文和图片，然后创建 Pull Request。写明修改内容、待作者确认的事实及预览地址。作者明确要求发布后再合并。地点由作者提供，更新时间由 Git 历史生成。

## 本地预览

```sh
uv run build.py build
uv run build.py preview
```
