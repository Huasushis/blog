# /// script
# requires-python = ">=3.10"
# dependencies = ["beautifulsoup4==4.14.3", "Pillow==12.1.1"]
# ///
"""Verify deployed-format HTML and actual card bytes, including aliases and drafts."""
from functools import lru_cache
import json
from pathlib import Path
import sys
from urllib.parse import unquote
import xml.etree.ElementTree as ET

from bs4 import BeautifulSoup
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from site_settings import ORIGIN, SITE_NAME

site = Path("_site")
posts = json.loads((site / "search.json").read_text(encoding="utf8"))
articles = {unquote(p["url"]): p for p in posts if not p.get("packAbout")}
pages, locations, seen, art = set(), {}, set(), set()


@lru_cache(maxsize=2048)
def verify_image(url, width, height):
    assert url.startswith(ORIGIN + "/share-images/"), url
    path = site / url[len(ORIGIN)+1:]
    with Image.open(path) as img:
        assert img.format == "JPEG" and img.size == (width, height), (path, img.size)
        img.verify()
    art.add(path)


for page in site.rglob("index.html"):
    with page.open(encoding="utf8") as stream:
        soup = BeautifulSoup(stream.read(32768).partition("</head>")[0], "html.parser")
    def value(name):
        field = "property" if name.startswith(("og:", "article:")) else "name"
        tags = soup.find_all("meta", attrs={field: name})
        assert len(tags) == 1 and tags[0].get("content", "").strip(), (page, name)
        return tags[0]["content"]
    assert len(soup.select("title")) == len(soup.select('link[rel="canonical"]')) == 1
    canonical = soup.select_one('link[rel="canonical"]')["href"]
    assert canonical == value("og:url") and canonical.startswith(ORIGIN+"/"), page
    relative = unquote(canonical[len(ORIGIN):])
    assert " " not in canonical and (site / relative[1:] / "index.html").is_file(), page
    # Alias copies retain the article canonical, but internal lists must point to themselves.
    if relative != "/" + page.relative_to(site).as_posix()[:-10]:
        assert relative in articles and page.read_bytes() == (site / relative[1:] / "index.html").read_bytes(), page
    assert value("og:title") == value("twitter:title"), page
    assert value("og:site_name") == SITE_NAME and SITE_NAME in soup.title.get_text(), page
    assert value("description") == value("og:description") == value("twitter:description"), page
    assert value("twitter:card") == "summary_large_image"
    assert not soup.select('meta[property^="og:article:"]')
    schema = soup.select('script[type="application/ld+json"]')
    assert len(schema) == 1
    data = json.loads(schema[0].string)
    assert data["url"] == canonical and data["description"] == value("description")
    def og(key):
        return [el["content"] for el in soup.find_all("meta", property="og:image"+key)]
    assert og(":width") == ["1200","800"] and og(":height") == ["630","800"]
    assert len(og("")) == len(og(":alt")) == 2 and all(og(":alt"))
    verify_image(og("")[0], 1200, 630)
    verify_image(og("")[1], 800, 800)
    verify_image(value("twitter:image"), 1200, 600)
    assert value("twitter:image:alt")
    if relative in articles:
        p = articles[relative]
        seen.add(relative)
        assert value("og:type") == "article" and data["@type"] == "BlogPosting"
        assert value("og:title") == data["headline"] == p["title"]
        assert value("article:published_time") == data["datePublished"] == p["date"]
        assert data.get("dateModified") == p.get("modified")
        assert len(data["image"]) == 3 and data["image"][-1] == og("")[1]
        for url, dims in zip(data["image"], ((1200,675), (960,720), (800,800))):
            verify_image(url, *dims)
        if p.get("draft"):
            assert "noindex" in value("robots")
    if "noindex" not in value("robots"):
        locations[canonical] = data.get("dateModified")
    pages.add(page)

assert seen == set(articles), set(articles)-seen
assert ORIGIN + "/Search/" not in locations
nodes = ET.parse(site / "sitemap.xml").findall("{*}url")
pairs = {node.findtext("{*}loc"): node.findtext("{*}lastmod") for node in nodes}
assert len(nodes) == len(pairs) and pairs == locations
if (site / "feed.xml").exists():
    assert not {ORIGIN + p["url"] for p in posts if p.get("draft")}.intersection(
        node.text for node in ET.parse(site / "feed.xml").findall(".//item/link"))
assert ORIGIN + "/" in locations
print(f"SEO audit: {len(pages)} pages, {len(seen)} articles, {len(art)} linked images, "
      f"{len(locations)} canonical sitemap URLs, {sum(bool(v) for v in pairs.values())} verified lastmod values")
