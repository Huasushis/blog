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


ORIGIN = site_origin(Path(__file__).with_name("config.typ").read_text(encoding="utf8"))
HOST = urlsplit(ORIGIN).hostname
