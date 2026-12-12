# 前端检查清单

## 整体审阅

- 对照[高中博客](https://huasushis.vercel.app/)和原来的 [Hexo Redefine](https://redefine.ohevan.com/archives/) 看完整页面。作者撤回旧的分屏方案。优先参考 [Tania Rascia](https://tania.dev/) 的整站布局，已按作者 C ＞ A ＞ B ＞ D 的顺序保留顶部导航和横排封面。使用 [MIT 源码](https://github.com/taniarascia/taniarascia.com/tree/eb61b7f11a2d32dac73db123fd072b9e6a3641e7) 的色板、导航风格和 4 个像素图标。许可在 `assets/vendor/tania/LICENSE.txt`。星空头像来自[高中站原头像](https://picx.zhimg.com/v2-9e83e1fd23eccdb98450679841a3a4bc_xll.jpg)。背景和外部封面的原始 URL 在 `content/Archive/assets/remote/sources.json`。Font Awesome Free 7.3.1 保留 SVG 署名及随附许可。
- 同时交付桌面、窄屏真实截图与可点击预览。走过首页、文章、Muse、搜索、主题、高中归档、旧文、两版关于，一次审阅整体风格。视觉确认由作者决定。
- 同一张封面、标题、日期和动作打开同一篇文章。读者应能直接辨认哪些地方可点击。参考[接近性原则](https://www.nngroup.com/articles/gestalt-proximity/)和[可用性启发式原则](https://www.nngroup.com/articles/ten-usability-heuristics/)。
- 检查各页导航的顺序、字号、高度、当前页、图标与反馈。依据 [WCAG 一致导航](https://www.w3.org/WAI/WCAG22/Understanding/consistent-navigation.html) 和 [Web Interface Guidelines](https://vercel.com/design/guidelines) 逐页核对。

## 行为和阅读

- 仅用键盘走完菜单、搜索、年份切换、目录、脚注和关闭。焦点可见，图标有可读名称，Escape 关闭展开层。手机按钮至少留出 44 像素的触控空间。切换主题再进入另一页，检查对比度。
- 对照原始封面字段和文章路径。首页与高中归档的封面等比居中裁切成统一的 3∶2，正文和放大时显示原始比例。检查全图、缺图的原始文章、PDF、长标题、正文公式、代码、表格内部横向滚动、侧注无重叠。新文章沿用置顶和日期顺序，不借用归档图片。
- 检查图片按原比例适应窗口，四周不出现弹窗边框或标题栏。用宽幅 SVG 和归档照片试滚轮、拖动、双指缩放和键盘，关闭后焦点回到原图，阅读位置不变。
- 在 Markdown 和 Typst 分别点击同一脚注的第二个引用及表格内的引用。宽屏应能定位并短暂高亮旁注，点回时高亮刚才用的编号。窄屏应能在原处阅读和收起长注，不遮挡关闭控件。
- 检查阻断外部脚本、样式、字体后的可用性，检查慢网和空结果。尊重减少动态效果偏好，避免实时全屏模糊。参考[动画性能指南](https://web.dev/articles/animations-guide)和 [Gwern 悬停预览源码](https://github.com/gwern/gwern.net/blob/master/js/popups.js)。
- 在 GitHub Actions 运行 `Remote browser review`。查看实际截图、报告及失败时的现场。页面功能通过和视觉认可分别记录。每组只开一页，切换不超过 20 次，设置超时。
