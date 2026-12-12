"""Weekly editorial pair. Stored history contains only hashes of public article URLs."""
import hashlib
import json
import math
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote

CST = timezone(timedelta(hours=8))


def monday(today):
    return today - timedelta(days=today.weekday())


def identity(post):
    return hashlib.sha256(post["url"].encode()).hexdigest()[:20]


def heat(post, daily, cutoff):
    # Do not let lifetime page views accumulate a permanent advantage.
    count = sum(daily.get((cutoff - timedelta(days=d)).isoformat(), 0)
                * 2 ** (-(d - 1) / 7) for d in range(1, 29))
    age = max(0, (cutoff - date.fromisoformat(post["date"][:10])).days)
    return math.log1p(count) * (.25 + .75 * 2 ** (-age / 180))


def pick(articles, daily, history, today):
    cutoff = monday(today)
    week = cutoff.isoformat()
    recent = {k: v for k, v in history.items()
              if (cutoff - timedelta(weeks=4)).isoformat() <= k < week}
    used = {key for values in recent.values() for key in values}
    pool = [p for p in articles[1:] if p.get("cover") and not p.get("draft") and not p.get("packAbout")
            and (p.get("pack") or not p.get("pinned"))]
    size = min(2, len(pool), len(articles) // 3)
    current = {identity(p): p for p in pool}
    chosen = [current[k] for k in history.get(week, []) if k in current][:size]

    def rotation(p):
        return hashlib.sha256((week + p["url"]).encode()).hexdigest()

    while len(chosen) < size:
        options = [p for p in pool if p not in chosen]
        fresh = [p for p in options if identity(p) not in used] or options
        if not chosen:
            def rank(p):
                return (heat(p, daily.get(unquote(p["url"]), {}), cutoff),
                        not p.get("pack"), p["date"])
        else:
            first = chosen[0]
            def rank(p):
                return (p["date"][:10] != first["date"][:10], p.get("category") != first.get("category"),
                        p.get("pack") != first.get("pack"), rotation(p))
        chosen.append(max(fresh, key=rank))
    recent[week] = [identity(p) for p in chosen]
    return chosen, recent


def weekly(site, articles):
    source = Path(".build-cache/weekly.json")
    data = json.loads(source.read_text(encoding="utf8")) if source.is_file() else {}
    selected, history = pick(articles, data.get("views", {}), data.get("history", {}),
                             datetime.now(CST).date())
    if data.get("views"):
        matched = [p for p in articles if not p.get("draft") and not p.get("packAbout")
                   and unquote(p["url"]) in data["views"]]
        print("Article aggregates available" if matched else "No matching published articles in analytics")
    (site / "featured.json").write_text(json.dumps(history), encoding="utf8")
    return selected
