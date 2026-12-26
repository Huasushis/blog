"""Shared presentation for the two writing formats and the historical HTML snapshot."""
from datetime import datetime
from hashlib import sha256
from itertools import groupby, islice
from html import escape as e
from pathlib import Path
from urllib.parse import unquote
from bs4 import BeautifulSoup
from site_settings import HOST, SITE_NAME
from .metadata import head, listed
from .reader import normalize_notes, normalize_links, description as first_paragraph

SECTIONS = {
    "": ("首页", "house"), "Blog": ("文章", "book-open"), "Muse": ("Muse", "feather-pointed"),
    "Topics": ("主题", "tags"), "Archive": ("归档", "box-archive"), "About": ("关于", "user"),
}
SEARCH = '<a class="tool" href="/Search/" title="搜索" aria-label="搜索">{}</a>'


def asset_url(filename):
    # A reader can revisit the search page with several hours of old JS cached.
    path = Path(__file__).resolve().parents[1] / "assets" / filename
    return f"/assets/{filename}?v={sha256(path.read_bytes()).hexdigest()[:12]}"


SITE_JS, SITE_CSS = asset_url("site.js"), asset_url("site.css")


def icon(name):
    return f'<i aria-hidden="true" class="icon i-{name}" style="--svg:url(/assets/icons/{name}.svg)"></i>'


def button(name, label, attrs):
    return f'<button type="button" class="tool" title="{label}" aria-label="{label}" {attrs}>{icon(name)}</button>'


def navigation(section):
    # Pixel navigation icons and palette adapted from Tania Rascia's MIT site.
    markers = {"":"/assets/home-mark.png", "Blog":"/assets/vendor/tania/nav-blog.png",
               "Muse":"/assets/muse.svg", "Topics":"/assets/vendor/tania/nav-projects.png",
               "Archive":"/assets/vendor/tania/nav-floppy.png", "About":"/imgs/author-avatar.jpg"}
    links = []
    for key, (label, _) in SECTIONS.items():
        url = f"/{key}/" if key else "/"
        if key == "Topics":
            url = "/Topics/Atlas/"
        current = ' aria-current="page"' if key == section else ""
        links.append(f'<a href="{url}"{current}><img width="24" height="24" class="marker" alt="" src="{markers[key]}">{label}</a>')
    find = '<img width="22" height="22" alt="" src="/assets/vendor/tania/nav-search.png">'
    return f"""<header class="top"><div class="bar">
<a class="brand" href="/"><img width="26" height="26" alt="" src="/assets/home-mark.png">{e(HOST)}</a>
<div class="tools">{SEARCH.format(find)}
{button('moon', '切换夜间模式', 'id="theme"')}
</div>
<nav id="menu" aria-label="主导航">{''.join(links)}</nav>
</div></header>"""


