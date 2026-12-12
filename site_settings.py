"""Site origin shared by the renderer and the standalone Actions scripts."""
from pathlib import Path
import re
from urllib.parse import urlsplit


def site_origin(config):
    matches = re.findall(r'^\s*website-url:\s*"([^"]+)"', config, re.MULTILINE)
    if len(matches) != 1:
        raise ValueError('config.typ 需要一行 website-url: "https://example.org/",')
    url = urlsplit(matches[0])
    if (url.scheme != "https" or not url.hostname or url.path not in ("", "/")
            or url.query or url.fragment or not re.fullmatch(r"[A-Za-z0-9.-]+", url.netloc)):
        raise ValueError("website-url 应为 HTTPS 站点根地址")
    return "https://" + url.hostname


_config = Path(__file__).with_name("config.typ").read_text(encoding="utf8")


def _setting(name):
    import json
    field = re.search(r'^\s*' + re.escape(name) + r':\s*("(?:\\.|[^"\\])*")', _config, re.M)
    if not field:
        raise ValueError(f"config.typ 缺少 {name} 字符串")
    return json.loads(field[1]).strip()


SITE_NAME = _setting("website-title")
AUTHOR = _setting("author").lstrip("@")
DESCRIPTION = _setting("description")
ORIGIN = site_origin(_config)
HOST = urlsplit(ORIGIN).hostname
