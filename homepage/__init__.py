"""Shared presentation for the two writing formats and the historical HTML snapshot."""
from html import escape as e
from pathlib import Path
import os
from urllib.parse import unquote
from bs4 import BeautifulSoup

SECTIONS = {
    "": ("首页", "house"), "Blog": ("文章", "book-open"), "Muse": ("Muse", "feather-pointed"),
    "Topics": ("主题", "tags"), "Archive": ("高中归档", "box-archive"), "About": ("关于", "user"),
}
SEARCH = '<a class="tool" href="/Search/" title="搜索" aria-label="搜索">{}</a>'


def icon(name):
    return f'<i aria-hidden="true" class="icon i-{name}" style="--svg:url(/assets/icons/{name}.svg)"></i>'


def button(name, label, attrs):
    return f'<button type="button" class="tool" title="{label}" aria-label="{label}" {attrs}>{icon(name)}</button>'


def navigation(section):
    # Navigation images and structural CSS adapted from Tania Rascia's MIT site.
    markers = {"":"/assets/home-mark.png", "Blog":"/assets/vendor/tania/nav-blog.png",
               "Muse":"/assets/muse.svg", "Topics":"/assets/vendor/tania/nav-projects.png",
               "Archive":"/assets/vendor/tania/nav-floppy.png", "About":"/assets/hs-avatar.jpg"}
    links = []
    for key, (label, _) in SECTIONS.items():
        url = f"/{key}/" if key else "/"
        current = ' aria-current="page"' if key == section else ""
        links.append(f'<a href="{url}"{current}><img width="24" height="24" class="marker" alt="" src="{markers[key]}">{label}</a>')
    find = '<img width="22" height="22" alt="" src="/assets/vendor/tania/nav-search.png">'
    return f"""<header class="top"><div class="bar">
<a class="brand" href="/"><img width="26" height="26" alt="" src="/assets/home-mark.png">huasushis.net</a>
<div class="tools">{SEARCH.format(find)}
{button('moon', '切换夜间模式', 'id="theme"')}
{button('bars', '打开导航', 'id="menu-toggle" aria-controls="menu" aria-expanded="false"')}</div>
<div class="identity"><img width="52" height="52" src="/assets/hs-avatar.jpg" alt="">
<p>混氏新子<br><a href="/About/">Huasushis</a></p></div>
<nav id="menu" aria-label="主导航">{''.join(links)}</nav>
<div class="connect"><a class="tool" href="https://github.com/Huasushis" aria-label="GitHub">{icon('github')}</a>
<a class="tool" href="/feed.xml" aria-label="RSS">{icon('rss')}</a></div>
</div></header>"""


def page(title, path, mast, body, *, meta="", kind=""):
    section = path.strip("/").split("/")[0]
    if os.environ.get("SITE_PREVIEW") == "true":
        meta += '<meta name="view-preview" content="1">'
    return f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title><link rel="canonical" href="https://huasushis.net{e(path)}">
<link rel="alternate" type="application/rss+xml" href="/feed.xml">
<link rel="icon" href="/assets/favicon.ico">{meta}
<script src="/assets/palette.js"></script><link rel="stylesheet" href="/assets/site.css">
<script defer src="/assets/site.js"></script></head><body class="{kind}">
{navigation(section)}<main><div class="sky"><div class="mast">{mast}</div></div>
<div class="wrap">{body}</div></main>
<footer><span>© Huasushis</span><span>建于乙巳年岁除</span>
<a class="tool" aria-label="GitHub" title="GitHub" href="https://github.com/Huasushis">{icon("github")}</a>
<a class="tool" aria-label="RSS" title="RSS" href="/feed.xml">{icon("rss")}</a></footer>
<a id="up" class="tool" href="#" title="回到顶部" aria-label="回到顶部" hidden>{icon("arrow-up")}</a>
</body></html>"""


def post_card(post):
    name, _ = SECTIONS[post["section"]]
    stamp = post['date'][:10]
    draft = ' · 草稿' if post["draft"] else ''
    pin = icon("bookmark") if post["pinned"] else ""
    return f"""<a class="post surface {post['section']}" href="{e(post['url'])}">