def page(title, path, mast, body, *, meta="", kind="", record=None, description="", marker="", noindex=False):
    section = path.strip("/").split("/")[0]
    return f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
{marker}{head(title, path, record, description, noindex=noindex)}
<link rel="alternate" type="application/rss+xml" href="/feed.xml">
<link rel="icon" href="/assets/favicon.ico">{meta}
<script src="/assets/palette.js"></script><link rel="stylesheet" href="{SITE_CSS}">
<script defer src="{SITE_JS}"></script></head><body class="{kind}">
{navigation("" if section == "Page" else section)}<main><div class="sky"><div class="mast">{mast}</div></div>
<div class="wrap">{body}</div></main>
<footer><span>© Huasushis</span><span>建于乙巳年岁除</span>
<a class="tool" aria-label="GitHub" title="GitHub" href="https://github.com/Huasushis">{icon("github")}</a>
<a class="tool" aria-label="RSS" title="RSS" href="/feed.xml">{icon("rss")}</a></footer>
<a id="up" class="tool" href="#" title="回到顶部" aria-label="回到顶部" hidden>{icon("arrow-up")}</a>
</body></html>"""


def post_card(post, flags="", *, chapter=None):
    name = e(post.get("packTitle") or SECTIONS[post["section"]][0])
    if chapter:
        name = f"第 {chapter} 章"
    stamp = post["date"][:10]
    draft = ' · 草稿' if post.get("draft") else ''
    pin = icon("bookmark") if post.get("pinned") and not post.get("pack") else ""
    description = f'<p>{e(post["description"])}</p>' if post.get("description") else ""
    category = f'<span class="category">{e(post["category"])}</span>' if not post.get("pack") else ""
    photo = picture(post) if post.get("cover") else ""
    shown = " illustrated" if photo else ""
    return f"""<a class="post surface{shown}{flags} {post['section']}" href="{e(post['url'])}">
{photo}<div class="summary"><div class="post-meta"><time>{pin}{stamp}</time><strong>{name}{draft}</strong>{category}</div>
<div class="post-text"><h2>{e(post['title'])} {icon("arrow-up-right-from-square")}</h2>{description}</div></div>{icon("arrow-right")}</a>"""


def collection(posts):
    return '<div class="posts">' + ''.join(map(post_card, posts)) + '</div>' if posts else '<p>暂无文章</p>'


def picture(post, eager=False):
    src = post.get("cover")
    if not src:
        return f'<div class="thumb blank">{icon("pen-nib")}</div>'
    loading = 'eager' if eager else 'lazy'
    return (f'<div class="thumb"><img src="{e(src)}" alt="" loading="{loading}" '
            'decoding="async"></div>')


def archive_card(post, eager=False, show_section=False):
    label = ""
    if show_section:
        label = " · " + e(post.get("packTitle") or SECTIONS[post["section"]][0])
    if post.get("draft"):
        label += " · 草稿"
    excerpt = f'<p>{e(post["description"])}</p>' if post.get("description") else ""
    return f"""<a class="album surface" href="{e(post['url'])}" data-year="{post['date'][:4]}" data-month="{post['date'][:7]}">
{picture(post, eager)}<div><time>{post['date'][:10]}</time>{label}<h3>{e(post['title'])}</h3>{excerpt}{icon("arrow-right")}</div></a>"""


def reading_list(subset, number, picks=None, *, has_series=False):
    if not subset:
        return '<p>暂无文章</p>'
    first = number == 1
    # Keep the latest entry and pinned items in the main column. The side
    # column may also feature older posts. Mobile retains exactly the original slice.
    eligible = [p for p in subset[1:] if p.get("cover") and not p.get("draft")
                and (p.get("pack") or not p.get("pinned"))]
    if picks is None:
        picks = eligible[:min(2, len(subset) // 3)] if first else []
    rows = []
    for illustrated, group in groupby(subset, lambda p: bool(p.get("cover"))):
        members = list(group)
        for p in members:
            flags = " full-cover" if illustrated and len(members) >= 3 else ""
            if p in picks:
                flags += " selected"
            rows.append(post_card(p, flags))
    rows.extend(post_card(p, " selected extra") for p in picks if p not in subset)
    variant = "first-page" if first else "past-page"
    heading = "最近发布" if first else "往期文章"
    browse = series_link() if has_series else ""
    title = f'<div class="strip issue"><h2>{heading}</h2>{browse}<a class="action" href="/Topics/">{icon("hashtag")}按分类</a></div>'
    if picks:
        variant += " split"
        title += f'<div class="strip selected-title"><h2>{icon("bookmark")} 选读</h2></div>'
    return f'<div class="posts timeline {variant}">{title}{"".join(rows)}</div>'


def feed(posts, number, size, picks, *, has_series=False):
    start = (number - 1) * size
    listing = reading_list(posts[start:start + size], number, picks if number == 1 else [], has_series=has_series)
    pages = (len(posts) + size - 1) // size
    if pages <= 1:
        return listing
    pager = []
    if number > 1:
        href = "/" if number == 2 else f"/Page/{number-1}/"
        pager.append(f'<a class="action" rel="prev" href="{href}">{icon("arrow-left")} 上一页</a>')
    pager.append(f'<span>{number} / {pages}</span>')
    if number < pages:
        pager.append(f'<a class="action" rel="next" href="/Page/{number+1}/">下一页 {icon("arrow-right")}</a>')
    return listing + '<div class="pager">' + ''.join(pager) + '</div>'


def years(entries):
    values = sorted({p["date"][:4] for p in entries})
    return values[0] if len(values) == 1 else f"{values[0]} — {values[-1]}"


def directory(groups, manifest):
    rows = []
    for slug, entries in groups.items():
        title = e(manifest[slug]["title"])
        pictures = list(islice((picture(p) for p in entries if p.get("cover")), 3))
        months = " ".join(sorted({p["date"][:7] for p in entries}))
        rows.append(f"""<a class="post pack" data-months="{months}" href="/Archive/{slug}/">
