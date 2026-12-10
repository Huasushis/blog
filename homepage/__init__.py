"""Build the homepage from the published Blog and Muse indexes."""

import json
import re
from datetime import timezone
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from string import Template
from urllib.parse import quote, unquote, urljoin, urlsplit


class IndexLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_article = False
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag in {"article", "main"}:
            self.in_article = True
        if tag == "a" and self.in_article:
            self.links.append(dict(attrs).get("href", ""))

    def handle_endtag(self, tag):
        if tag in {"article", "main"}:
            self.in_article = False


def listed_posts(site, section, read_metadata):
    index = site / section / "index.html"
    if not index.is_file():
        return []
    links = IndexLinks()
    links.feed(index.read_text(encoding="utf-8"))
    posts = {}
    for href in links.links:
        url = urlsplit(urljoin(f"/{section}/", href))
        parts = unquote(url.path).strip("/").split("/")
        if url.netloc or len(parts) != 2 or parts[0] != section:
            continue
        slug = parts[1]
        if slug in {"", ".", ".."} or "\\" in slug or ":" in slug:
            continue
        path = site / section / slug / "index.html"
        if path.is_file():
            title, desc, _, date = read_metadata(path)
            if date and title:
                date = date if date.tzinfo else date.replace(tzinfo=timezone.utc)
                posts[slug] = (date, f"/{section}/{quote(slug)}/", title, desc)
    ordered = sorted(posts.values(), reverse=True)
    catalog = site / "posts.json"
    if catalog.exists():
        pin = {p["url"]: p["pinned"] for p in json.loads(catalog.read_text(encoding="utf-8"))}
        ordered.sort(key=lambda p: pin.get(p[1], False), reverse=True)
    return ordered


def post_block(post, lead):
    if not post:
        return "<p>暂无文章。</p>"
    date, url, title, desc = post[0]
    link = f'<a href="{escape(url)}">{escape(title)}</a>'
    stamp = f'<time datetime="{date.date().isoformat()}">{date:%Y.%m.%d}</time>'
    if not lead:
        return f"<h3>{link}</h3>{stamp}"
    return (f'<h1 class="article-title">{link}</h1><div class="meta">{stamp}</div>'
            f'<p class="dek">{escape(desc)}</p><a class="read" href="{escape(url)}">'
            '阅读全文<span class="arrow">↗</span></a>')


def render_homepage(site, read_metadata):
    source = Path(__file__).parent
    blog = listed_posts(site, "Blog", read_metadata)
    muse = listed_posts(site, "Muse", read_metadata)
    archive = json.loads((source / "archive.json").read_text(encoding="utf-8"))
    memoir = "/Archive/2024-provincial-selection/"
    entries = []

    def entry(year, title, url, archived=False):
        attr = " data-archive" if archived else ""
        return (f'<li{attr}><small>{year}</small><a href="{escape(url)}">'
                f'{escape(title)}</a></li>')

    for date, url, title, _ in sorted(blog + muse, reverse=True):
        entries.append(entry(date.year, title, url))
    for year, slug in archive:
        url = "/Archive/high-school/" + quote(f"{year}/{slug}/")
        if year == "2024" and slug == "2024 省选游记：穿越迷雾":
            url = memoir
        entries.append(entry(year, slug, url, True))

    body = Template((source / "body.html").read_text(encoding="utf-8")).substitute(
        lead=post_block(blog, True), muse=post_block(muse, False), memoir=memoir,
        count=len(archive), items="\n".join(entries),
    )
    destination = site / "index.html"
    original = destination.read_text(encoding="utf-8")
    head, sep, _ = original.partition("</head>")
    if not sep:
        raise ValueError("首页缺少 </head>")
    # Keep Typst's canonical URL, feed and social metadata; use the homepage's styles.
    head = re.sub(r'<link\b(?=[^>]*\brel="stylesheet")[^>]*>|<script\b[^>]*>.*?</script>',
                  "", head, flags=re.DOTALL)
    page = head + '<link rel="stylesheet" href="/assets/home.css"><link rel="stylesheet" href="/assets/controls.css"></head><body>' + body + '</body></html>'
    if page != original:
        destination.write_text(page, encoding="utf-8")
