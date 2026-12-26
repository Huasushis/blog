"""One HTML head for Typst, Markdown, imported posts and generated navigation."""
from datetime import datetime
from html import escape
import json
from pathlib import Path
import subprocess
from urllib.parse import quote, unquote

from site_settings import AUTHOR, DESCRIPTION, ORIGIN, SITE_NAME
from .share import images

AUTHOR_PAGE = ORIGIN + "/About/"
ART_DESC = "粉发少女抱书坐在海边山崖，身后是天文台与星轨。"


def absolute(path):
    return ORIGIN + quote(unquote(path), safe="/-._~")


def modified(source):
    # A checkout's mtime dates the build. Unknown editorial dates stay unknown.
    try:
        result = subprocess.run(["git", "log", "-1", "--format=%cI", "--", str(source)],
                                capture_output=True, text=True, encoding="utf8", timeout=6)
        raw = result.stdout.strip()
        if result.returncode or not raw:
            return None
        return datetime.fromisoformat(raw).isoformat()
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


def excerpt(text, length=155):
    clean = " ".join(text.split())
    return clean if len(clean) <= length else clean[:length-1].rstrip() + "…"


def listed(names, count=3):
    return "、".join(f"《{item['title']}》" for item in names[:count])


def description_for(path, title, record):
    if path == "/":
        return DESCRIPTION
    if path == "/About/":
        return f"混氏新子（{AUTHOR}）的自我介绍。名字和头像的来历、感兴趣的方向与联系方式。"
    if record:
        if record.get("packAbout"):
            return f"混氏新子在{record['packTitle']}时期写的自我介绍，保留当时的原文。"
        return record.get("seoDescription") or record.get("description") or record.get("text") or f"《{title}》，{AUTHOR} 的{record['category']}文章。"
    return {
        "/Blog/": f"{AUTHOR} 的数学、计算机与科学技术文章。",
        "/Muse/": f"{SITE_NAME}的随笔与日常实验。",
        "/Topics/": "按分类和标签阅读文章，也可以在文章坐标里查看不同主题之间的联系。",
        "/Topics/Atlas/": "在文章坐标里拖动时间、分类、篇幅、分区和标签，沿着文章之间的连线浏览全文与归档。",
        "/Archive/": "按人生阶段整理的文章和旧站记录，保留当年的题目、文字与图片。",
        "/Search/": f"在{SITE_NAME}搜索标题和正文，按文章、Muse 或归档范围查看命中片段。",
    }.get(path, f"{title} · {SITE_NAME}")


def head(title, path, record=None, description="", *, noindex=False):
    home = path == "/"
    about = path == "/About/" or bool(record and record.get("packAbout"))
    article = bool(record and not about)
    canonical = absolute(path)
    if home:
        label = SITE_NAME
        page_title = f"{SITE_NAME} · {AUTHOR} 的博客"
    else:
        label = title
        if record and record.get("packAbout"):
            label = f"{title} · {record['packTitle']}时期"
        page_title = f"{label} · {SITE_NAME}"
    summary = excerpt(description or description_for(path, label, record))
    assets = images(record)
    image_alt = ((record.get("coverAlt") or f"《{label}》的封面")
                 if record and record.get("cover") else ART_DESC)
    fields = [f"<title>{escape(page_title)}</title>",
              f'<link rel="canonical" href="{escape(canonical)}">']

    def tag(key, value):
        if value is not None:
            attr = "property" if key.startswith(("og:", "article:")) else "name"
            fields.append(f'<meta {attr}="{key}" content="{escape(str(value))}">')

    tag("description", summary)
    tag("author", AUTHOR)
    excluded = noindex or path == "/Search/" or bool(record and record.get("draft"))
    tag("robots", "noindex,follow" if excluded else "max-image-preview:large")
    tag("og:locale", "zh_CN")
    tag("og:site_name", SITE_NAME)
    tag("og:title", label)
    tag("og:type", "article" if article else "profile" if about else "website")
    tag("og:url", canonical)
    tag("og:description", summary)
    for kind in ("og", "square"):
        url, width, height = assets[kind]
        tag("og:image", absolute(url))
        tag("og:image:type", "image/jpeg")
        tag("og:image:width", width)
        tag("og:image:height", height)
        tag("og:image:alt", image_alt)
    tag("twitter:card", "summary_large_image")
    tag("twitter:title", label)
    tag("twitter:description", summary)
    tag("twitter:image", absolute(assets["wide"][0]))
    tag("twitter:image:alt", image_alt)

    author = {"@type": "Person", "@id": AUTHOR_PAGE + "#author", "name": AUTHOR, "url": AUTHOR_PAGE}
    website = {"@type": "WebSite", "@id": ORIGIN + "/#site", "name": SITE_NAME, "url": ORIGIN + "/"}
    if home:
        data = {**website, "author": author}
    else:
        item_type = "ProfilePage" if about else "SearchResultsPage" if path == "/Search/" else "CollectionPage"
        data = {"@type": item_type, "url": canonical, "name": label, "isPartOf": website}
        if about:
            data["mainEntity"] = author
    if article:
        published = record["date"]
        tag("date", published)
        tag("article:published_time", published)
        tag("article:author", AUTHOR_PAGE)
        tag("article:section", record.get("category"))
        for keyword in record.get("tags", []):
            tag("article:tag", keyword)
        data.update({"@type": "BlogPosting", "headline": label, "mainEntityOfPage": canonical,
                     "datePublished": published, "author": author,
                     "image": [absolute(assets[k][0]) for k in ("16x9", "4x3", "square")]})
        if record.get("modified"):
            tag("article:modified_time", record["modified"])
            data["dateModified"] = record["modified"]
    if path == "/About/":
        changed = modified(Path("content/About"))
        if changed:
            data["dateModified"] = changed
    if data.get("dateModified"):
        tag("updated", data["dateModified"])
    data.update(description=summary, inLanguage="zh-CN")
    # Neither HTML tags nor closing script elements in user-supplied text can escape JSON.
    encoded = json.dumps({"@context": "https://schema.org", **data}, ensure_ascii=False,
                         separators=(",", ":")).replace("<", "\\u003c")
    fields.append(f'<script type="application/ld+json">{encoded}</script>')
    return "\n".join(fields)
