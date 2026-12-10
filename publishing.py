"""Content discovery shared by Markdown, Typst, indexes and search."""

import json
import os
import re
import shutil
from datetime import date, datetime, timezone
from html import escape
from pathlib import Path
from urllib.parse import quote

import yaml
from bs4 import BeautifulSoup
from markdown_it import MarkdownIt
from mdit_py_plugins.footnote import footnote_plugin
from mdit_py_plugins.dollarmath import dollarmath_plugin

PREVIEW = os.environ.get("SITE_PREVIEW") == "true"
MARKDOWN = MarkdownIt("commonmark", {"html": True}).enable("table").use(footnote_plugin).use(dollarmath_plugin)


def metadata(path):
    text = path.read_text(encoding="utf-8")
    data = {}
    if path.suffix == ".md" and text.startswith("---\n"):
        _, front, text = text.split("---", 2)
        data = yaml.safe_load(front) or {}
    if path.suffix == ".typ":
        for field in ("title", "description", "date"):
            match = re.search(r'\b' + field + r':\s*"([^"]*)"', text)
            if match:
                data[field] = match[1]
    sidecar = path.parent / "post.yaml"
    if sidecar.exists():
        data.update(yaml.safe_load(sidecar.read_text(encoding="utf-8")) or {})
    return data, text


def visible(path):
    if any(part.startswith("_") for part in path.parts):
        return False
    data, _ = metadata(path)
    if data.get("publish") is False:
        return False
    if data.get("draft", False) and not PREVIEW:
        return False
    return True


def asset_visible(path):
    """An article's publication setting applies to all nested attachments."""
    root = Path("content").resolve()
    for parent in path.resolve().parents:
        if parent != root and root not in parent.parents:
            break
        for name in ("index.md", "index.typ"):
            source = parent / name
            if source.exists() and not visible(source):
                return False
    return True


def prune_unpublished(site):
    """Remove stale preview output when switching to a production build."""
    root = site.resolve()
    for source in Path("content").rglob("*"):
        if source.suffix not in {".typ", ".md"} or visible(source):
            continue
        target = site / source.relative_to("content").with_suffix(".html")
        if source.stem == "index" and target.parent.resolve() != root:
            directory = target.parent.resolve()
            directory.relative_to(root)  # Only generated files inside this build.
            if directory.exists():
                shutil.rmtree(directory)
        else:
            for extension in (".html", ".pdf"):
                target.with_suffix(extension).unlink(missing_ok=True)


def stamp(value):
    if isinstance(value, datetime):
        value = value.isoformat()
    elif isinstance(value, date):
        value = value.isoformat()
    moment = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def document(title, body, description="", path="/"):
    title, description = escape(title), escape(description)
    return f"""<!doctype html><html lang="zh"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title>
<meta name="description" content="{description}"><link rel="canonical" href="https://huasushis.net{path}">
<link rel="stylesheet" href="/assets/reading.css">
<link rel="stylesheet" href="/assets/controls.css">
<link rel="alternate" type="application/rss+xml" href="/feed.xml">
<script defer src="/assets/reading.js"></script></head><body>
<header class="reading-nav"><a href="/">新子文鉴</a><nav><a href="/Blog/">文章</a>
<a href="/Muse/">Muse</a><a href="/Archive/">高中归档</a><a href="/About/">About</a>
<a href="/Search/">搜索</a></nav></header><main class="reading-page">{body}</main>
<footer class="reading-footer">© Huasushis</footer></body></html>"""


def build_markdown(site):
    for source in Path("content").rglob("*.md"):
        if not visible(source):
            continue
        relative = source.relative_to("content")
        if source.name != "index.md":
            raise ValueError(f"请把文章放在独立目录的 index.md 中 — {source}")
        if source.with_suffix(".typ").exists():
            raise ValueError(f"同一个地址同时存在 Markdown 和 Typst — {source}")
        data, text = metadata(source)
        title = str(data.get("title", source.parent.name))
        body = f'<h1>{escape(title)}</h1>' + MARKDOWN.render(text)
        soup = BeautifulSoup(body, "html.parser")
        # Keep notes outside paragraphs and tables, with one note per identifier.
        marginal_notes = {}
        for ref in soup.select(".footnote-ref a"):
            note_id = ref["href"][1:]
            if note_id not in marginal_notes:
                note = soup.find(id=note_id)
                if not note:
                    continue
                for back in note.select(".footnote-backref"):
                    back.decompose()
                aside = soup.new_tag("aside", attrs={"class": "marginnote", "id": note_id, "role": "note"})
                aside.extend(list(note.contents))
                marginal_notes[note_id] = aside
            ref["class"] = ["footnote-ref-link"]
            ref["aria-controls"] = note_id
        for notes in soup.select("section.footnotes, hr.footnotes-sep"):
            notes.decompose()
        math = soup.select(".math")
        for equation in math:
            block = "block" in equation.get("class", [])
            equation.string = ("\\[" if block else "\\(") + equation.get_text() + ("\\]" if block else "\\)")
        destination = site / relative.with_suffix(".html")
        destination.parent.mkdir(parents=True, exist_ok=True)
        body = '<section class="reading-content">' + str(soup) + '</section>'
        body += ''.join(str(note) for note in marginal_notes.values())
        page = document(title, body, str(data.get("description", "")),
                        "/" + quote(relative.parent.as_posix()) + "/")
        if marginal_notes:
            page = page.replace('class="reading-page"', 'class="reading-page has-sidenotes"')
        if math:
            page = page.replace("</head>", '<script defer src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js"></script></head>')
        destination.write_text(page, encoding="utf-8")