<div class="post-meta"><time>{years(entries)}</time><strong>{len(entries)} 篇</strong></div>
<div class="summary"><h2>{title} {icon("arrow-right")}</h2></div>
<div class="samples">{''.join(pictures)}</div></a>""")
    return '<div class="posts">' + "".join(rows) + '</div>' if rows else '<p>暂无归档</p>'


def series_link(label="系列"):
    return f'<a class="action" href="/Series/">{icon("book-open")}{label}</a>'


def series_directory(groups):
    rows = []
    for slug, group in groups.items():
        entries = group["entries"]
        mode = "分章" if group["mode"] == "book" else "专题"
        photos = "".join(islice((picture(p) for p in entries if p.get("cover")), 3))
        detail = f'<p>{e(group["description"])}</p>' if group.get("description") else ""
        rows.append(f"""<a class="post pack" href="/Series/{slug}/">
<div class="post-meta"><time>{years(entries)}</time><strong>{mode} · {len(entries)} 篇</strong></div>
<div class="summary"><h2>{e(group["title"])} {icon("arrow-right")}</h2>{detail}</div>
<div class="samples">{photos}</div></a>""")
    return '<div class="posts">' + "".join(rows) + '</div>'


def render_series(groups, save):
    if not groups:
        return
    save("Series", "系列", "<h1>系列</h1>", series_directory(groups),
         description=f'{SITE_NAME}的系列文章。{listed(list(groups.values()))}。',
         noindex=all(group["preview_only"] for group in groups.values()))
    for slug, group in groups.items():
        entries = group["entries"]
        title = group["title"]
        book = group["mode"] == "book"
        detail = group.get("description") or ""
        mast = f'<h1>{e(title)}</h1>' + (f'<p>{e(detail)}</p>' if detail else "")
        count = f"共 {len(entries)} 章" if book else f"{len(entries)} 篇 · 最新在前"
        bar = f"""<div class="choices">{series_link("全部系列")}<span>{count}</span>
<a class="action" href="/Search/?scope=series-{slug}">{icon("magnifying-glass")}搜本系列</a></div>"""
        if book:
            items = "".join(post_card(p, chapter=i) for i, p in enumerate(entries, 1))
            body = f'<div class="posts chapters">{items}</div>'
        elif any(p.get("cover") for p in entries):
            items = "".join(archive_card(p, i < 3) for i, p in enumerate(entries))
            body = f'<div class="grid">{items}</div>'
        else:
            body = collection(entries)
        save("Series/" + slug, title, mast, bar + body,
             description=detail or f"{title}，{count}。{listed(entries)}。",
             noindex=group["preview_only"])


def series_navigation(post):
    links, pagers = [], []
    for item in post.get("series", []):
        path, title = f'/Series/{item["slug"]}/', e(item["title"])
        chapter = item.get("chapter")
        progress = f' · 第 {chapter} 章' if chapter else ""
        links.append(f'<a href="{path}">{icon("book-open")}{title}{progress}</a>')
        if not chapter:
            continue
        controls = []
        if "prev" in item:
            prev = item["prev"]
            controls.append(f'<a class="action" href="{e(prev["url"])}" title="{e(prev["title"])}">{icon("arrow-left")}上一章</a>')
        controls.append(f'<a class="action" href="{path}" aria-label="{title}目录">{icon("list")}{chapter} / {item["total"]}</a>')
        if "next" in item:
            nxt = item["next"]
            controls.append(f'<a class="action" href="{e(nxt["url"])}" title="{e(nxt["title"])}">下一章{icon("arrow-right")}</a>')
        pagers.append(f'<div class="pager chapter-links" role="navigation" aria-label="{title}">{"".join(controls)}</div>')
    return "".join(links), "".join(pagers)


def render_indexes(site, posts, archive, manifest, series):
    # A series, draft-only pack or last page can disappear between incremental builds.
    # Remove only the index files this renderer marked, never the archived articles.
    for pattern in ("Page/*/index.html", "Archive/*/index.html", "Series/index.html", "Series/*/index.html",
                    "Photos/index.html", "Photos/*/index.html"):
        for previous in site.glob(pattern):
            if previous.is_file() and not previous.is_symlink() and previous.resolve().is_relative_to(site.resolve()):
                with previous.open(encoding="utf-8") as handle:
                    if '<meta name="generated-index"' in handle.read(800):
                        previous.unlink()

    def save(key, title, mast, body, kind="", description="", noindex=False):
        marker = ""
        if key == "Series" or key.startswith(("Page/", "Archive/", "Series/")):
            marker = '<meta name="generated-index" content="catalog">'
        target = site / key / "index.html"
        target.parent.mkdir(exist_ok=True, parents=True)
        target.write_text(page(title, f"/{key}/" if key else "/", mast, body,
                               description=description, marker=marker, kind=kind, noindex=noindex), encoding="utf-8")

    render_series(series, save)
    entries = [p for p in posts + archive if p.get("pack") and not p.get("packAbout")]
    entries.sort(key=lambda p: datetime.fromisoformat(p["date"].replace("Z", "+00:00")), reverse=True)
    groups = {}
    for item in entries:
        groups.setdefault(item["pack"], []).append(item)
    posts = [p for p in posts if not p.get("pack")]
    intro = f"""<div><h1>{e(SITE_NAME)}</h1><p>秋荷一滴露，清夜坠玄天。</p>
