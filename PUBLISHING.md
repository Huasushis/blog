# 写作与发布

把初稿交给能连接此仓库的 AI；AI 写好后，直接给你这一篇文章的预览链接。你可以在对话里提出修改，也可以在线编辑原文；满意后说“发布”，AI 完成发布并返回正式文章链接。

作者不用操作分支、Pull Request 或构建页面。这些步骤由 AI 处理。单篇预览直接打开文章，不要求从首页寻找；整站预览只用于改版验收。

同一篇稿件保留原分支和文章路径。工作流优先给出固定的分支预览地址，修改后等部署成功再刷新原链接。若 Cloudflare 只返回单次部署地址，AI 需要在每次修改后给出本次的新链接。正式发布后使用 huasushis.net 上的文章地址。

主站 GitHub 仓库目前公开，草稿分支里的原文和附件也可见。Cloudflare Access 只保护网页预览。涉及隐私的稿件请用 Meta 的受保护文章流程。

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

AI 在 `draft/文章名` 分支提交正文和图片，管理 Pull Request 并等待自动部署成功。工作流 Summary 输出具体文章链接；AI 验证页面后，直接交付该链接，不把 workflow 页面或站点首页当作日常预览入口。后续修改继续由 AI 提交并验证，只有作者明确要求发布后才合并。地点由作者提供，更新时间由 Git 历史生成。

## 本地预览

```sh
uv run build.py build
uv run build.py preview
```
