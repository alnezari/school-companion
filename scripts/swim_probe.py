"""Live, read-only Khobar swimming-data probe. Run with Python 3.10+.

Uses three public sample destinations and ICON Alrawabi (a public landmark).
No credentials, accounts, database, saved photos, or household coordinates.
The OSRM demo endpoint is for occasional development tests.
"""
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
import json
import re
import sys
import subprocess
from urllib.parse import urlsplit
from xml.etree import ElementTree

AP = "https://www.apraceswimming.com"
SLS = "https://habhab.net/activities/sls-kids-swimming-khobar"
QAD = "https://alqadsiahmsa.com/ar"
# Longitude, latitude. ICON Alrawabi: 86H5+GRM, Al Khobar (public Waze listing).
LANDMARK = "50.2095469,26.3288375"


def fetch(url):
    return subprocess.check_output(
        ["curl", "--fail", "--silent", "--show-error", "--location",
         "--retry", "1", "--max-time", "30", url]
    )


class Page(HTMLParser):
    def __init__(self, raw):
        super().__init__(convert_charrefs=True)
        self.images = []
        self.links = []
        self.text = []
        self.feed(raw.decode("utf-8"))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "img":
            self.images.append((attrs.get("alt") or "", attrs.get("src") or ""))
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])

    def handle_data(self, value):
        if value.strip():
            self.text.append(value.strip())


def discover_swimming():
    """One public city page, one request. Match sport in each provider's own card."""
    source = "https://habhab.net/cities/sa-city-khobar/providers"
    markup = fetch(source).decode()
    candidates = {}
    for article in re.findall(r"<article\b[^>]*>.*?</article>", markup, re.S):
        card = Page(article.encode())
        href = next((link for link in card.links if link.startswith("/places/")), None)
        if href and any("سباحة" in line for line in card.text):
            name = next((alt for alt, _ in card.images if alt), None)
            candidates[href] = {"name": name, "source": "https://habhab.net" + href}
    return list(candidates.values())


def ap_race():
    # Discover the facility page from the official site's live index.
    index = ElementTree.fromstring(fetch(AP + "/facility-sitemap.xml"))
    urls = [node.text for node in index.findall("{*}url/{*}loc")]
    source = next(url for url in urls if url.endswith("/facility/eurovillage-compound/"))
    page = Page(fetch(source))
    image = next(src for alt, src in page.images if alt == "Eurovillage Compound")
    phone = next(t for t in page.text if re.fullmatch(r"\+966[\d ]{9,}", t))
    maps = next(url for url in page.links if url.startswith("https://maps.app.goo.gl/"))
    # Sample pin checked against the branch's official Maps link.
    return dict(name="AP Race – يوروفيليج", source=source, phone=phone, maps=maps,
                point="50.1869313,26.3368643", photo=image, photo_type="صورة الفرع")


def sls():
    page = Page(fetch(SLS))
    image = next(src for alt, src in page.images if alt.startswith("صورة من نشاط تعليم السباحة"))
    phone_url = next(url for url in page.links if url.startswith("https://wa.me/966"))
    phone = "+" + urlsplit(phone_url).path.strip("/")
    # Branch address on the activity page: 85VJ+9X, Al Khobar.
    if not any("85VJ+9X" in t for t in page.text):
        raise ValueError("Check the SLS branch address before routing")
    return dict(name="SLS – قرطبة", source=SLS, phone=phone, point="50.1824375,26.3434375",
                photo="https://habhab.net" + image if image.startswith("/") else image,
                photo_type="صورة النشاط المنشورة")


def qadsiah():
    data = fetch(QAD)
    page = Page(data)
    phone = next(t for t in page.text if re.fullmatch(r"05[\d ]{8,}", t))
    address_link = next(link for link in page.links if "query_place_id=" in link and "4253" in link)
    status = next((t for t in page.text if "التسجيل الجديد مغلق" in t), None)
    # Read this branch record only; another record is for Aramco in Dhahran.
    src = data.decode()
    pos = src.index("latitude:", src.index(address_link, src.index('name:"أكاديمية القادسية - العقربية"')))
    match = re.match(r"latitude:([\d.]+),longitude:([\d.]+)", src[pos:])
    if not match:
        raise ValueError("Official branch coordinates unavailable")
    return dict(name="القادسية – مدينة العمال", source=QAD, phone=phone, maps=address_link,
                point=match[2] + "," + match[1], photo=None, photo_type=None, notice=status)


def probe(read_branch):
    row = read_branch()
    if row["photo"]:
        # Check actual bytes, without persisting the image.
        data = fetch(row["photo"])
        row["jpeg_verified"] = data.startswith(b"\xff\xd8\xff")
        if not row["jpeg_verified"]:
            row["photo"] = None
    return row


def main():
    with ThreadPoolExecutor(max_workers=4) as pool:
        discovery = pool.submit(discover_swimming)
        jobs = [pool.submit(probe, source) for source in (ap_race, sls, qadsiah)]
        rows = []
        for job in jobs:
            try:
                rows.append(job.result())
            except (ValueError, StopIteration, OSError, subprocess.CalledProcessError) as error:
                print("Source unavailable:", repr(error), file=sys.stderr)
        try:
            candidates = discovery.result()
        except (OSError, subprocess.CalledProcessError) as error:
            print("Directory unavailable:", error, file=sys.stderr)
            candidates = []
    if not rows:
        raise SystemExit("No verified branches")
    coords = ";".join([LANDMARK] + [row["point"] for row in rows])
    destinations = ";".join(map(str, range(1, len(rows) + 1)))
    url = ("https://routing.openstreetmap.de/routed-car/table/v1/driving/" + coords
           + "?sources=0&destinations=" + destinations + "&annotations=distance,duration")
    matrix = json.loads(fetch(url))
    if matrix.get("code") != "Ok":
        raise ValueError("Route lookup failed")
    for i, row in enumerate(rows):
        seconds, metres = matrix["durations"][0][i], matrix["distances"][0][i]
        row["driving_minutes"] = round(seconds / 60) if seconds is not None else None
        row["road_km"] = round(metres / 1000, 1) if metres is not None else None
    print(json.dumps({"origin": "ICON الروابي (معلم عام)", "traffic": "غير لحظي",
                      "first_page_swimming_candidates": candidates, "verified_sample": rows}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()