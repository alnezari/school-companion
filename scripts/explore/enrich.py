"""Read-only enrichment of discovered directory providers; no guessed locations."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from urllib.parse import urljoin, urlsplit
from discover import discover, SOURCE
from inspect_sources import Inspect
from swim_probe import fetch

def image_type(data):
    if data.startswith(b"\xff\xd8\xff"): return "jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"): return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP": return "webp"
    return None

def enrich(candidate):
    url = candidate["source"]
    p = Inspect()
    p.feed(fetch(url).decode())
    business = next(x for x in p.structured if isinstance(x,dict) and x.get("@type")=="LocalBusiness" and x.get("@id")==url)
    name = business["name"]
    programs = [i for x in p.structured if isinstance(x,dict) and x.get("@type")=="ItemList"
                for i in x.get("itemListElement",[]) if isinstance(i,dict) and str(i.get("url","")).startswith("https://habhab.net/activities/")]
    titles = {i.get("name") for i in programs}
    photos = []
    seen = set()
    for img in p.images:
        src = urljoin(url,img.get("src",""))
        parsed = urlsplit(src)
        alt = img.get("alt","")
        if parsed.scheme!="https" or parsed.hostname!="habhab.net": continue
        branch = parsed.path.startswith("/uploads/provider-cover/") and alt.startswith("صورة من "+name)
        activity = parsed.path.startswith("/uploads/activity-cover/") and alt in titles
        if not (branch or activity) or src in seen: continue
        seen.add(src)
        try: kind = image_type(fetch(src))
        except Exception: continue
        if kind: photos.append(dict(url=src,type=kind,kind="branch" if branch else "activity",caption=alt,source=url))
        if len(photos)>=6: break
    phone = re.sub(r"[\s-]","",str(business.get("telephone","")))
    if not re.fullmatch(r"\+?\d{7,15}",phone): phone=None
    elif phone.startswith("966"): phone="+"+phone
    websites = [x for x in business.get("sameAs",[]) if isinstance(x,str) and x.startswith("https://")]
    geo = business.get("geo")
    point = None
    if isinstance(geo,dict):
        try:
            lat,lon=float(geo["latitude"]),float(geo["longitude"])
            if 26.0<=lat<=26.7 and 49.8<=lon<=50.4: point=f"{lon},{lat}"
        except (ValueError,TypeError,KeyError): pass
    return dict(id=urlsplit(url).path,name=name,source=url,categories=candidate["categories"],
                description=business.get("description"),phone=phone,websites=websites,
                programs=programs,photos=photos,point=point,road_km=None,driving_minutes=None,
                location_status="source_pin" if point else "unknown",
                checked_at=datetime.now(timezone.utc).isoformat())

def safe_enrich(c):
    try: return enrich(c)
    except Exception as e: return dict(source=c["source"],error=repr(e))

if __name__=="__main__":
    candidates=discover(fetch(SOURCE).decode())
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows=list(pool.map(safe_enrich,candidates))
    print(json.dumps({"profiles":rows},ensure_ascii=False,indent=2))
    if not any(r.get("photos") and r.get("phone") for r in rows):
        raise SystemExit("No usable enriched profiles")
