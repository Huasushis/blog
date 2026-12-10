"""Write direct article preview links for the author and connected AI tools."""
import json
import os
import subprocess
from pathlib import Path
from urllib.parse import unquote

base_url = os.environ["PREVIEW_URL"].rstrip("/")
posts = json.loads(Path("_site/posts.json").read_text(encoding="utf-8"))
event_file = os.environ.get("GITHUB_EVENT_PATH")
event = json.loads(Path(event_file).read_text(encoding="utf-8")) if event_file else {}
before = event.get("before", "")
changed = []
if before and before.strip("0"):
    result = subprocess.run(["git", "diff", "--name-only", "-z", before, "HEAD"], capture_output=True, text=True, encoding="utf-8", check=True)
    changed = [path for path in result.stdout.split("\0") if path]
selected = [p for p in posts if any(path.startswith("content" + unquote(p["url"])) for path in changed)]
if not selected:
    selected = [p for p in posts if p.get("draft")] or posts

lines = ["## 单篇文章预览", ""]
for post in selected:
    title = post["title"].replace("[", "\\[").replace("]", "\\]").replace("\n", " ")
    lines.append(f'- [{title}]({base_url}{post["url"]})')
lines.extend(["", "AI 应直接把相应文章链接交给作者；后续修改、检查和发布由 AI 处理。", ""])
summary = os.environ.get("GITHUB_STEP_SUMMARY")
if summary:
    with open(summary, "a", encoding="utf-8") as output:
        output.write("\n".join(lines))
# Also expose the same public links through the job-log API used by GitHub connectors.
print("\n".join(lines))
