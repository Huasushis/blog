"""Archive membership is independent of an article's URL, format and publication date."""
import json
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


def _data_file(path):
    root = Path(__file__).resolve().parent
    resolved = (root / path).resolve()
    if resolved.suffix != ".json" or not resolved.is_relative_to(root):
        raise ValueError(f"归档数据应为 homepage 下的 JSON 文件 — {path}")
    return json.loads(resolved.read_text(encoding="utf8"))


def snapshots(manifest):
    """Attach imported metadata once so search, Atlas and selection all agree."""
    records, aliases = [], {}
    seen = set()
    for slug, spec in manifest.items():
        if not spec.get("snapshot"):
            continue
        prefix = f"/Archive/{slug}"
        if not (Path("content/Archive") / slug).is_dir():
            raise ValueError(f"缺少快照目录 content/Archive/{slug}")
        topics = _data_file(spec["taxonomy"]) if spec.get("taxonomy") else {}
        thumbnails = spec.get("thumbnails")
        if thumbnails and not re.fullmatch("[a-z0-9-]+", thumbnails):
            raise ValueError(f"缩略图目录名有误 — {slug}")
        local = set()
        for entry in _data_file(spec["snapshot"]):
            url = unquote(entry["url"])
            path = url.removeprefix(prefix)
            if (not url.startswith(prefix + "/") or not path.endswith("/") or url in seen
                    or any(part in ("", ".", "..") for part in path.strip("/").split("/"))
                    or any(c in path for c in "\\?#:")):
                raise ValueError(f"快照路径无效或重复 — {url}")
            seen.add(url)
            local.add(path)
            assign(entry, slug, manifest)
            if path in topics:
                entry["category"], entry["tags"] = topics[path]
            cover = entry.setdefault("cover", "")
            if thumbnails and cover:
                thumb = thumbnails + "/" + Path(cover).name + ".webp"
                if (Path(__file__).parent / "atlas" / thumb).is_file():
                    entry["thumb"] = thumb
            records.append(entry)
        for alias, path in spec.get("aliases", {}).items():
            if (not re.fullmatch(r"/Archive/[a-z0-9-]+/", alias) or alias.split("/")[2] in manifest
                    or alias in aliases or path not in local):
                raise ValueError(f"存档别名冲突或找不到原文 — {alias}")
            aliases[alias] = prefix + path
    return records, aliases
