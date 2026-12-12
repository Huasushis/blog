# /// script
# requires-python = ">=3.10"
# dependencies = ["beautifulsoup4==4.14.3", "markdown-it-py==4.0.0", "mdit-py-plugins==0.5.0", "PyYAML==6.0.3", "Pillow==12.1.1"]
# ///
"""Disposable Markdown fixture; only generated in the remote QA build."""
import os
import sys
import tempfile
from pathlib import Path

if os.environ.get("GITHUB_ACTIONS") != "true":
    raise SystemExit("Only run in the remote browser review workflow.")
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from publishing import build_markdown

with tempfile.TemporaryDirectory(prefix="browser-markdown-") as folder:
    os.chdir(folder)
    source = Path("content/BrowserCheck/index.md")
    source.parent.mkdir(parents=True)
    source.write_text(r"""---
title: Markdown 排版验收（仅 CI）
---
## 公式与旁注
这里检查公式 $e^{i\pi}+1=0$ 和第一条旁注。[^first]

第二次引用同一条旁注，不应创建重复编号。[^first] 另一条旁注检查较长的内容。[^second]

$$
\sum_{i=1}^{n} i=\frac{n(n+1)}{2},\quad x<y
$$

$$
\begin{pmatrix}1&2\\3&4\end{pmatrix}
$$

$$
a_1+a_2+a_3+a_4+a_5+a_6+a_7+a_8+a_9+a_{10}+a_{11}+a_{12}+a_{13}+a_{14}+a_{15}
$$

## 表格
| 名称 | 内容 | 备注 | 边界条件 |
| --- | --- | --- | --- |
| Markdown | 公式、表格、重复脚注 | 侧注与正文分开排版 | 窄屏表格在自身区域内横向滚动[^second] |
| Typst | 保留原文排版能力 | 与 Markdown 使用同一阅读样式 | 页面本身不横向溢出 |

## 段落
这一页只用于远端验收，不出现在文章目录、搜索或正式部署中。

## 再次引用
脚注保持同一个目标。[^second]

[^first]: 第一条旁注，用于检查引用和弹窗。
[^second]: 这是一条更长的旁注。它与第一条旁注不应相互遮盖；在手机上点击引用后，应能读到这条旁注，关闭后应保持阅读位置。[带标题的链接](https://example.org/note)
""", encoding="utf-8")
    build_markdown(root / "_site")
    from homepage import render_reader
    output = root / "_site/BrowserCheck/index.html"
    output.write_text(render_reader(output.read_text(encoding="utf-8"), "/BrowserCheck/"), encoding="utf-8")

    # Use the same formulas, reference pattern and table as in Markdown.
    import subprocess
    typ = root / "_site/TypeCheck"
    typ.mkdir(exist_ok=True)
    source_typ = typ/"check.typ"
    source_typ.write_text(r"""#import "/config.typ": template, tufted
#show: template.with(title: "Typst 公式验收")
= Typst 公式验收
== 公式与旁注
这里检查公式 $e^(i pi)+1=0$ 和第一条旁注。#footnote[第一条旁注，用于检查引用和弹窗。]<first>
第二次引用#footnote(<first>)。另一条旁注#footnote[第二条较长的旁注。]<second>。
$ sum_(i=1)^n i = (n(n+1))/2, quad x < y $
$ mat(1, 2; 3, 4) $
$ a_1+a_2+a_3+a_4+a_5+a_6+a_7+a_8+a_9+a_10+a_11+a_12+a_13+a_14+a_15 $
#table(columns: 2, [名称], [说明], [Typst], [表格中的引用#footnote(<second>)])
""", encoding="utf-8")
    target = typ/"index.html"
    subprocess.run(["typst","compile","--root",str(root),"--features","html","--format","html",
                    str(source_typ),str(target)],check=True,timeout=45)
    source_typ.unlink()
    target.write_text(render_reader(target.read_text(encoding="utf-8"), "/TypeCheck/"),encoding="utf-8")

# Only the browser review copy contains these permutations. Reuse actual URLs,
# periods and paired images. No hypothetical posts go into the website or RSS.
import json
from homepage import directory, reading_list

site = root / "_site"
all_entries = json.loads((site / "search.json").read_text(encoding="utf-8"))
recent = [p for p in all_entries if not p.get("pack")]
old = [p for p in all_entries if p.get("pack") and not p.get("packAbout")]
photos = [p for p in old if p.get("cover")]
plain = next(p for p in old if not p.get("cover"))
mixed = [photos[0], recent[0], photos[1], plain, *photos[2:5], recent[1]]
examples = {
    "mixed": reading_list(mixed, 1),
    "packs": directory({"current": recent, "later": [p for p in old if p["date"].startswith("2024")],
                        "early": [p for p in old if p["date"].startswith("2023")]},
                       {"current":{"title":"大学"}, "later":{"title":"高中 · 下"}, "early":{"title":"高中 · 上"}}),
}
(site / "BrowserCheck" / "examples.json").write_text(json.dumps(examples, ensure_ascii=False), encoding="utf-8")
