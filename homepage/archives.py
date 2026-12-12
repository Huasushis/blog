"""Archive membership is independent of an article's URL, format and publication date."""
import re
from pathlib import Path
from urllib.parse import unquote

import yaml


def load():
    manifest = yaml.safe_load(Path(__file__).with_name("archives.yaml").read_text(encoding="utf-8")) or {}
    members = {}
    for slug, spec in manifest.items():
        if not isinstance(slug, str) or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
            raise ValueError(f"归档地址应使用小写英文、数字和连字符 — {slug}")
        if not isinstance(spec, dict) or not isinstance(spec.get("title"), str) or not spec["title"].strip():
            raise ValueError(f"归档缺少名称 — {slug}")
        about = spec.get("about")
        if about and (not about.startswith("/") or about.startswith("//") or "\\" in about):
            raise ValueError(f"归档的 About 只能指向站内页面 — {slug}")
        for path in spec.get("articles", []):
            path = unquote(path)
            if not re.fullmatch(r"/(?:Blog|Muse)/[^/]+/", path) or path in members:
                raise ValueError(f"文章地址有误或重复归档 — {path}")
            if not any((Path("content") / path.strip("/") / name).is_file() for name in ("index.md", "index.typ")):
                raise ValueError(f"找不到待归档文章 — {path}")
            members[path] = slug
    return manifest, members


def assign(post, slug, manifest):
    if slug:
        spec = manifest[slug]
        post.update(pack=slug, packTitle=spec["title"])
        if spec.get("about") == post["url"]:
            post["packAbout"] = True
