"""Exercise the ranking policy without account credentials or network."""
import sys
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
first, history = pick(posts, signals, {}, now, {})
assert first[0] is posts[10] and first[1]["category"] != first[0]["category"]
assert pick(posts, {}, history, now+timedelta(days=5), {})[0] == first
assert heat(posts[0], {yesterday:100}, now) > heat(posts[-1], {yesterday:100}, now)
assert heat(posts[0], {(now-timedelta(days=29)).isoformat():100}, now) == 0
used = set(p["url"] for p in first)
for i in range(1,5):
    pair, history = pick(posts, {}, history, now + timedelta(weeks=i), {})
    assert len(pair) == 2 and all(p in posts[4:] and p["url"] not in used for p in pair)
    used.update(p["url"] for p in pair)
assert not pick([], {}, {}, now, {})[0]
print("Verified weekly stability, eligibility, date decay, topic diversity and four-week exclusion")
