# Markdown 与 Typst 写作手册

[返回首页](../README.md) · [发布流程](../PUBLISHING.md) · [构建排错](maintaining.md)

## 文件结构

每篇只选一个正文入口。`Blog` 和 `Muse` 规则相同，短名决定网址。移动目录会改变旧链接。

```text
content/
  Blog/linear-map/
    index.md
    assets/figure.png
  Muse/music/
    index.typ
    post.yaml
    _parts/notation.typ
    assets/keys.jpg
```

下划线开头的路径用于私有辅助文件，不会作为可访问的静态附件复制。编译时仍可读入这些文件，内容可能进入网页。不要在公开仓库保存敏感资料。`assets/` 内的文件也会公开。

## 共用字段

Markdown 把 YAML 放在文首两行独立的 `---` 之间。Typst 把同一组字段放在 `post.yaml`，无需分隔线。默认示例可从 [examples](../examples) 复制。

| 字段 | 写法和效果 |
| --- | --- |
| `title` | 一行非空标题。含冒号或井号时用引号包裹。两种新模板都自动生成文章标题。 |
| `date` | ISO 8601 首次发表时间，建议写成 `"2026-04-12T14:00:00+08:00"`。不写偏移时按 UTC 解析。未来日期不会自动定时发布。 |
| `description` | 首页、分栏与归档优先显示此摘要。留空时截取首个可用段落，最多 84 个字符。复杂公式、脚注、代码或表格可能导致该段跳过，重要文章建议手写。 |
| `seo_description` | 可选。只为网页元信息、分享卡片和 RSS 单独写的摘要。省略会沿用 `description` 或正文摘录。 |
| `category` / `tags` | 例如 `数学`、`[线性代数, 几何]`。分类缺省为未分类，标签列表可以为空。 |
| `cover` / `cover_alt` | 例如 `assets/figure.png` 和可读替代文字。列表裁切为 3∶2，正文完整显示。双写在正文开头会重复。 |
| `place` / `timezone` | 地点可留空，时区默认 `Asia/Shanghai`。文章页不请求浏览器定位。 |
| `draft` | 布尔值。新建默认为 true，手写省略时按 false 处理。 |
| `publish` | false 会连草稿预览也排除，优先级高于 draft。 |
| `pinned` | true 会在当前文章里置顶。未设置或 false 时按日期排序。 |

不要给布尔值加引号。同目录 `post.yaml` 的字段会覆盖 Markdown 文件头和旧 Typst 字面字段。新 Markdown 文章建议只用文件头。

## 同一段话的两种写法

把下面的内容放在 Markdown 文件头之后。正文从二级标题起。

```markdown
## 有限和

当 $x < y$ 时。[^proof] 再次引用同一条证明。[^proof]

$$
\sum_{i=1}^n i = \frac{n(n+1)}2
$$

$$
\begin{pmatrix}1&2\\3&4\end{pmatrix}
$$

| 名称 | 数值 |
| --- | --- |
| 首项 | 1 |

[^proof]: 将序列倒序相加。

![线段](assets/figure.png)
```

新式 Typst 入口可以直接使用这个例子。图片需要自行放进 `assets/`，未准备图片时删去最后一行。

```typst
#import "/tufted-lib/article.typ": article, tufted
#show: article.with(yaml("post.yaml"))

== 有限和

当 $x < y$ 时。#footnote[将序列倒序相加。]<proof>
再次引用同一条证明。#footnote(<proof>)

$ sum_(i=1)^n i = (n(n+1))/2 $

$ mat(1, 2; 3, 4) $

#table(columns: 2, [名称], [数值], [首项], [1])
#image("assets/figure.png", alt: "线段")
```

- 两种格式都以原生语法写脚注。重复引用共用一条注释。宽屏点击编号会定位并短暂高亮对应的旁注，点击旁注编号会回到刚才的引用处。窄屏点击编号会从底部展开注释，轻触空白处或右上角的关闭图标即可收起。只有整条注释都是网址时，域名和路径才会分行显示。带标题的链接和说明文字保留原貌。禁用脚本时仍能沿锚点到文末阅读。Typst 的 `#tufted.margin-note[说明]` 仍可用作无编号旁注。
- 正文图片和头图可点开查看全图，带链接的图片保留原有跳转。电脑可单击切换大小、滚轮缩放、拖动平移。手机可双击切换大小、双指缩放、单指平移。键盘可用 `+`、`-` 和方向键，按 `0` 查看全图，按 `Esc` 退出。
- Markdown 使用 markdown-it-py 的 CommonMark、表格和脚注插件。美元分隔的 TeX 由本站托管的 MathJax 在浏览器生成 SVG，需要 JavaScript。独立公式的双美元符各占一行。不要假定完整 LaTeX 文档、任意宏包、Obsidian 双链或 MDX 可以直接运行。允许原始 HTML，只编译可信稿件。
- Typst 由 CLI 在构建时生成 HTML。数学表达式由 Typst 自己排版为 SVG。块公式两端美元符内有空格，默认带编号。数学语法、字形和自动编号与 MathJax 有区别。长公式在自身区域内滚动。
- Typst 旧文的 `#import "../index.typ": template, tufted` 和 `#show: template.with(...)` 可以保留。旧解析器只识别直接写出的字符串标题、摘要、时间。计算出来的元数据请放入 `post.yaml`。若迁移到新模板，删除重复的一级标题，并把旧字段转入 YAML。

## 使用 Typst Universe

`@preview` 是 Typst 包命名空间，和网站的草稿状态无关。用明确版本导入，首次构建需要能下载包。站点使用实验性的 [Typst HTML 导出](https://typst.app/docs/reference/html/)，包能编译为 PDF 并不能保证它支持 HTML。

| 已测组合 | 检查 |
| --- | --- |
| Typst 0.14.2 与 `@preview/merman:0.1.0` | 《算力浪潮与相关产业》中的两个 Mermaid 图输出为嵌入式 SVG。原稿有完整的 show rule。 |
| Typst 0.14.2 与 [CeTZ 0.4.2](https://typst.app/universe/package/cetz/0.4.2/) | [最小图形](../examples/packages/cetz.typ) 用 `html.frame` 导出内联 SVG。运行 `uv run scripts/check_markdown.py --packages` 可复测。 |

图形排版可局部使用 [html.frame](https://typst.app/docs/reference/html/frame/)。整篇包进图形会让文字失去搜索和语义结构。分页、页眉页脚、跨页布局等 PDF 专用效果请另做 PDF 附件。包升级先在草稿分支试编，确认日志、图片、公式、深色模式和手机阅读效果。安装版本、系统字体或编译参数变化后用 `uv run build.py build -f` 强制重建。
