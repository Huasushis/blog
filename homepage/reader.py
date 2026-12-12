"""Normalize the HTML emitted by both authoring formats before applying site styles."""
from collections import defaultdict


def normalize_notes(soup, area):
    # Markdown-it emits a detached footnote list. Tufted emits inline notes.
    # Preserve unnumbered margin notes, e.g. the portraits in About.
    notes = {note["id"]: note for note in area.select(
        "section.footnotes li.footnote-item[id], .marginnote[id]")}
    if not notes:
        return
    references = defaultdict(list)
    for ref in area.select('.footnote-ref a[href^="#"]'):
        target = ref["href"][1:]
        if target not in notes:
            raise ValueError(f"脚注引用缺少目标 — {target}")
        references[target].append(ref)
    for number, (target, refs) in enumerate(references.items(), 1):
        item = notes[target].extract()
        for backlink in item.select(".footnote-backref, .footnote-back, sup:has(a.footnote-ref-link)"):
            backlink.decompose()
        note_id = f"fn-{number}"
        for i, ref in enumerate(refs):
            ref["class"] = ["footnote-ref-link"]
            ref["id"] = f"fnref-{number}" + (f"-{i+1}" if i else "")
            ref["href"] = "#" + note_id
            ref["role"] = "doc-noteref"
            ref["aria-controls"] = note_id
            ref["aria-label"] = f"脚注 {number}"
            ref.string = str(number)
        note = soup.new_tag("aside", attrs={"id": note_id, "class": "marginnote", "role": "doc-footnote"})
        back = soup.new_tag("a", attrs={"class": "footnote-back", "href": "#" + refs[0]["id"],
                                         "role": "doc-backlink", "aria-label": f"返回脚注 {number} 的引用"})
        back.string = str(number)
        note.append(back)
        note.append(" ")
        note.extend(list(item.contents))
        area.append(note)
    for obsolete in area.select("section.footnotes, hr.footnotes-sep"):
        obsolete.decompose()


def normalize_links(area):
    for link in area.select('a[href^="https://"],a[href^="http://"]'):
        link["target"] = "_blank"
        link["rel"] = "noopener noreferrer"

def description(area, limit=84):
    """Quote an intact paragraph, or a complete line/list item in terse posts."""
    exclude = ".marginnote, pre, script, style, .math, .katex, [role=math], .footnote-ref, mjx-container, math, svg"
    fallback = ""
    for node in area.find_all(["p", "li"]):
        if node.find_parent(["aside", "blockquote", "pre", "table", "figure", "nav"]):
            continue
        if node.find_parent(class_=["marginnote", "footnotes"]) or node.find(["ul", "ol"]):
            continue
        if node.select_one(exclude):
            # A later formula must not remove a whole preceding line. Never
            # splice text from the two sides of an inline expression.
            first = []
            for child in node.children:
                if getattr(child, "name", None) == "br":
                    line = " ".join("".join(first).split())
                    if len(line) >= 4 and not line.startswith(("http://", "https://", "$$")):
                        fallback = fallback or line
                if getattr(child, "name", None):
                    break
                first.append(str(child))
            continue
        line = " ".join(node.get_text().split())
        if len(line) < 4 or line.startswith(("http://", "https://", "$$")):
            continue
        if node.find("code"):
            if any(part.strip() for part in node.find_all(string=True) if not part.find_parent("code")):
                fallback = fallback or line
            continue
        if node.name == "li":
            fallback = fallback or line
            continue
        fallback = line
        break
    return fallback if len(fallback) <= limit else fallback[:limit].rstrip() + "…"