<div class="bio">目前比较感兴趣的是计算机，数学和音乐。<a href="/About/">请多多指教！</a></div></div>
<figure class="mast-art"><img class="seal" src="/assets/home-mark.png" width="140" height="140" alt=""></figure>"""
    from .selection import weekly
    ordered = posts + entries
    picks = weekly(site, ordered)
    size = 8
    pages = max(1, (len(ordered) + size - 1) // size)
    for number in range(1, pages + 1):
        key = "" if number == 1 else f"Page/{number}"
        title = SITE_NAME if number == 1 else f"第 {number} 页"
        current = ordered[(number - 1) * size:number * size]
        summary = "" if number == 1 else f"{SITE_NAME}往期文章第 {number} 页。{listed(current)}。"
        save(key, title, intro, feed(ordered, number, size, picks, has_series=bool(series)), "home", summary)
    for section in ("Blog","Muse"):
        title = SECTIONS[section][0]
        mast = f'<h1>{title}</h1>' + (f'<p>{series_link()}</p>' if series else "")
        save(section, title, mast, collection([p for p in posts if p["section"] == section]))
    topics = sorted({p["category"] for p in posts} | {t for p in posts for t in p["tags"]})
    shortcuts, topics_html = [], []
    for i, topic in enumerate(topics):
        subset = [p for p in posts if p["category"] == topic or topic in p["tags"]]
        shortcuts.append(f'<a class="action" href="#t{i}">{icon("hashtag")}{e(topic)} · {len(subset)}</a>')
        topics_html.append(f'<section id="t{i}"><h2>{e(topic)}</h2>{collection(subset)}</section>')
    save("Topics", "主题", '<h1>主题</h1><p><a class="action" href="/Topics/Atlas/">文章坐标 →</a></p>', '<div class="choices surface">'+''.join(shortcuts)+'</div>'+''.join(topics_html))
    save("Archive", "归档", "<h1>归档</h1>", directory(groups, manifest))
    for slug, entries in groups.items():
        spec = manifest[slug]
        title = spec["title"]
        choices = ''.join(f'<button data-year="{year}" aria-pressed="{str(not year).lower()}">{year or "全部"}</button>'
                          for year in ["", *sorted({p["date"][:4] for p in entries}, reverse=True)])
        months = sorted({p["date"][:7] for p in entries}, reverse=True)
        options = ''.join(f'<option value="{m}">{m.replace("-", " 年 ")} 月</option>' for m in months)
        about = f'<a class="action" href="{e(spec["about"])}">{icon("user")}当时的 About</a>' if spec.get("about") else ""
        toolbar = f"""<div class="choices surface">{choices}