<div class="post-meta"><time>{pin}{stamp}</time><strong>{name}{draft}</strong></div>
<div class="summary"><h2>{e(post['title'])} {icon("arrow-up-right-from-square")}</h2>
<p>{e(post['description'])}</p></div><span class="category">{e(post['category'])}</span></a>"""


def collection(posts):
    return '<div class="posts">' + ''.join(map(post_card, posts)) + '</div>' if posts else '<p>暂无文章</p>'


def picture(post, eager=False):
    src = post["cover"]
    if not src:
        return f'<div class="thumb blank">{icon("pen-nib")}</div>'
    loading = 'eager' if eager else 'lazy'
    return (f'<div class="thumb"><img src="{e(src)}" alt="" loading="{loading}" '
            'decoding="async"></div>')


def archive_card(post, eager=False):
    return f"""<a class="album surface" href="{e(post['url'])}" data-year="{post['date'][:4]}" data-month="{post['date'][:7]}">
{picture(post, eager)}<div><time>{post['date'][:10]}</time><h3>{e(post['title'])}</h3>{icon("arrow-right")}</div></a>"""


def render_indexes(site, posts, archive):
    def save(key, title, mast, body, kind="", meta=""):
        target = site / key / "index.html"
        target.parent.mkdir(exist_ok=True, parents=True)
        target.write_text(page(title, f"/{key}/" if key else "/", mast, body,
                               meta=meta, kind=kind), encoding="utf-8")

    entries = [p for p in archive if not p['url'].endswith('/about/')]
    cards = ''.join(archive_card(p, i < 3) for i, p in enumerate(entries[:12]))
    prev = button("chevron-left", "上一组", 'data-turn="-1" aria-controls="shelf"')
    nxt = button("chevron-right", "下一组", 'data-turn="1" aria-controls="shelf"')
    shelf = f"""<section aria-label="高中归档"><div class="strip">
<h2>高中归档</h2>
<a class="action" href="/Archive/">全部 {len(entries)} 篇 {icon('arrow-right')}</a>
<div class="tools">{prev}{nxt}</div></div>
<div class="shelf" id="shelf" tabindex="0">{cards}</div></section>""" if entries else ""
    original = BeautifulSoup((site/"index.html").read_text(encoding="utf-8"), "html.parser")
    info = ''.join(map(str,original.select('head meta[name="description"], head meta[property], head meta[name^="twitter"]')))
    intro = """<div><h1>新子文鉴</h1><p>秋荷一滴露，清夜坠玄天。</p>
<div class="bio">目前比较感兴趣的是计算机，数学和音乐。<a href="/About/">请多多指教！</a></div></div>
<figure class="landscape"><img class="sunset" src="/Archive/assets/remote/sunset-4086848_1920.webp" alt="">
<img class="river" src="/Archive/assets/remote/river-4245261_1920.webp" alt="">
<img class="seal" src="/assets/home-mark.png" alt=""></figure>"""
    news = f'<div class="strip"><h2>最近更新</h2><a class="action" href="/Topics/">按主题 {icon("arrow-right")}</a></div>'
    save("", "新子文鉴", intro, news + collection(posts[:4]) + shelf, "home", info)
    for section in ("Blog","Muse"):
        title = SECTIONS[section][0]
        save(section, title, f'<h1>{title}</h1>', collection([p for p in posts if p["section"] == section]))
    topics = sorted({p["category"] for p in posts} | {t for p in posts for t in p["tags"]})
    shortcuts, groups = [], []
    for i, topic in enumerate(topics):
        subset = [p for p in posts if p["category"] == topic or topic in p["tags"]]
        shortcuts.append(f'<a class="action" href="#t{i}">{icon("hashtag")}{e(topic)} · {len(subset)}</a>')
        groups.append(f'<section id="t{i}"><h2>{e(topic)}</h2>{collection(subset)}</section>')
    save("Topics", "主题", "<h1>主题</h1>", '<div class="choices surface">'+''.join(shortcuts)+'</div>'+''.join(groups))
    if entries:
        choices = ''.join(f'<button data-year="{year}" aria-pressed="{str(not year).lower()}">{year or "全部"}</button>'
                          for year in ["", *sorted({p["date"][:4] for p in entries}, reverse=True)])
        months = sorted({p["date"][:7] for p in entries}, reverse=True)
        options = ''.join(f'<option value="{m}">{m.replace("-", " 年 ")} 月</option>' for m in months)
        toolbar = f"""<div class="choices surface">{choices}
