"""Bounded, read-only source inspection; no database writes or private coordinates."""
import json
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.parse import urlsplit, urljoin
from swim_probe import fetch

URLS = [
 "https://habhab.net/places/alpha-dojo-karate-sadafah-khobar",
 "https://habhab.net/places/alhilal-academy-khobar",
 "https://habhab.net/places/motivex-academy-khobar",
]
class Inspect(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.images, self.links, self.meta, self.structured = [], [], [], []
        self.in_json = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "img":
            self.images.append({k:a[k] for k in ("alt","src","data-src","srcset") if k in a})
        if tag == "a" and a.get("href"):
            h = a["href"]
            if any(s in h.lower() for s in ("maps", "tel:", "wa.me", "instagram", "/activities/")):
                self.links.append(h)
        if tag == "meta" and (a.get("property","").startswith("og:") or a.get("name") == "description"):
            self.meta.append(a)
        if tag == "script" and a.get("type") == "application/ld+json":
            self.in_json = True
    def handle_endtag(self, tag):
        if tag == "script":
            self.in_json = False
    def handle_data(self, data):
        if self.in_json:
            try:
                self.structured.append(json.loads(data))
            except ValueError:
                pass
def inspect(url):
    try:
        p = Inspect()
        p.feed(fetch(url).decode())
        return dict(source=url, images=p.images[:25], links=list(dict.fromkeys(p.links))[:30],
                    meta=p.meta[:15], structured=p.structured[:5])
    except Exception as e:
        return dict(source=url, error=str(e))
if __name__ == "__main__":
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = list(pool.map(inspect, URLS))
    print(json.dumps(rows, ensure_ascii=False, indent=2))
    if not all("error" not in row for row in rows):
        raise SystemExit("Source inspection incomplete")
