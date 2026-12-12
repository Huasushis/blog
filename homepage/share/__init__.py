"""Static share assets. Original covers never change, readers download no renderer."""
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
import os
import re
import subprocess
import tempfile
import unicodedata
from urllib.parse import unquote

from site_settings import HOST, SITE_NAME

HERE = Path(__file__).parent
ART = HERE / "observatory.png"
TEMPLATE = HERE / "card.typ"
SIZES = {"og": (1200, 630), "wide": (1200, 600), "16x9": (1200, 675),
         "4x3": (960, 720), "square": (800, 800)}
FOLDER = "share-images"
# Invalidate the public file names on template or image processing changes.
VERSION = sha256(Path(__file__).read_bytes() + TEMPLATE.read_bytes() + ART.read_bytes()).hexdigest()


def headline(title):
    """Balance up to three lines, avoiding a stranded last character."""
    clean = " ".join(title.split())
    def width(c):
        return 1 if unicodedata.east_asian_width(c) in "WFA" else .58
    total = 0
    for i, c in enumerate(clean):
        total += width(c)
        if total > 33:
            clean = clean[:i].rstrip() + "…"
            break
    rows = 1 if total <= 8 else 2 if total <= 18 else 3
    parts = []
    for remaining in range(rows, 1, -1):
        goal = sum(map(width, clean)) / remaining
        def penalty(i):
            score = abs(sum(map(width, clean[:i])) - goal)
            if clean[i] in "·、，。！？）》」：,.!?:;)]" or clean[i-1] in "（《「([":
                score += 3
            if clean[i-1:i+1].isascii() and clean[i-1:i+1].isalnum():
                score += 2
            return score
        if len(clean) < remaining:
            break
        cut = min(range(1, len(clean)-remaining+2), key=penalty)
        parts.append(clean[:cut].rstrip())
        clean = clean[cut:].lstrip()
    return "\n".join(parts+[clean])


def cover_source(url):
    root = Path("content").resolve()
    path = (root / unquote(url).lstrip("/")).resolve()
    if not url.startswith("/") or not path.is_relative_to(root) or not path.is_file():
        raise ValueError(f"分享头图不在内容目录内 — {url}")
    return path


@lru_cache(maxsize=1024)
def _digest(path, mtime, size):
    return sha256(path.read_bytes()).hexdigest()


def images(record=None):
    """One stable key for identical cover files, even across different posts."""
    cover = record.get("cover") if record else None
    title = record["title"] if record and not record.get("packAbout") else SITE_NAME
    if cover:
        path = cover_source(cover)
        stat = path.stat()
        identity = "cover:" + _digest(path, stat.st_mtime_ns, stat.st_size)
    else:
        identity = HOST + ":" + headline(title)
    result = {}
    for kind, dimensions in SIZES.items():
        # Narrow illustration crops deliberately omit type. Share them across titles.
        key = "art" if not cover and kind in ("4x3", "square") else identity
        name = sha256((VERSION + key).encode()).hexdigest()[:20]
        result[kind] = (f"/{FOLDER}/{name}-{kind}.jpg", *dimensions)
    return result


def typeset(title, height, output):
    result = subprocess.run(
        ["typst", "compile", "--ppi", "72", "--input", "domain=" + HOST,
         "--input", "headline=" + headline(title), "--input", f"height={height}",
         str(TEMPLATE), str(output)], capture_output=True, timeout=35,
        env={**os.environ, "RAYON_NUM_THREADS": "1"})
    if result.returncode:
        raise RuntimeError(result.stderr.decode("utf8", "replace")[:1500])


def generate(site, catalog):
    """One file at a time, with explicit pruning on preview → production rebuilds."""
    from PIL import Image, ImageOps
    dest = site / FOLDER
    dest.mkdir(parents=True, exist_ok=True)
    active = set()
    with tempfile.TemporaryDirectory() as work:
        proof = Path(work) / "card.png"
        for record in [None, *catalog]:
            cover = record.get("cover") if record else None
            for kind, (url, width, height) in images(record).items():
                output = site / url[1:]
                active.add(output)
                if output.is_file():
                    continue
                if cover:
                    source = cover_source(cover)
                elif kind in ("4x3", "square"):
                    source = ART
                else:
                    typeset(record["title"] if record else SITE_NAME, height, proof)
                    source = proof
                with Image.open(source) as img:
                    img.draft("RGB", (width, height))
                    flat = ImageOps.exif_transpose(img)
                    if "A" in flat.getbands() or "transparency" in flat.info:
                        rgba = flat.convert("RGBA")
                        flat = Image.new("RGB", rgba.size, "white")
                        flat.paste(rgba, mask=rgba.getchannel("A"))
                    focus = (.5, .5) if cover or source != ART else (.905, .5)
                    card = ImageOps.fit(flat.convert("RGB"), (width, height),
                                        Image.Resampling.LANCZOS, centering=focus)
                    card.save(output, "JPEG", quality=87, progressive=True)
    for path in dest.glob("*.jpg"):
        if re.fullmatch(r"[0-9a-f]{20}-(og|wide|16x9|4x3|square)\.jpg", path.name) and path not in active:
            path.unlink()
