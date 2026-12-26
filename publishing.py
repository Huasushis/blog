"""Content discovery shared by Markdown, Typst, indexes and search."""

import json
import os
import shutil
from html import escape
from pathlib import Path
from urllib.parse import quote

from site_settings import ORIGIN
from homepage import archives, series, share
from homepage.metadata import modified
from homepage import render_indexes, render_reader, render_legacy
from authoring import cover_path, metadata, sources, stamp, validate
from bs4 import BeautifulSoup
from markdown_it import MarkdownIt
from mdit_py_plugins.footnote import footnote_plugin
from mdit_py_plugins.dollarmath import dollarmath_plugin

PREVIEW = os.environ.get("SITE_PREVIEW") == "true"
MARKDOWN = MarkdownIt("commonmark", {"html": True}).enable("table").use(footnote_plugin).use(dollarmath_plugin)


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


def document(title, body, description="", path="/"):
    title, description = escape(title), escape(description)
    return f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<title>{title}</title><meta name="description" content="{description}">
<link rel="canonical" href="{ORIGIN}{path}"></head>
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
        math = soup.select(".math")
        for equation in math:
            block = "block" in equation.get("class", [])
            equation.string = ("\\[" if block else "\\(") + equation.get_text() + ("\\]" if block else "\\)")
        destination = site / relative.with_suffix(".html")
        destination.parent.mkdir(parents=True, exist_ok=True)
        body = '<section class="reading-content">' + str(soup) + '</section>'
        page = document(title, body, str(data.get("description", "")),
                        "/" + quote(relative.parent.as_posix()) + "/")
        if math:
            page = page.replace("</head>", '<script defer src="/assets/vendor/mathjax/es5/tex-svg.js"></script></head>')
        destination.write_text(page, encoding="utf-8")


def add_cover(post, source, data):
    cover = data.get("cover")
    if not cover:
        return
    image = cover_path(source, cover)
    relative = image.relative_to("content")
    if not asset_visible(image):
        raise ValueError(f"头图不可见 — {image}")
    post.update(cover="/" + quote(relative.as_posix()), coverAlt=str(data.get("cover_alt") or ""))


def finalize(site):
    prune_unpublished(site)
    build_markdown(site)
    manifest, members = archives.load()
    archive, aliases = archives.snapshots(manifest)
    files = list(sources())
    config = series.load(files, archive)
    posts, pages = [], []
    for source in files:
        section = source.parts[1]
        target = site / source.relative_to("content").with_suffix(".html")
        if not visible(source):
            if target.exists():
                target.unlink()
            continue
        data, _ = metadata(source)
        validate(source, data)
        if not target.exists():
            raise ValueError(f"文章缺少构建结果 — {source}")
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
        if data.get("seo_description"):
            post["seoDescription"] = data["seo_description"].strip()
        changed = modified(source)
        if changed and stamp(changed) >= moment:
            post["modified"] = changed
        add_cover(post, source, data)
        archives.assign(post, members.get("/" + source.parent.relative_to("content").as_posix() + "/"), manifest)
        posts.append(post)
        pages.append((target, post))
    groups = series.collect(config, posts + archive, preview=PREVIEW)
    for target, post in pages:
        raw = target.read_text(encoding="utf-8")
        rendered = render_reader(raw, post["url"], post)
        soup = BeautifulSoup(rendered, "html.parser")
        post["text"] = soup.article.get_text(" ", strip=True)
        target.write_text(rendered, encoding="utf-8")
    about = site / "About/index.html"
    if about.is_file():
        about.write_text(render_reader(about.read_text(encoding="utf-8"), "/About/"), encoding="utf-8")
    posts.sort(key=lambda p: (p["pinned"],stamp(p["date"]),p["url"]),reverse=True)
    render_legacy(site, archive, aliases)
    catalog = posts + archive
    (site/"search.json").write_text(json.dumps(catalog,ensure_ascii=False),encoding="utf-8")
    (site/"posts.json").write_text(json.dumps(posts,ensure_ascii=False),encoding="utf-8")
    render_indexes(site, posts, archive, manifest, groups)
    from homepage.atlas import render_atlas
    render_atlas(site, catalog)
    share.generate(site, catalog)


def post_list(posts):
    return '<ul class="post-list">'+''.join(
        f'<li><a href="{escape(p["url"])}">{escape(p["title"])}</a>'
        f'<small>{escape(p["date"][:10])}　{escape(p.get("category",""))}</small></li>' for p in posts)+'</ul>'
