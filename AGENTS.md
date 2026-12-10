# 写作与维护

这是 huasushis.net 主站，重点是数理、技术及正式文章；Muse 保留，高中归档是历史内容专区，Meta 保持独立。

- 先读 PUBLISHING.md。AI 写稿时使用 draft/主题 分支，在 PR 中给出自动部署预览链接、改动摘要及待核实事实。
- 支持 content/Blog/slug/index.md 或 index.typ；Muse 同理。Typst 元数据写 post.yaml；图片在文章自己的 assets/。
- 不自动编造发布日期、发布地点或引用。分类和标签使用文稿内容，保持已有命名一致。
- 当前首页桌面采用大图在侧的 B 布局，手机采用文章优先的 A 布局。灯塔图链接高中省选游记，不作算力文章的封面。
- 文章按置顶优先、首次发布日期倒序展示；高中归档不抢占新文章位置。修改排序须说明。
- 不主动改换作者选定的风格。涉及前端取舍先给真实内容的桌面和手机截图。
- 作者明确要求发布后，把 draft 改为 false 并合并到 main。普通分支预览公开可访问，不适合隐私文章。
- 验证：uv run build.py build -f；uv run scripts/check_markdown.py。涉及阅读页时检查表格、侧注、手机脚注及图片。
