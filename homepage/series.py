"""Reading order is independent of the author's life stages and publication feed."""
from datetime import datetime, timezone
from pathlib import Path
import re
from urllib.parse import unquote

import yaml


def load(sources, archive):
    path = Path(__file__).with_name("series.yaml")
    if not path.is_file():
        return {}
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if data is None:
        return {}
    if not isinstance(data, dict):
        raise ValueError("homepage/series.yaml 需要按系列地址分组")
    known = {"/" + p.parent.relative_to("content").as_posix() + "/" for p in sources}
    known.update(unquote(p["url"]) for p in archive if not p.get("packAbout"))
    for slug, spec in data.items():
        if not isinstance(slug, str) or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
            raise ValueError(f"系列地址应使用小写英文、数字和连字符 — {slug}")
        if not isinstance(spec, dict):
            raise ValueError(f"缺少系列配置 — {slug}")
        extra = spec.keys() - {"title", "mode", "description", "articles", "draft"}
        if extra:
            raise ValueError(f"未识别的系列字段 — {slug} {extra}")
        if not isinstance(spec.get("title"), str) or not spec["title"].strip():
            raise ValueError(f"系列缺少名称 — {slug}")
        if spec.get("mode") not in ("book", "topic"):
            raise ValueError(f"系列 mode 应为 book 或 topic — {slug}")
        if type(spec.get("draft", False)) is not bool or not isinstance(spec.get("description", ""), str):
            raise ValueError(f"draft 应为布尔值，description 应为文本 — {slug}")
        if not isinstance(spec.get("articles"), list):
            raise ValueError(f"系列 articles 应为文章路径列表 — {slug}")
        seen = set()
        for url in spec["articles"]:
            key = unquote(url) if isinstance(url, str) else ""
            if key not in known or key in seen:
                raise ValueError(f"系列 {slug} 的文章地址不存在或重复 — {url}")
            seen.add(key)
    return data


def _published(post):
    date = datetime.fromisoformat(post["date"].replace("Z", "+00:00"))
    return date if date.tzinfo else date.replace(tzinfo=timezone.utc)


def collect(config, catalog, *, preview):
    """Filter before numbering. Never emit a reference to an unpublished page."""
    visible = {unquote(post["url"]): post for post in catalog}
    groups = {}
    for slug, spec in config.items():
        if spec.get("draft") and not preview:
            continue
        paths = map(unquote, spec["articles"])
        entries = [visible[path] for path in paths if path in visible]
        if not entries:
            continue
        book = spec["mode"] == "book"
        if not book:
            entries.sort(key=_published, reverse=True)
        preview_only = bool(spec.get("draft")) or all(p.get("draft") for p in entries)
        groups[slug] = {**spec, "entries": entries, "preview_only": preview_only}
        for index, post in enumerate(entries):
            ref = dict(slug=slug, title=spec["title"])
            if book:
                ref.update(chapter=index+1, total=len(entries))
                for key, pos in (("prev", index-1), ("next", index+1)):
                    if 0 <= pos < len(entries):
                        ref[key] = {k: entries[pos][k] for k in ("url", "title")}
            post.setdefault("series", []).append(ref)
    return groups
