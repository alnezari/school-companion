"""Read-only location evidence probe. No inferred pins, home address or database writes."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit
from inspect_sources import Inspect
from swim_probe import fetch

def inspect(url):
    try:
        raw=fetch(url).decode()
        p=Inspect()
        p.feed(raw)
        objects=[]
        for obj in p.structured:
            if isinstance(obj,dict):
                objects.append({k:obj[k] for k in ("@type","@id","name","geo","location","address","hasMap") if k in obj})
        links=[x for x in p.links if "maps" in x.lower()]
        # Capture only explicit coordinate pairs for manual branch attribution.
        clean=raw.replace('\\\"','"')
        pairs=re.findall(r'"(?:latitude|lat)"\s*:\s*"?([0-9.]+)"?\s*,\s*"(?:longitude|lng|lon)"\s*:\s*"?([0-9.]+)',clean)
        pairs=sorted(set((a,b) for a,b in pairs if 26<=float(a)<=27 and 49<=float(b)<=51))
        return dict(source=url,structured=objects,map_links=links,unattributed_coordinate_candidates=pairs[:20])
    except Exception as e:
        return dict(source=url,error=repr(e))

if __name__=="__main__":
    evidence=Path(__file__).parent/"evidence/enrichment-2026-12-15.json"
    profiles=json.loads(evidence.read_text())["profiles"]
    urls=[]
    for p in profiles:
        if p.get("point") or not p.get("source"): continue
        urls.append(p["source"])
        urls.extend(x["url"] for x in p.get("programs",[])[:1] if x.get("url"))
    urls=list(dict.fromkeys(u for u in urls if urlsplit(u).scheme=="https" and urlsplit(u).hostname=="habhab.net"))
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows=list(pool.map(inspect,urls))
    print(json.dumps({"evidence":rows},ensure_ascii=False,indent=2))
    if not any("error" not in x for x in rows):
        raise SystemExit("All sources unavailable")
