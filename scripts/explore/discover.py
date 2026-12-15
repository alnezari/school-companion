"""Read-only category discovery. Candidates are not verified branch records."""
import json
import re
import unicodedata
from urllib.parse import urljoin, urlsplit
from swim_probe import fetch, Page

SOURCE = "https://habhab.net/cities/sa-city-khobar/providers"
CATEGORIES = {
    "swim": ("سباحة", "swimming"),
    "karate": ("كاراتيه", "karate"),
    "football": ("كرة القدم", "football", "soccer"),
}
def normalize(text):
    return "".join(c for c in unicodedata.normalize("NFKC", text.casefold())
                   if not unicodedata.combining(c)).replace("ـ", "")

def discover(markup):
    candidates = {}
    for article in re.findall(r"<article\b[^>]*>.*?</article>", markup, re.S|re.I):
        card = Page(article.encode())
        href = next((x for x in card.links if x.startswith("/places/")), None)
        if not href:
            continue
        url = urljoin(SOURCE, href)
        parsed = urlsplit(url)
        if parsed.hostname != "habhab.net":
            continue
        key = parsed.path.rstrip("/")
        name = next((alt for alt, _ in card.images if alt), None)
        if not name:
            continue
        text = normalize(" ".join([name, *card.text]))
        matched = [k for k, terms in CATEGORIES.items()
                   if any(normalize(term) in text for term in terms)]
        if not matched:
            continue
        row = candidates.setdefault(key, {"name": name, "source": url,
                                          "categories": [], "status": "candidate"})
        row["categories"] = sorted(set(row["categories"] + matched))
    return sorted(candidates.values(), key=lambda row: row["source"])

def main():
    rows = discover(fetch(SOURCE).decode())
    counts = {k: sum(k in row["categories"] for row in rows) for k in CATEGORIES}
    print(json.dumps({"source": SOURCE, "coverage": "first directory page only",
                      "counts": counts, "candidates": rows}, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
