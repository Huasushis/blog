"""Article browser. Build the similarity index once, off the reader's device."""
from collections import Counter, defaultdict
import json
import math
from pathlib import Path
import re
import shutil
from urllib.parse import unquote

from homepage import page, icon

HERE = Path(__file__).parent
# Restored from category links and article:tag in the 127 original Hexo posts.
TAXONOMY = json.loads((HERE / "taxonomy.json").read_text(encoding="utf8"))
SECTIONS = {"Blog": "文章", "Muse": "Muse", "Archive": "归档"}


def tokens(text):
    for word in re.findall(r"[a-z]{2,}|[\u4e00-\u9fff]+", text.lower()):
        if word.isascii():
            if word not in {"int", "void", "return", "for", "if", "long", "else", "std", "const"}:
                yield word
        else:
            for a, b in zip(word, word[1:]):
                if a not in "的了是和与在就把有我这也" and b not in "的了和与是有就我一":
                    yield a + b


def place(rows, gram):
    """Classical MDS for unit vectors: centering the cosine Gram matrix
    is equivalent to double-centering -1/2 of squared Euclidean distances.
    Keep two principal coordinates. Deterministic seeds avoid random flips.
    """
    n = len(rows)
    if not n:
        return
    means = [sum(row) / n for row in gram]
    average = sum(means) / n
    matrix = [[gram[i][j] - means[i] - means[j] + average
               for j in range(n)] for i in range(n)]
    for row in rows:
        row["plane"] = []
    for factor in (1.37, 2.43):
        v = [math.sin((i + 1) * factor) for i in range(n)]
        value = 0
        for _ in range(60):
            w = [sum(a * b for a, b in zip(line, v)) for line in matrix]
            norm = math.hypot(*w)
            if norm < 1e-10:
                value = 0
                break
            delta = abs(norm - value)
            v = [x / norm for x in w]
            value = norm
            if delta < norm * 1e-9:
                break
        for i, row in enumerate(rows):
            row["plane"].append(round(v[i] * math.sqrt(value), 7))
            for j in range(n):
                matrix[i][j] -= value * v[i] * v[j]


def similarities(rows, bodies):
    """Cosine of concatenated text, tag and category vectors. No dates or pictures."""
    docs = []
    freq = Counter()
    for row, body in zip(rows, bodies):
        bag = Counter(tokens(body[:9000]))
        for term in tokens(row["title"]):
            bag[term] += 5
        docs.append(bag)
        freq.update(bag.keys())
    vectors = []
    for row, bag in zip(rows, docs):
        weights = {w: (1 + math.log(n)) * math.log((len(docs) + 1) / freq[w])
                   for w, n in bag.items() if freq[w] > 1}
        norm = math.hypot(*weights.values()) or 1
        vec = {w: value / norm for w, value in weights.items()}
        for tag in row["tags"]:
            vec["#" + tag] = .79 / math.sqrt(len(row["tags"]))
        vec["@" + row["kind"]] = .36 if row["kind"] == "总结" else .63
        norm = math.hypot(*vec.values()) or 1
        vectors.append({w: v / norm for w, v in vec.items()})
    # Inverted index avoids comparing unrelated documents. Keep only local neighbors.
    index = defaultdict(list)
    for i, vec in enumerate(vectors):
        for word, value in vec.items():
            index[word].append((i, value))
    gram = []
    for i, (row, vec) in enumerate(zip(rows, vectors)):
        scores = Counter()
        for word, v in vec.items():
            for j, weight in index[word]:
                if i != j:
                    scores[j] += weight * v
        gram.append([1. if i == j else scores.get(j, 0.) for j in range(len(rows))])
        row["near"] = []
        for j, score in scores.most_common(40):
            other = rows[j]
            words = sorted((w for w in vec if w in vectors[j] and w[0] not in "#@"),
                           key=lambda w: -vec[w] * vectors[j][w])
            shared = [t for t in row["tags"] if t in other["tags"]]
            reason = ("#" + shared[0] if shared else
                      "同属" + row["kind"] if row["kind"] == other["kind"] else
                      "共现 · " + words[0] if words else "")
            # Do not fill a ring with chance two-character overlaps.
            if score < .07 and not shared:
                continue
            if reason:
                row["near"].append([j, round(score, 5), reason])
    place(rows, gram)


def catalog_rows(catalog):
    rows, bodies = [], []
    for post in catalog:
        if post.get("draft") or post.get("packAbout"):
            continue
        kind, tags = post["category"], post.get("tags", [])
        if post["url"].startswith("/Archive/high-school/"):
            key = unquote(post["url"]).removeprefix("/Archive/high-school")
            kind, tags = TAXONOMY.get(key, (kind, tags))
        text = " ".join(post.get("text", "").split())
        cover = post.get("cover") or ""
        thumb = "thumbs/" + Path(cover).name + ".webp" if cover.startswith("/Archive/high-school/") else ""
        rows.append(dict(title=post["title"], date=post["date"][:10], section=post["packTitle"] + "归档" if post.get("pack") else SECTIONS[post["section"]],
                         url=post["url"], tags=tags, kind=kind, size=len(re.sub(r"\s+", "", text)),
                         excerpt=(post.get("description") or text)[:160], cover=cover,
                         thumb=thumb if thumb and (HERE / thumb).is_file() else cover))
        bodies.append(text)
    similarities(rows, bodies)
    return rows


def render_atlas(site, catalog):
    dest = site / "Topics/Atlas"
    dest.mkdir(parents=True, exist_ok=True)
    for name in ("atlas.css", "atlas-map.js", "atlas.js", "reader.webp"):
        shutil.copyfile(HERE / name, dest / name)
    shutil.copytree(HERE / "thumbs", dest / "thumbs", dirs_exist_ok=True)
    rows = catalog_rows(catalog)
    if not rows:
        empty = page("主题", "/Topics/Atlas/", "<h1>主题</h1>", '<a class="action" href="/Topics/">按分类</a>')
        (dest / "index.html").write_text(empty,encoding="utf8")
        return
    data = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    markup = (HERE / "view.html").read_text(encoding="utf8")
    markup = re.sub(r"@icon\(([\w-]+)\)", lambda m: icon(m[1]), markup)
    markup += '<script id="library" type="application/json">' + data + '</script>'
    meta = (
            '<link rel="stylesheet" href="atlas.css"><script defer src="atlas-map.js"></script><script defer src="atlas.js"></script>')
    html = page("文章坐标 · 新子文鉴", "/Topics/Atlas/", "", markup, meta=meta, kind="atlas")
    style = '<link rel="stylesheet" href="atlas.css">'
    html = html.replace(style, "").replace("</head>", style + "</head>")
    (dest / "index.html").write_text(html, encoding="utf8")