<select id="month" aria-label="按月查看"><option value="">全部月份</option>{options}</select>
<a class="action" href="/Archive/high-school/about/">{icon('user')}当时的 About</a>
<a class="action" href="/Search/?scope=Archive">{icon('magnifying-glass')}搜旧文</a></div>"""
        grid = ''.join(archive_card(p, i < 3) for i,p in enumerate(entries))
        save("Archive","高中归档",f"<h1>高中归档</h1><p>2023 — 2024　·　{len(entries)} 篇</p>",
             toolbar+f'<div class="grid">{grid}</div>')
    options = ''.join(f'<option value="{k}">{SECTIONS[k][0]}</option>' for k in ["Blog","Muse","Archive"])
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
        # Incremental builds may read a previously wrapped Typst output.
        for time in area.select("time.updated-date"):
            time.attrs.pop("data-geo", None)
            time["data-place"] = record["place"] if record else ""
            time["data-timezone"] = record["timezone"] if record else "Asia/Shanghai"
        for tag in area.select(".created-date-wrapper,.draft-banner"):
            tag.decompose()
        title = area.select_one("h1,h2")
        display_title = title.get_text(strip=True) if title and not soup.select_one(".paper") else soup.title.get_text(strip=True)
        if title and not soup.select_one(".paper") and (not record or title.get_text(strip=True) == record["title"]):
            title.decompose()
        content = area.decode_contents()
    meta = ''.join(map(str,soup.select('head meta[name="description"], head meta[property], head meta[name^="twitter"], script[src*="/mathjax/"]')))
    meta += '<script defer src="/assets/reading.js"></script>'
    mast = ""
    if record:
        title = record["title"]
        stamp = record["date"]
        location = e(record.get("place", ""))
        category = e(record["category"])
        meta += f'<meta name="date" content="{e(stamp)}">'
        clock = f'<time datetime="{e(stamp)}">{stamp[:10]}</time>'
        if not archived:
            zone = e(record["timezone"])
            clock = f'<time class="article-date created-date" data-place="{location}" data-timezone="{zone}" datetime="{e(stamp)}">{stamp[:10]}</time>'
        mast = f'<h1>{e(title)}</h1><div class="byline"><a href="/{section}/">{icon("folder-open")}{category}</a><span>{icon("calendar-days")}{clock}</span></div>'
        if record.get("draft"):
            mast += '<span class="draft-banner">草稿预览</span>'
        if record.get("cover"):
            content = f'<img class="original" src="{e(record["cover"])}" alt="{e(title)}原封面">' + content
    else:
        title = display_title
        mast = f'<h1>{e(title)}</h1>'
    if not archived:
        meta += '<script defer src="/assets/date-location.js"></script>'
    notes = ' has-sidenotes' if 'marginnote' in content else ''
    return page(title,path,mast,f'<div class="paper surface{notes}"><article>{content}</article></div>',meta=meta,kind="reader")


def render_legacy(site, archive):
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
        if entry["title"] == "2024 省选游记：穿越迷雾":
            alias = site / "Archive/2024-provincial-selection/index.html"
            alias.parent.mkdir(parents=True,exist_ok=True)
            alias.write_text(result, encoding="utf-8")
