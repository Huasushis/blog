"""Import a checked-out snapshot of Huasushis/huasushis.github.io."""
import json
import shutil
import sys
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit, urlunsplit
from bs4 import BeautifulSoup
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from publishing import document, post_list

source=Path(sys.argv[1]).resolve()
destination=Path("content/Archive/high-school")
destination.mkdir(parents=True,exist_ok=True)
prefix="/Archive/high-school"
records=[]
sources=json.loads(Path("content/Archive/assets/remote/sources.json").read_text(encoding="utf-8"))
mirrors={url:"/Archive/assets/remote/"+name for name,url in sources.items()}
for directory in ("img","images","assets","pdf"):
    if (source/directory).exists():
        shutil.copytree(source/directory,destination/directory,dirs_exist_ok=True)
pages=sorted(list(source.glob("202[34]/*/index.html"))+[source/"about/index.html"])
for page in pages:
    soup=BeautifulSoup(page.read_text(encoding="utf-8"),"html.parser")
    body=soup.select_one(".article-content") or soup.select_one(".main-content-body")
    if body is None:
        raise ValueError(f"正文未找到 — {page}")
    title=soup.title.get_text().removesuffix(" - Huasushis 's Blog")
    relative=page.relative_to(source)
    url=prefix+"/"+quote(relative.parent.as_posix())+"/"
    published=soup.select_one('meta[property="article:published_time"]')
    date=published["content"] if published else "2024-01-01"
    cover_tag=soup.select_one("img.object-cover") if relative.parts[0] != "about" else None
    cover=(cover_tag.get("data-src") or cover_tag.get("src","")) if cover_tag else ""
    for tag in body.select("script"):
        tag.decompose()
    for frame in body.select("iframe"):
        frame["loading"]="lazy"
        frame["title"]=frame.get("title") or title+" · 嵌入内容"
    # These two coefficient expressions were parsed as Markdown links in the old site.
    for link in body.select('a[href="F%5E2"], a[href="1+x+x%5E2+%5Ccdots+x%5Em"]'):
        notation=soup.new_tag("code")
        notation.string="["+link.get_text()+"]("+unquote(link["href"])+")"
        link.replace_with(notation)
    for tag in body.find_all():
        if tag.name == "img" and tag.get("data-src"):
            tag["src"] = tag["data-src"]
        for attr in list(tag.attrs):
            if attr.startswith("on"): del tag[attr]
        for attr in ("href","src","data-src","poster"):
            val=tag.get(attr,"")
            if val in mirrors:
                tag[attr]=mirrors[val]
                continue
            if val == "oi-wiki.org":
                val = "https://oi-wiki.org/"
                tag[attr] = val
            if unquote(val).startswith('"https://'):
                val=unquote(val).strip('"')
                tag[attr]=val
            parts=urlsplit(val)
            if parts.netloc in {"huasushis.vercel.app","blog.huasushis.cn","huasushis.github.io"} or (val.startswith("/") and not val.startswith("//")):
                local=unquote(parts.path).lstrip("/")
                if local.endswith("hidden") and (source/local.removesuffix("hidden")).is_file():
                    local=local.removesuffix("hidden")
                if not (source/local).exists() and (source/"img"/local).is_file():
                    local="img/"+local
                tag[attr]=urlunsplit(("", "",prefix+"/"+quote(local,safe="/%"),parts.query,parts.fragment))
        if tag.name=="svg" and "viewbox" in tag.attrs:
            tag["viewBox"]=tag.attrs.pop("viewbox")
    if cover in mirrors:
        cover=mirrors[cover]
    elif cover:
        parts=urlsplit(cover)
        if parts.netloc in {"huasushis.vercel.app","blog.huasushis.cn","huasushis.github.io"} or not parts.netloc:
            local=unquote(parts.path).lstrip("/")
            if local.endswith("hidden") and (source/local.removesuffix("hidden")).is_file():
                local=local.removesuffix("hidden")
            if not (source/local).exists() and (source/"img"/local).exists():
                local="img/"+local
            cover=prefix+"/"+quote(local,safe="/%")
    heading=BeautifulSoup("","html.parser")
    h=heading.new_tag("h1");h.string=title;heading.append(h)
    p=heading.new_tag("p");p.string=f"高中归档 · {date[:10]}";heading.append(p)
    if cover:
        image=heading.new_tag("img",src=cover,alt=title+"原封面");heading.append(image)
    out=destination/relative
    out.parent.mkdir(exist_ok=True,parents=True)
    out.write_text(document(title,str(heading)+str(body),path=url),encoding="utf-8")
    records.append(dict(title=title,date=date,url=url,section="Archive",category="高中归档",
                        description="",text=body.get_text(" ",strip=True),cover=cover))
records.sort(key=lambda p:p["date"],reverse=True)
assert len(records)==128
Path("homepage/archived-posts.json").write_text(json.dumps(records,ensure_ascii=False),encoding="utf-8")
body='<h1>高中归档</h1><p>2023—2024 年的游记、题解和日常。</p>'
body+='<p><a href="/Archive/high-school/about/">当时的 About</a> · <a href="/Search/">搜索旧文</a></p>'
body+=post_list([p for p in records if "/about/" not in p["url"]])
Path("content/Archive/index.html").write_text(document("高中归档",body,path="/Archive/"),encoding="utf-8")
print(f"Imported {len(records)-1} articles and the old About page.")
