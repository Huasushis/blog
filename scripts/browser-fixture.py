# /// script
# requires-python = ">=3.10"
# dependencies = ["beautifulsoup4==4.14.3", "markdown-it-py==4.0.0", "mdit-py-plugins==0.5.0", "PyYAML==6.0.3"]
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
    source.write_text("""---
title: Markdown 排版验收（仅 CI）
---
## 公式与旁注
这里检查公式 $e^{i\\pi}+1=0$ 和第一条旁注。[^first]

第二次引用同一条旁注，不应创建重复编号。[^first] 另一条旁注检查较长的内容。[^second]

## 表格
| 名称 | 内容 | 备注 | 边界条件 |
| --- | --- | --- | --- |
| Markdown | 公式、表格、重复脚注 | 侧注与正文分开排版 | 窄屏表格在自身区域内横向滚动 |
| Typst | 保留原文排版能力 | 与 Markdown 使用同一阅读样式 | 页面本身不横向溢出 |

## 段落
这一页只用于远端验收，不出现在文章目录、搜索或正式部署中。

## 再次引用
脚注保持同一个目标。[^second]

[^first]: 第一条旁注，用于检查引用和弹窗。
[^second]: 这是一条更长的旁注。它与第一条旁注不应相互遮盖；在手机上点击引用后，应完整出现在可关闭的弹窗中。
""", encoding="utf-8")
    build_markdown(root / "_site")
    from homepage import render_reader
    output = root / "_site/BrowserCheck/index.html"
    output.write_text(render_reader(output.read_text(encoding="utf-8"), "/BrowserCheck/"), encoding="utf-8")

# Only the browser review copy contains these permutations. Reuse actual URLs,
# periods and paired images. No hypothetical posts go into the website or RSS.
# A second composition reuses the same rows and the existing archive cover component.
# It is deliberately confined to browser evidence, with no editorial picks in the site.
import json
from homepage import archive_card, collection, directory, icon

site = root / "_site"
all_entries = json.loads((site / "search.json").read_text(encoding="utf-8"))
recent = [p for p in all_entries if not p.get("pack")]
old = [p for p in all_entries if p.get("pack") and not p.get("packAbout")]
photos = [p for p in old if p.get("cover")]
picks = [photos[10], photos[3]]
others = [p for p in recent + old if p not in picks][:6]
aside = ''.join(archive_card(p, True, True) for p in picks)
split = f"""<style>
.columns {{ display:grid; grid-template-columns:minmax(0,1fr) 32%; gap:clamp(32px,4vw,64px) }}
.columns .strip {{ margin-top:16px; margin-bottom:16px }}
.columns .action {{ margin-left:auto }}
.columns .album {{ margin-bottom:24px; color:var(--muted); font-size:.83rem }}
.columns .album h3 {{ color:var(--ink) }}
.columns aside .strip {{ min-height:32px }}
.columns aside .strip h2 {{ font-size:1.23rem }}
.columns aside .strip .icon {{ font-size:.82em; color:var(--accent) }}
.columns aside .strip+div {{ border-top:1px solid var(--edge); padding-top:17px }}
@media(max-width:860px) {{
  .columns {{ display:block }}
  .columns aside .strip+div {{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px }}
  .columns .album h3 {{ font-size:.92rem }}
  .columns .album>div:last-child {{ padding-right:0 }}
  .columns .album .icon {{ display:none }}
}}
</style>
<div class="columns"><div><div class="strip"><h2>最近发布</h2>
<a class="action" href="/Topics/">{icon("hashtag")}按主题</a></div>
{collection(others)}<div class="pager"><a class="action" href="/Page/2/">更多文章 {icon("arrow-right")}</a></div></div>
<aside><div class="strip"><h2>{icon("bookmark")} 选读</h2></div><div>{aside}</div></aside></div>"""
examples = {
    "split": split,
    "packs": directory({"current": recent, "later": [p for p in old if p["date"].startswith("2024")],
                        "early": [p for p in old if p["date"].startswith("2023")]},
                       {"current":{"title":"大学"}, "later":{"title":"高中 · 下"}, "early":{"title":"高中 · 上"}}),
}
(site / "BrowserCheck" / "examples.json").write_text(json.dumps(examples, ensure_ascii=False), encoding="utf-8")
