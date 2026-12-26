"""The source contract shared by manual entry, previews and the site builder."""
import json
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import yaml

SECTIONS = ("Blog", "Muse")
TEMPLATES = Path("examples")
KEYS = {"date", "draft", "publish", "pinned", "title", "description", "category",
        "tags", "place", "timezone", "cover", "cover_alt", "seo_description"}


def mapping(text, path):
    try:
        fields = yaml.safe_load(text)
    except yaml.YAMLError as error:
        raise ValueError(f"{path} 的 YAML 无法解析\n{error}") from error
    if not isinstance(fields, dict):
        raise ValueError(f"{path} 需要 YAML 键值对")
    return fields


def metadata(path):
    text = path.read_text(encoding="utf-8-sig")
    data = {}
    if path.suffix == ".md" and text.startswith("---\n"):
        end = re.search(r"(?m)^---[ \t]*$", text[4:])
        if not end:
            raise ValueError(f"{path} 文件头缺少单独一行的结束符 ---")
        data = mapping(text[4:4 + end.start()], path)
        text = text[4 + end.end():].lstrip("\n")
    if path.suffix == ".typ":
        # Legacy articles store three literal strings in template.with(...).
        # New entries put all metadata in post.yaml, including the article title.
        legacy = re.search(r"#show:\s*template\.with\((.*?)\)\s*(?:\n|$)", text, re.S)
        if legacy:
            for key in ("title", "description", "date"):
                item = re.search(r'\b' + key + r':\s*"([^"]*)"', legacy[1])
                if item:
                    data[key] = item[1]
    sidecar = path.parent / "post.yaml"
    if sidecar.is_file():
        data.update(mapping(sidecar.read_text(encoding="utf-8-sig"), sidecar))
    for key in ("draft", "publish", "pinned"):
        if key in data and type(data[key]) is not bool:
            raise ValueError(f"{path} 的 {key} 必须为 true 或 false，不能加引号")
    return data, text


def stamp(value):
    if isinstance(value, (date, datetime)):
        value = value.isoformat()
    moment = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def cover_path(source, value):
    if not isinstance(value, str) or not value.startswith("assets/") or "\\" in value or ".." in value.split("/"):
        raise ValueError(f"{source} 的头图应位于本篇的 assets/ 目录")
    image = source.parent / value
    if (not image.resolve().is_relative_to(source.parent.resolve() / "assets")
            or image.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}
            or any(part.startswith("_") for part in image.relative_to("content").parts)
            or not image.is_file()):
        raise ValueError(f"{source} 头图不可用 — {image}")
    return image


def validate(source, data):
    if data.get("publish") is False:
        return
    if not isinstance(data.get("title"), str) or not data["title"].strip():
        raise ValueError(f"{source} 缺少 title")
    try:
        stamp(data.get("date"))
    except (ValueError, TypeError) as error:
        raise ValueError(f"{source} 需要 ISO 日期，如 2026-04-12T14:00:00+08:00") from error
    for key in ("description", "seo_description", "category", "place", "timezone", "cover_alt"):
        if key in data and not isinstance(data[key], str):
            raise ValueError(f"{source} 的 {key} 应为字符串")
    tags = data.get("tags", [])
    if not isinstance(tags, str) and not (isinstance(tags, list) and all(isinstance(x, str) for x in tags)):
        raise ValueError(f"{source} 的 tags 应为文字或文字列表")
    if data.get("cover"):
        cover_path(source, data["cover"])


def sources():
    for section in SECTIONS:
        for path in sorted(Path("content", section).glob("*/index.*")):
            if path.suffix not in (".md", ".typ") or path.parent.name.startswith("_"):
                continue
            if path.suffix == ".md" and path.with_suffix(".typ").is_file():
                raise ValueError(f"同一地址不能同时有 index.md 与 index.typ — {path.parent}")
            yield path


def check():
    from homepage import archives, series
    manifest, _ = archives.load()
    snapshot, _ = archives.snapshots(manifest)
    series.load(sources(), snapshot)
    count = 0
    for source in sources():
        data, _ = metadata(source)
        validate(source, data)
        unknown = data.keys() - KEYS
        if unknown:
            print(f"{source} 未识别的元数据字段 {sorted(map(str, unknown))}")
        count += 1
    print(f"已检查 {count} 份稿件的元数据、头图路径、归档和系列清单。")


def article_path(value):
    route = value.strip("/")
    if not re.fullmatch(r"(Blog|Muse)/[\w-]+", route) or route.split("/")[1].startswith("_"):
        raise ValueError("请输入 Blog/slug 或 Muse/slug。目录名只能包含文字、数字、短横线和下划线，不能以下划线开头。")
    path = Path("content") / route
    if not path.resolve().is_relative_to(Path("content").resolve()):
        raise ValueError("文章必须位于 content 内")
    return path


def new_article(route, fmt, title, when=None):
    dest = article_path(route)
    if dest.exists():
        raise ValueError(f"{dest} 已存在。为避免覆盖，请换一个地址。")
    if not title.strip() or "\n" in title or "\r" in title:
        raise ValueError("标题需要一行非空文字")
    when = when or datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds")
    stamp(when)
    folder = TEMPLATES / ("typst" if fmt == "typ" else "markdown")
    files = {}
    for name in (("index.typ", "post.yaml") if fmt == "typ" else ("index.md",)):
        text = (folder / name).read_text(encoding="utf-8")
        if name != "index.typ":
            text = re.sub(r"(?m)^date: .*?$", lambda _: "date: " + json.dumps(when), text, count=1)
            text = re.sub(r"(?m)^title: .*?$", lambda _: "title: " + json.dumps(title, ensure_ascii=False), text, count=1)
        files[name] = text
    dest.mkdir(parents=True)
    (dest / "assets").mkdir()
    for name, text in files.items():
        (dest / name).write_text(text, encoding="utf-8")
        print(dest / name)
    print(f"预览  uv run build.py preview {route}")
    print("当前是草稿。发布前请核对 date 并将 draft 改为 false。")
