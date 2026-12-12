# /// script
# requires-python = ">=3.10"
# dependencies = ["beautifulsoup4==4.14.3", "markdown-it-py==4.0.0", "mdit-py-plugins==0.5.0", "PyYAML==6.0.3"]
# ///
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from bs4 import BeautifulSoup

original=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix="blog-check-") as folder:
    root=Path(folder)
    for name in ("build.py","publishing.py","config.typ"):
        shutil.copy2(original/name,root/name)
    for name in ("tufted-lib","homepage","assets"):
        shutil.copytree(original/name,root/name,ignore=shutil.ignore_patterns("__pycache__"))
    for name in ("index.typ","Blog/index.typ","Muse/index.typ","imgs/siteicon.svg"):
        dest=root/"content"/name
        dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(original/"content"/name,dest)
    post=root/"content/Blog/markdown-check"
    post.mkdir()
    (post/"assets/deep/nested").mkdir(parents=True)
    (post/"assets/test.txt").write_text("draft-only-asset")
    (post/"assets/deep/nested/test.txt").write_text("nested-draft-only-asset")
    shutil.copy2(original/"assets/hs-avatar.jpg",post/"assets/头 图.jpg")
    typ = root/"content/Muse/test-typst"
    (typ/"assets").mkdir(parents=True)
    shutil.copy2(original/"assets/hs-avatar.jpg",typ/"assets/cover.jpg")
    (typ/"index.typ").write_text("""#import "../index.typ": template
#show: template.with(title: "Test", date: "2026-01-01T00:00:00+08:00")
= Test

Typst fixture
""",encoding="utf-8")
    (typ/"post.yaml").write_text("cover: assets/cover.jpg\ncover_alt: Typst test photo\n")
    (root/"homepage/archives.yaml").write_text("""first:
  title: One
  articles: [/Muse/test-typst/]
second:
  title: Two
  articles: [/Blog/markdown-check/]
""")
    for i in range(7):
        item = root/f"content/Blog/test-{i}"
        item.mkdir()
        (item/"index.md").write_text(f"---\ntitle: Item {i}\ndate: 2025-05-0{i+1}\ndraft: true\n---\nExample.")
    (post/"index.md").write_text(r"""---
title: Markdown verification fixture
description: Build verification
date: 2026-12-10T20:00:00+08:00
draft: true
category: 数学
tags: [代数]
cover: assets/头 图.jpg
cover_alt: Markdown test photo
---

正文与脚注[^note]。

再次引用同一个脚注[^note]，不应产生重复的侧注。

| A | B |
|---|---|
| 1 | 2 |

$x^2$ 与

$$
\sum_{k=1}^n k
$$

[^note]: Footnote text.
""",encoding="utf-8")
    env=os.environ.copy()
    env["SITE_PREVIEW"]="true"
    env["PYTHONUTF8"]="1"
    def build():
        result=subprocess.run([sys.executable,"build.py","build"],cwd=root,env=env,capture_output=True,text=True,encoding="utf-8")
        assert result.returncode==0,result.stdout+result.stderr
    build()
    output=root/"_site/Blog/markdown-check/index.html"
    soup=BeautifulSoup(output.read_text(encoding="utf-8"),"html.parser")
    assert soup.select_one("table")
    assert soup.select_one(".marginnote").get_text().strip()=="Footnote text."
    assert len(soup.select(".footnote-ref-link")) == 2
    assert len(soup.select(".marginnote")) == 1
    assert not soup.select("p .marginnote, td .marginnote")
    assert soup.select_one(".math").get_text().startswith("\\(")
    assert soup.select_one(".draft-banner")
    assert "Markdown verification fixture" in (root/"_site/index.html").read_text(encoding="utf-8")
    assert (root/"_site/Blog/markdown-check/assets/deep/nested/test.txt").exists()
    assert soup.select_one("article img.original")["alt"]=="Markdown test photo"
    assert (root/"_site/Blog/markdown-check/assets/头 图.jpg").read_bytes() == (post/"assets/头 图.jpg").read_bytes()
    assert (root/"_site/Muse/test-typst/assets/cover.jpg").read_bytes() == (typ/"assets/cover.jpg").read_bytes()
    assert "%20" in soup.select_one("article img.original")["src"]
    site = root/"_site"
    typ_page = site/"Muse/test-typst/index.html"
    typ_soup = BeautifulSoup(typ_page.read_text(encoding="utf-8"),"html.parser")
    assert typ_soup.select_one("article img.original")["alt"]=="Typst test photo"
    assert typ_soup.select_one(".byline a")["href"] == "/Archive/first/"
    assert "Test" not in BeautifulSoup((site/"Muse/index.html").read_text(encoding="utf-8"),"html.parser").main.get_text()
    assert len(BeautifulSoup((site/"Archive/index.html").read_text(encoding="utf-8"),"html.parser").select(".pack"))==2
    assert len(BeautifulSoup((site/"Photos/index.html").read_text(encoding="utf-8"),"html.parser").select(".album")) == 2
    assert (site/"Archive/second/index.html").exists() and (site/"Page/2/index.html").exists()
    seen = []
    for page in ("index.html","Page/2/index.html"):
        seen.extend(a["href"] for a in BeautifulSoup((site/page).read_text(encoding="utf-8"),"html.parser").select(".posts a"))
    assert len(seen)==len(set(seen))==9
    assert {p["url"] for p in json.loads((site/"search.json").read_text(encoding="utf-8"))} == set(seen)
    env["SITE_PREVIEW"]="false"
    build()
    assert not output.exists()
    assert "markdown-check" not in (site/"Photos/index.html").read_text(encoding="utf-8")
    assert not (root/"_site/Blog/markdown-check/assets/test.txt").exists()
    assert not (root/"_site/Blog/markdown-check/assets/deep/nested/test.txt").exists()
    assert "Markdown verification fixture" not in (root/"_site/search.json").read_text(encoding="utf-8")
    assert not (root/"_site/Archive/second/index.html").exists()
    assert not (root/"_site/Page/2/index.html").exists()
    assert "second" not in (root/"_site/Archive/index.html").read_text(encoding="utf-8")
    assert (root/"_site/Archive/first/index.html").exists()
    assert len(BeautifulSoup(typ_page.read_text(encoding="utf-8"),"html.parser").select("article img.original")) == 1
    print("Verified Markdown table, footnote and math output. Production excludes draft page, asset and search entry.")
