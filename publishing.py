"""Content discovery shared by Markdown, Typst, indexes and search."""

import json
import os
import re
import shutil
from datetime import date, datetime, timezone
from html import escape
from pathlib import Path
from urllib.parse import quote

from homepage import archives
from homepage import render_indexes, render_reader, render_legacy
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
    return f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<title>{title}</title><meta name="description" content="{description}">
<link rel="canonical" href="https://huasushis.net{path}"></head>
<body><main class="reading-page">{body}</main></body></html>"""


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
            page = page.replace("</head>", '<script defer src="/assets/vendor/mathjax/es5/tex-svg.js"></script></head>')
        destination.write_text(page, encoding="utf-8")


def add_cover(post, source, data):
    cover = data.get("cover")
    if not cover:
        return
    if not isinstance(cover, str) or not cover.startswith("assets/") or "\\" in cover or ".." in cover.split("/"):
        raise ValueError(f"头图路径应在本篇的 assets/ 目录内 — {source}")
    image = source.parent / cover
    relative = image.relative_to("content")
    if (not image.resolve().is_relative_to(source.parent.resolve() / "assets")
            or image.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}
            or any(part.startswith("_") for part in relative.parts)
            or not image.is_file() or not asset_visible(image)):
        raise ValueError(f"头图不可用 — {image}")
    post.update(cover="/" + quote(relative.as_posix()), coverAlt=str(data.get("cover_alt") or ""))


def finalize(site):
    prune_unpublished(site)
    build_markdown(site)
    manifest, members = archives.load()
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
            post["place"] = str(data.get("place") or "")
            post["timezone"] = str(data.get("timezone") or "Asia/Shanghai")
            add_cover(post, source, data)
            archives.assign(post, members.get("/" + source.parent.relative_to("content").as_posix() + "/"), manifest)
            raw = target.read_text(encoding="utf-8")
            rendered = render_reader(raw, post["url"], post)
            soup = BeautifulSoup(rendered, "html.parser")
            post["text"] = soup.article.get_text(" ", strip=True)
            posts.append(post)
            target.write_text(rendered, encoding="utf-8")
    about = site / "About/index.html"
    if about.is_file():
        about.write_text(render_reader(about.read_text(encoding="utf-8"), "/About/"), encoding="utf-8")
    posts.sort(key=lambda p: (p["pinned"],stamp(p["date"]),p["url"]),reverse=True)
    archive_path = Path("homepage/archived-posts.json")
    archive = json.loads(archive_path.read_text(encoding="utf-8")) if archive_path.exists() and Path("content/Archive/high-school").exists() else []
    for item in archive:
        archives.assign(item, "high-school", manifest)
    catalog = posts + archive
    (site/"search.json").write_text(json.dumps(catalog,ensure_ascii=False),encoding="utf-8")
    (site/"posts.json").write_text(json.dumps(posts,ensure_ascii=False),encoding="utf-8")
    render_indexes(site, posts, archive, manifest)
    render_legacy(site,archive)
    # Isolated experiment. Never link it into published indexes or include drafts.
    if PREVIEW:
        from homepage.atlas import render_atlas
        render_atlas(site, catalog)
    else:
        atlas = site / "Topics" / "Atlas"
        if (atlas / "atlas.js").is_file():
            import shutil
            shutil.rmtree(atlas)


def post_list(posts):
    return '<ul class="post-list">'+''.join(
        f'<li><a href="{escape(p["url"])}">{escape(p["title"])}</a>'
        f'<small>{escape(p["date"][:10])}　{escape(p.get("category",""))}</small></li>' for p in posts)+'</ul>'