<select id="month" aria-label="按月查看"><option value="">全部月份</option>{options}</select>
{about}<a class="action" href="/Search/?scope=pack-{slug}">{icon('magnifying-glass')}搜本组</a></div>"""
        grid = ''.join(archive_card(p, i < 3) for i,p in enumerate(entries))
        mast = f'<h1>{e(title)}</h1><p>{years(entries)}　·　{len(entries)} 篇</p>'
        save(f"Archive/{slug}", title + " · 归档", mast, toolbar+f'<div class="grid">{grid}</div>',
             description=f"{title}归档，{years(entries)} 年，共 {len(entries)} 篇。{listed(entries)}。")
    options = ''.join(f'<option value="{k}">{SECTIONS[k][0]}</option>' for k in ["Blog","Muse","Archive"])
    options += ''.join(f'<option value="pack-{slug}">↳ {e(manifest[slug]["title"])}</option>' for slug in groups)
    if series:
        scopes = ''.join(f'<option value="series-{slug}">{e(item["title"])}</option>' for slug, item in series.items())
        options += f'<optgroup label="系列">{scopes}</optgroup>'
    save("Search", "搜索", "<h1>搜索</h1>", f"""<div class="search surface"><div class="field">
{icon("magnifying-glass")}<input id="query" type="text" role="searchbox" autocomplete="off" aria-label="搜索全文" placeholder="搜索标题或正文">
{button("xmark","清除搜索",'id="clear"')}<select id="scope" aria-label="搜索范围"><option value="">全部</option>{options}</select></div>
<p id="search-status" role="status"></p><div id="search-results"></div></div>""")


def render_reader(source, path, record=None):
    soup = BeautifulSoup(source, "html.parser")
    area = soup.select_one("article,main")
    archived = path.startswith("/Archive/")
    section = path.strip("/").split("/")[0]
    if archived:
        area = area.select_one(".article-content, .main-content-body")
        if not area:
            raise ValueError(f"缺少历史正文 {path}")
        content = str(area)
    else:
        normalize_notes(soup, area)
        normalize_links(area)
        for time in area.select("time.updated-date"):
            time.attrs.pop("data-geo", None)
            time["data-place"] = record["place"] if record else ""
            time["data-timezone"] = record["timezone"] if record else "Asia/Shanghai"
        for tag in area.select(".created-date-wrapper,.draft-banner,img[data-cover]"):
            tag.decompose()
        title = area.select_one("h1,h2")
        display_title = title.get_text(strip=True) if title and not soup.select_one(".paper") else (soup.select_one(".mast h1") or soup.title).get_text(strip=True)
        if title and not soup.select_one(".paper") and (not record or title.get_text(strip=True) == record["title"]):
            title.decompose()
        content = area.decode_contents()
    if record is not None and not record.get("description") and not record.get("packAbout"):
        record["description"] = first_paragraph(area)
    meta = ''.join(map(str, soup.select('head script[src*="/mathjax/"]')))
    meta += '<script defer src="/assets/reading.js"></script><script defer src="/assets/photo.js"></script>'
    mast = ""
    series_footer = ""
    if record:
        title = record["title"]
        stamp = record["date"]
        location = e(record.get("place", ""))
        category = e(record["category"])
        clock = f'<time datetime="{e(stamp)}">{stamp[:10]}</time>'
        if not archived:
            zone = e(record["timezone"])
            clock = f'<time class="article-date created-date" data-place="{location}" data-timezone="{zone}" datetime="{e(stamp)}">{stamp[:10]}</time>'
        parent = f"/{section}/"
        if record.get("pack"):
            parent = f'/Archive/{record["pack"]}/'
            category = e(record["packTitle"])
        series_links, series_footer = series_navigation(record)
        mast = f'<h1>{e(title)}</h1><div class="byline"><a href="{parent}">{icon("folder-open")}{category}</a><span>{icon("calendar-days")}{clock}</span>{series_links}</div>'
        if record.get("draft"):
            mast += '<span class="draft-banner">草稿预览</span>'
        if record.get("cover"):
            alt = title + "原封面" if archived else record.get("coverAlt", "")
            content = f'<img class="original" data-cover src="{e(record["cover"])}" alt="{e(alt)}">' + content
    else:
        title = display_title
        mast = f'<h1>{e(title)}</h1>'
    if not archived:
        meta += '<script defer src="/assets/date-location.js"></script>'
    if not archived and 'marginnote' in content:
        meta += '<noscript><style>.paper article .marginnote[id]{display:block;position:static;width:auto;margin-top:1em}</style></noscript>'
    notes = ' has-sidenotes' if 'marginnote' in content else ''
    return page(title,path,mast,f'<div class="paper surface{notes}"><article>{content}</article>{series_footer}</div>',meta=meta,kind="reader",record=record)


def render_legacy(site, archive, aliases):
    for entry in archive:
        path = entry["url"]
        relative = unquote(path).strip("/") + "/index.html"
        source = Path("content") / relative
        if not source.is_file():
            raise FileNotFoundError(source)
        if entry["cover"] and not (Path("content") / unquote(entry["cover"]).lstrip("/")).is_file():
            raise FileNotFoundError(entry["cover"])
        target = site / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        result = render_reader(source.read_text(encoding="utf-8"), path, entry)
        target.write_text(result, encoding="utf-8")
    for alias, original in aliases.items():
        target = site / alias.strip("/") / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes((site / original.strip("/") / "index.html").read_bytes())