def finalize(site):
    prune_unpublished(site)
    build_markdown(site)
    posts = []
    for section in ("Blog", "Muse"):
        sources = sorted(Path("content", section).glob("*/index.*"))
        for source in sources:
            if source.suffix not in {".md", ".typ"}:
                continue
            target = site / source.relative_to("content").with_suffix(".html")
            if not visible(source):
                if target.exists():
                    target.unlink()
                continue
            data, _ = metadata(source)
            if not target.exists() or not data.get("date"):
                raise ValueError(f"文章缺少日期或构建结果 — {source}")
            moment = stamp(data["date"])
            title = str(data.get("title", source.parent.name))
            tags = data.get("tags", [])
            if isinstance(tags, str):
                tags = [tags]
            post = dict(title=title, description=str(data.get("description", "")),
                        date=moment.isoformat(), section=section,
                        url=f"/{section}/{quote(source.parent.name)}/",
                        category=str(data.get("category", "未分类")), tags=tags,
                        pinned=bool(data.get("pinned", False)), draft=bool(data.get("draft", False)))
            soup = BeautifulSoup(target.read_text(encoding="utf-8"), "html.parser")
            for old_script in soup.select('script[src="/assets/marginnote-toggle.js"], script[src="/assets/theme-toggle.js"], link[href="/assets/theme.css"]'):
                old_script.decompose()
            soup.html.attrs.pop("data-theme",None)
            post["text"] = (soup.select_one("article") or soup.select_one("main")).get_text(" ", strip=True)
            posts.append(post)
            for tag in soup.select('meta[name="date"]'):
                tag.decompose()
            meta = soup.new_tag("meta", attrs={"name": "date", "content": post["date"]})
            soup.head.append(meta)
            # Persist city and timezone directly instead of querying two services on every visit.
            for time in soup.select("time.article-date"):
                time["data-place"] = data.get("place", "")
                time["data-timezone"] = data.get("timezone", "Asia/Shanghai")
                time.attrs.pop("data-geo", None)
            if source.suffix == ".md":
                title_node = soup.select_one("h1")
                published = soup.new_tag("p")
                published.string = moment.strftime("%Y.%m.%d") + (" · " + str(data["place"]) if data.get("place") else "")
                title_node.insert_after(published)
            if not soup.select('link[href="/assets/reading.css"]'):
                soup.head.append(soup.new_tag("link", rel="stylesheet", href="/assets/reading.css"))
                soup.head.append(soup.new_tag("script", src="/assets/reading.js", defer=""))
            if not soup.select('link[href="/assets/controls.css"]'):
                soup.head.append(soup.new_tag("link", rel="stylesheet", href="/assets/controls.css"))
            body = soup.select_one("article") or soup.select_one("main")
            if soup.select_one("article"):
                soup.body["class"] = ["reading-layout"]
            if post["draft"]:
                banner=soup.new_tag("p",attrs={"class":"draft-banner"})
                banner.string="草稿预览"
                body.insert(0,banner)
            target.write_text(str(soup),encoding="utf-8")
    posts.sort(key=lambda p: (p["pinned"],stamp(p["date"]),p["url"]),reverse=True)
    archive_path = Path("homepage/archived-posts.json")
    archive = json.loads(archive_path.read_text(encoding="utf-8")) if archive_path.exists() else []
    catalog = posts + archive
    (site/"search.json").write_text(json.dumps(catalog,ensure_ascii=False),encoding="utf-8")
    (site/"posts.json").write_text(json.dumps(posts,ensure_ascii=False),encoding="utf-8")
    for section in ("Blog","Muse"):
        items=[p for p in posts if p["section"]==section]
        body='<h1>'+("文章" if section=="Blog" else "缪斯 / Muse")+'</h1>'
        body+='<p><a href="/Topics/">按主题浏览</a></p>'+post_list(items)
        (site/section/"index.html").write_text(document(section,body,path=f"/{section}/"),encoding="utf-8")
    topics=sorted({p["category"] for p in posts}|{t for p in posts for t in p["tags"]})
    body="<h1>主题</h1>"
    for topic in topics:
        body+=f"<h2>{escape(topic)}</h2>"+post_list([p for p in posts if p["category"]==topic or topic in p["tags"]])
    (site/"Topics").mkdir(exist_ok=True)
    (site/"Topics/index.html").write_text(document("主题",body,path="/Topics/"),encoding="utf-8")
    (site/"Search").mkdir(exist_ok=True)
    body='<h1>搜索</h1><label for="query">搜索全文</label><input id="query" type="search"><select id="scope" aria-label="搜索范围"><option value="">全部</option><option>Blog</option><option>Muse</option><option>Archive</option></select><p id="search-status" role="status"></p><ul id="search-results"></ul>'
    (site/"Search/index.html").write_text(document("搜索",body,path="/Search/"),encoding="utf-8")


def post_list(posts):
    return '<ul class="post-list">'+''.join(
        f'<li><a href="{escape(p["url"])}">{escape(p["title"])}</a>'
        f'<small>{escape(p["date"][:10])}　{escape(p.get("category",""))}</small></li>' for p in posts)+'</ul>'
