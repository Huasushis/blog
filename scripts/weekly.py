"""Read aggregate, host-filtered page views. No analytics data is published."""
import json
import os
import sys
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote
from urllib.request import Request, urlopen
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from site_settings import HOST, ORIGIN

QUERY = """
query($account: String!, $start: Date!, $end: Date!) {
  viewer { accounts(filter: {accountTag: $account}) {
    pages: rumPageloadEventsAdaptiveGroups(limit: 10000,
      filter: {date_geq: $start, date_leq: $end, requestHost: __HOST__}) {
      count dimensions { date requestPath }
    }
  } }
}
""".replace("__HOST__", json.dumps(HOST))


def read_history():
    with urlopen(ORIGIN + "/featured.json", timeout=8) as response:
        payload = json.loads(response.read(5000))
    if not isinstance(payload, dict):
        return {}
    return {k: list(dict.fromkeys(v)) for k, v in payload.items() if re.fullmatch(r"\d{4}-\d\d-\d\d", k)
            and isinstance(v, list) and len(v) <= 2
            and all(isinstance(item, str) and re.fullmatch("[0-9a-f]{20}", item) for item in v)}


def views():
    token = os.environ.get("ANALYTICS_TOKEN")
    if not token:
        print("No analytics token configured")
        return {}
    today = datetime.now(timezone(timedelta(hours=8))).date()
    week = today - timedelta(days=today.weekday())
    params = dict(account=os.environ["CLOUDFLARE_ACCOUNT_ID"],
                  start=(week-timedelta(days=28)).isoformat(), end=(week-timedelta(days=1)).isoformat())
    request = Request("https://api.cloudflare.com/client/v4/graphql",
                      data=json.dumps(dict(query=QUERY,variables=params)).encode(),
                      headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    try:
        with urlopen(request, timeout=20) as result:
            response = json.load(result)
    except HTTPError as error:
        if error.code in (401, 403):
            print("Analytics permission unavailable")
            return {}
        raise
    if response.get("errors"):
        message = str(response["errors"]).lower()
        denied = any(term in message for term in ("access","permission","auth","forbidden"))
        print("Analytics permission unavailable" if denied else "Analytics query unavailable")
        return {}
    accounts = response["data"]["viewer"]["accounts"]
    if not accounts:
        print("Analytics account unavailable")
        return {}
    rows = accounts[0]["pages"]
    if len(rows) >= 10000:
        print("Analytics result truncated, ignoring partial ranking")
        return {}
    daily = {}
    for row in rows:
        path = unquote(row["dimensions"]["requestPath"].partition("?")[0])
        path = path.removesuffix("/index.html").rstrip("/") + "/"
        if not re.fullmatch(r"/(?:(?:Blog|Muse)/[^/]+|Archive/[^/]+/.+)/", path):
            continue
        d = row["dimensions"]["date"]
        days = daily.setdefault(path, {})
        days[d] = days.get(d, 0) + int(row["count"])
    print("Page aggregates available" if daily else "No article views in the requested period")
    return daily


if __name__ == "__main__":
    data = {}
    for name, read in (("history", read_history), ("views", views)):
        try:
            data[name] = read()
        except Exception as error:
            # Never print API responses, paths, tokens or account identifiers.
            print(f"Using fallback for {name}: {type(error).__name__}")
    dest = Path(".build-cache/weekly.json")
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(json.dumps(data), encoding="utf8")
