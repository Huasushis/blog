# /// script
# requires-python = ">=3.10"
# dependencies = ["beautifulsoup4==4.14.3", "markdown-it-py==4.0.0", "mdit-py-plugins==0.5.0", "PyYAML==6.0.3", "Pillow==12.1.1"]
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
sys.path.insert(0, str(original / "homepage"))
from reader import description

for html, expected in [
    ("<p>Full line<br/><mjx-container>x</mjx-container></p>", "Full line"),
    ("<p>When <math>x</math> then …</p>", ""),
    ("<ul><li><code>fork()</code></li><li>Check overflow</li></ul>", "Check overflow"),
    ("<p><code>cat</code> example</p><p>Use the first intact paragraph.</p>", "Use the first intact paragraph."),
]:
    assert description(BeautifulSoup(html, "html.parser")) == expected

with tempfile.TemporaryDirectory(prefix="blog-check-") as folder:
    root=Path(folder)
    for name in ("build.py","publishing.py","authoring.py","typst_backend.py","config.typ","site_settings.py"):
        shutil.copy2(original/name,root/name)
    for name in ("tufted-lib","homepage","assets","examples"):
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
    shutil.copy2(original/"content/imgs/author-avatar.jpg",typ/"assets/cover.jpg")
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
    series_file = root / "homepage/series.yaml"
    series_file.write_text("""lessons:
  title: "A & B"
  mode: book
  articles: [/Blog/test-0/, /Muse/test-typst/, /Blog/markdown-check/]
notes:
  title: Notes
  mode: topic
  articles: [/Blog/test-0/, /Blog/markdown-check/]
plain:
  title: Plain
  mode: topic
  articles: [/Blog/test-1/, /Blog/test-2/]
series-draft:
  title: Preview series only
  mode: topic
  draft: true
  articles: [/Muse/test-typst/]
""")
    for i in range(7):
        item = root/f"content/Blog/test-{i}"
        item.mkdir()
        (item/"index.md").write_text(f"---\ntitle: Item {i}\ndate: 2025-05-0{i+1}\ndraft: true\n---\nExample.")
    (post/"index.md").write_text(r"""---
title: Markdown verification fixture
description: Build verification
seo_description: 'Notes on <reading> & "quotes" </script>.'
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
    extra = 'Notes on <reading> & "quotes" </script>.'
    assert soup.select_one('meta[name="description"]')["content"] == extra
    assert json.loads(soup.select_one('script[type="application/ld+json"]').string)["description"] == extra
    assert "noindex" in soup.select_one('meta[name="robots"]')["content"]
    draft_card = soup.select_one('meta[property="og:image"]')["content"]
    from urllib.parse import urlsplit
    draft_path = root / "_site" / urlsplit(draft_card).path.lstrip("/")
    assert draft_path.is_file()
    assert "markdown-check" not in (root/"_site/sitemap.xml").read_text(encoding="utf8")
    assert soup.select_one(".marginnote p").get_text().strip()=="Footnote text."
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
    assert (site/"Archive/second/index.html").exists() and (site/"Page/2/index.html").exists()
    def series_links(slug, selector):
        path = site / "Series" / slug / "index.html"
        s = BeautifulSoup(path.read_text(encoding="utf-8"), "html.parser")
        return [a["href"] for a in s.select(selector)]
    assert series_links("lessons", ".chapters .post") == [
        "/Blog/test-0/", "/Muse/test-typst/", "/Blog/markdown-check/"]
    assert series_links("notes", ".grid .album") == ["/Blog/markdown-check/", "/Blog/test-0/"]
    assert series_links("plain", ".posts .post") == ["/Blog/test-2/", "/Blog/test-1/"]
    assert not series_links("plain", ".grid .album")
    assert [a["href"] for a in typ_soup.select(".chapter-links a")] == [
        "/Blog/test-0/", "/Series/lessons/", "/Blog/markdown-check/"]
    assert "A & B" in typ_soup.select_one('a[href="/Series/lessons/"]').get_text()
    assert len(soup.select('.byline a[href^="/Series/"]')) == 2
    assert (site/"Series/series-draft/index.html").exists()
    sitemap = (site/"sitemap.xml").read_text(encoding="utf-8")
    assert "/Series/lessons/" in sitemap and "/Series/series-draft/" not in sitemap
    assert "/Series/plain/" not in sitemap
    seen = []
    for page in ("index.html","Page/2/index.html"):
        seen.extend(a["href"] for a in BeautifulSoup((site/page).read_text(encoding="utf-8"),"html.parser").select(".posts .post:not(.extra)"))
    assert len(seen)==len(set(seen))==9
    first_page = BeautifulSoup((site/"index.html").read_text(encoding="utf-8"),"html.parser")
    links = [a["href"] for a in first_page.select(".timeline .post")]
    assert len(links)==len(set(links))
    assert first_page.select_one('a[href="/Blog/markdown-check/"] .post-text p').get_text()=="Build verification"
    assert "Typst fixture" in (site/"Archive/first/index.html").read_text(encoding="utf-8")
    assert "Example." in first_page.get_text()
    assert {p["url"] for p in json.loads((site/"search.json").read_text(encoding="utf-8"))} == set(seen)
    env["SITE_PREVIEW"]="false"
    build()
    assert not output.exists()
    assert not draft_path.exists(), "Discard orphaned preview cards"
    assert not (root/"_site/Blog/markdown-check/assets/test.txt").exists()
    assert not (root/"_site/Blog/markdown-check/assets/deep/nested/test.txt").exists()
    assert "Markdown verification fixture" not in (root/"_site/search.json").read_text(encoding="utf-8")
    assert not (site/"Series/notes/index.html").exists()
    assert not (site/"Series/series-draft/index.html").exists()
    assert series_links("lessons",".chapters .post") == ["/Muse/test-typst/"]
    visible = typ_page.read_text(encoding="utf-8")
    assert "1 / 1" in visible and "markdown-check" not in visible
    for target in ("search.json","Series/index.html","Series/lessons/index.html","sitemap.xml","Search/index.html"):
        published = (site/target).read_text(encoding="utf-8")
        assert "series-draft" not in published and "markdown-check" not in published
    print("Verified series order, cross-format chapter links, topic sort and draft isolation")
    assert not (root/"_site/Archive/second/index.html").exists()
    assert not (root/"_site/Page/2/index.html").exists()
    assert "second" not in (root/"_site/Archive/index.html").read_text(encoding="utf-8")
    assert (root/"_site/Archive/first/index.html").exists()
    assert len(BeautifulSoup(typ_page.read_text(encoding="utf-8"),"html.parser").select("article img.original")) == 1
    print("Verified Markdown table, footnote and math output. Production excludes draft page, asset and search entry.")

    def cli(*args, ok=True):
        result = subprocess.run([sys.executable,"build.py",*args],cwd=root,env=env,
                                capture_output=True,text=True,encoding="utf-8",timeout=120)
        assert (result.returncode == 0) == ok, result.stdout + result.stderr
        return result.stdout

    for bad in ("[/Blog/test-0/, /Blog/%74est-0/]", "[/Blog/missing/]"):
        series_file.write_text(f"broken:\n  title: Broken\n  mode: book\n  articles: {bad}\n")
        cli("check", ok=False)
    series_file.write_text("{}\n")
    build()
    assert not (site/"Series/index.html").exists()
    assert not (site/"Series/lessons/index.html").exists()
    assert "/Series/" not in (site/"index.html").read_text(encoding="utf-8")
    cli("new","Blog/handwritten","--title","A: x --- y","--format","md")
    cli("new","Blog/handwritten","--title","overwrite",ok=False)
    cli("new","Blog/../outside","--title","escape",ok=False)
    cli("new","Muse/geometry","--title","几何","--format","typ")
    folder = root / "content/Muse/geometry"
    module = folder / "_parts"
    module.mkdir()
    (module / "helper.typ").write_text('#let example = read("text.txt")\n')
    data = module / "text.txt"
    data.write_text("first-marker")
    with (folder / "index.typ").open("a",encoding="utf-8") as stream:
        stream.write('\n#import "_parts/helper.typ": example\n#example\n\n$x^2$ #footnote[Note]<n> then #footnote(<n>)\n')
        if "--packages" in sys.argv:
            stream.write((original/"examples/packages/cetz.typ").read_text(encoding="utf-8"))
    cli("check")
    cli("build","--drafts")
    result = site/"Muse/geometry/index.html"
    parsed = BeautifulSoup(result.read_text(encoding="utf-8"),"html.parser")
    assert parsed.h1.get_text(strip=True) == "几何" and parsed.select_one(".draft-banner")
    assert "first-marker" in parsed.article.get_text()
    for document in (soup, parsed):
        assert len(document.select("article aside[role=doc-footnote]"))==1
        assert len(document.select('article a[role=doc-noteref][href="#fn-1"]'))==2
        assert document.select_one('article a[role=doc-backlink]')["href"]=="#fnref-1"
        assert not document.select("p aside, td aside")
        assert len({x["id"] for x in document.select("[id]")})==len(document.select("[id]"))
    assert "A: x --- y" in (site/"Blog/handwritten/index.html").read_text(encoding="utf-8")
    assert not (result.parent/"_parts").exists()
    assert not list(site.rglob("*.deps"))
    if "--packages" in sys.argv:
        assert len(parsed.select("article svg"))>=2, "CeTZ frame and native formula should both render"
        print("CeTZ 0.4.2 and Typst equation both produced inline SVG")
    raw = root/".build-cache/typst/content/Muse/geometry/index.html"
    before = raw.stat().st_mtime_ns
    cli("build","--drafts")
    assert raw.stat().st_mtime_ns == before, "unchanged Typst should hit cache"
    data.write_text("second-marker-changed")
    cli("build","--drafts")
    assert "second-marker-changed" in result.read_text(encoding="utf-8")
    cli("build")
    assert not result.exists() and not (site/"Blog/handwritten/index.html").exists()
    assert "second-marker-changed" not in (site/"search.json").read_text(encoding="utf-8")
    print("Verified both new commands, draft isolation, compiler cache and nested read() dependency")

    # A renamed historical pack on another host, without the original site or its thumbnails.
    import re
    cfg = root/"config.typ"
    cfg.write_text(re.sub(r'website-url: "[^"]+"', 'website-url: "https://example.org/"',
                          cfg.read_text(encoding="utf-8")), encoding="utf-8")
    old = root/"content/Archive/early/2019/Study"
    old.mkdir(parents=True)
    (old/"index.html").write_text('<article><div class="article-content"><p>Original text.</p></div></article>')
    (root/"homepage/example.json").write_text(json.dumps([
        dict(title="Renamed article", section="Archive", category="Old",
             url="/Archive/early/2019/Study/", text="Original text.", date="2019-02-01T10:20:00+08:00")
    ]))
    (root/"homepage/topics.json").write_text(json.dumps({"/2019/Study/": ["Math", ["Geometry"]]}))
    with (root/"homepage/archives.yaml").open("a",encoding="utf-8") as stream:
        stream.write("""
early:
  title: Early
  snapshot: example.json
  taxonomy: topics.json
  aliases:
    /Archive/original/: /2019/Study/
""")
    cli("build", "-f")
    record = site/"Archive/early/2019/Study/index.html"
    assert record.read_bytes() == (site/"Archive/original/index.html").read_bytes()
    item = next(p for p in json.loads((site/"search.json").read_text(encoding="utf-8")) if p["section"]=="Archive")
    page = BeautifulSoup(record.read_text(encoding="utf-8"), "html.parser")
    assert page.select_one('meta[property="og:description"]')["content"] == "Original text."
    assert page.select_one('meta[property="og:url"]')["content"] == "https://example.org/Archive/early/2019/Study/"
    assert page.select_one('meta[property="og:image"]')["content"].startswith("https://example.org/share-images/")
    assert "/Archive/original/" not in (site / "sitemap.xml").read_text(encoding="utf8")
    assert item["tags"] == ["Geometry"] and item["category"] == "Math"
    assert item["description"] == "Original text." and item["pack"] == "early"
    assert not (site/"Topics/Atlas/thumbs").exists()
    for path in ["index.html", "Archive/early/index.html", "Topics/Atlas/index.html", "Muse/test-typst/index.html"]:
        page = BeautifulSoup((site/path).read_text(encoding="utf-8"), "html.parser")
        assert page.select_one('link[rel="canonical"]')["href"].startswith("https://example.org/")
        assert page.select_one(".brand").get_text(strip=True) == "example.org"
    print("Verified an independent archive snapshot, aliases, taxonomy and configurable site origin")
