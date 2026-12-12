"""Exercise the ranking policy without account credentials or network."""
import io
import json
import os
import sys
from contextlib import redirect_stdout
from unittest.mock import patch
from urllib.error import HTTPError
import weekly
from site_settings import HOST, ORIGIN, site_origin
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path("homepage").resolve()))
from selection import pick, heat

now = date(2026,12,7)
posts = [dict(date=(now-timedelta(days=n)).isoformat(), url=f"/Blog/{n}/", category=n%3, cover="a.jpg")
         for n in range(20)]
posts[1]["draft"] = True
posts[2]["pinned"] = True
posts[3]["cover"] = ""
yesterday = (now-timedelta(days=1)).isoformat()
signals = {posts[10]["url"]:{yesterday:6}}
first, history = pick(posts, signals, {}, now)
assert first[0] is posts[10] and first[1]["category"] != first[0]["category"]
assert pick(posts, {}, history, now+timedelta(days=5))[0] == first
assert heat(posts[0], {yesterday:100}, now) > heat(posts[-1], {yesterday:100}, now)
assert heat(posts[0], {(now-timedelta(days=29)).isoformat():100}, now) == 0
used = set(p["url"] for p in first)
for i in range(1,5):
    pair, history = pick(posts, {}, history, now + timedelta(weeks=i))
    assert len(pair) == 2 and all(p in posts[4:] and p["url"] not in used for p in pair)
    used.update(p["url"] for p in pair)
assert not pick([], {}, {}, now)[0]
print("Verified weekly stability, eligibility, date decay, topic diversity and four-week exclusion")


def response(data):
    return io.BytesIO(json.dumps(data).encode())


def query(request, timeout):
    assert request.full_url == "https://api.cloudflare.com/client/v4/graphql"
    assert request.headers["Authorization"] == "Bearer example-only"
    payload = json.loads(request.data)
    params = payload["variables"]
    assert f'requestHost: "{HOST}"' in payload["query"]
    start, end = [date.fromisoformat(params[key]) for key in ("start", "end")]
    assert (end - start).days == 27 and start.weekday() == 0 and end.weekday() == 6
    paths = ["/", "/Blog", "/Archive/sample/", "/Topics/Atlas/", "/Blog/10/",
             "/Blog/10/index.html", "/Blog/10?ref=x", "/Muse/%E4%B8%80/",
             "/Archive/example/2020/Notes/"]
    rows = [dict(count=3, dimensions=dict(requestPath=p, date=end.isoformat())) for p in paths]
    return response(dict(data=dict(viewer=dict(accounts=[dict(pages=rows)]))))


assert site_origin('  website-url: "https://example.org/",') == "https://example.org"
with patch.dict(os.environ, {"ANALYTICS_TOKEN": "example-only", "CLOUDFLARE_ACCOUNT_ID": "test"}):
    out = io.StringIO()
    with redirect_stdout(out):
        with patch.object(weekly, "urlopen", query):
            traffic = weekly.views()
            assert set(traffic) == {"/Blog/10/", "/Muse/一/", "/Archive/example/2020/Notes/"}
            assert sum(traffic["/Blog/10/"].values()) == 9
        with patch.object(weekly, "urlopen", side_effect=HTTPError("test", 403, "denied", {}, None)):
            assert weekly.views() == {}
        for payload in ({"errors": [{"message": "permission denied example-only"}]},
                        {"data": {"viewer": {"accounts": []}}},
                        {"data": {"viewer": {"accounts": [{"pages": []}]}}},
                        {"data": {"viewer": {"accounts": [{"pages": [{}] * 10000}]}}}):
            with patch.object(weekly, "urlopen", return_value=response(payload)):
                assert weekly.views() == {}
        with patch.dict(os.environ, {"ANALYTICS_TOKEN": "", "CLOUDFLARE_API_TOKEN": "deployment"}):
            with patch.object(weekly, "urlopen") as fetch:
                assert weekly.views() == {}
                fetch.assert_not_called()
    assert "permission unavailable" in out.getvalue()
    assert "example-only" not in out.getvalue() and "/Blog/10/" not in out.getvalue()
with patch.object(weekly, "urlopen", return_value=response({"2026-12-07": ["a"*20]*2, "x": ["bad"]})) as fetch:
    assert weekly.read_history() == {"2026-12-07": ["a"*20]}
    fetch.assert_called_once_with(ORIGIN + "/featured.json", timeout=8)
print("Verified host, full weeks, path variants, empty data, permissions and credential isolation")
