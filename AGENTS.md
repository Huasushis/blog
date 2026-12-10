# 写作与维护

这是 huasushis.net 主站，重点是数理、技术及正式文章；Muse 保留，高中归档是历史内容专区，Meta 保持独立。

写作、文章修改、预览或发布任务，先读 [.agents/skills/huasushis-publish/SKILL.md](.agents/skills/huasushis-publish/SKILL.md)。其中列明所需信息、默认值、确认边界和配置处理；只访问 GitHub 的 AI 也按此文件执行。

- 保留作者原有语气；未经要求，不在正文或页面中添加 AI 操作说明、提示词、总结套话或自我解释。写作与发布流程只放仓库文档。
- 先读 PUBLISHING.md。作者只需要交初稿、查看当前文章、提出修改和确认发布。分支、PR、构建全部由 AI 处理，不能要求作者去 workflow 或首页寻找预览。
- AI 写稿时使用 draft/主题 分支。部署后验证当前文章，直接交付该文章的完整 URL（不是整站首页），再给简短的改动摘要及待核实事实。
- 支持 content/Blog/slug/index.md 或 index.typ；Muse 同理。Typst 元数据写 post.yaml；图片在文章自己的 assets/。
- 不自动编造发布日期、发布地点或引用。分类和标签使用文稿内容，保持已有命名一致。
- 当前首页桌面采用大图在侧的 B 布局，手机采用文章优先的 A 布局。灯塔图链接高中省选游记，不作算力文章的封面。
- 文章按置顶优先、首次发布日期倒序展示；高中归档不抢占新文章位置。修改排序须说明。
- 不主动改换作者选定的风格。涉及前端取舍先给真实内容的桌面和手机截图。
- 作者明确要求发布后，把 draft 改为 false 并合并到 main。主站不承载私密文章。预览目前受 Cloudflare Access 保护；交付前确认实际访问状态，不擅自解除保护。
- 验证：uv run build.py build -f；uv run scripts/check_markdown.py。涉及阅读页时检查表格、侧注、手机脚注及图片。
