"""Development-only routing from a public landmark; no household coordinates."""
import json
import re
from pathlib import Path
from openlocationcode import openlocationcode as olc
from swim_probe import fetch, LANDMARK

ROOT=Path(__file__).parent/"evidence"
def main():
    profiles=json.loads((ROOT/"enrichment-2026-12-15.json").read_text())["profiles"]
    evidence=json.loads((ROOT/"locations-2026-12-15.json").read_text())["evidence"]
    by_url={r["source"]:r for r in evidence}
    lon,lat=map(float,LANDMARK.split(","))
    rows=[]
    for p in profiles:
        pins=[]
        for program in p.get("programs",[]):
            source=program.get("url")
            for obj in by_url.get(source,{}).get("structured",[]):
                location=obj.get("location",{})
                address=location.get("address",{}).get("streetAddress","")
                for code in re.findall(r"\b[23456789CFGHJMPQRVWX]{4}\+[23456789CFGHJMPQRVWX]{2,3}\b",address):
                    full=olc.recoverNearest(code,lat,lon)
                    area=olc.decode(full)
                    if not (26.2<=area.latitudeCenter<=26.5 and 50.0<=area.longitudeCenter<=50.3): continue
                    pins.append(dict(code=code,full_code=full,point=f"{area.longitudeCenter:.7f},{area.latitudeCenter:.7f}",source=source,address=address))
        if not pins or len({x["full_code"] for x in pins})!=1: continue
        rows.append(dict(id=p["id"],name=p["name"],**pins[0],location_status="published_plus_code"))
    if not rows: raise SystemExit("No attributable Plus Codes")
    coords=";".join([LANDMARK]+[r["point"] for r in rows])
    destinations=";".join(map(str,range(1,len(rows)+1)))
    url="https://routing.openstreetmap.de/routed-car/table/v1/driving/"+coords+"?sources=0&destinations="+destinations+"&annotations=distance,duration"
    matrix=json.loads(fetch(url))
    if matrix.get("code")!="Ok": raise ValueError("Routing failed")
    for i,r in enumerate(rows):
        m=matrix["distances"][0][i]
        s=matrix["durations"][0][i]
        r["road_km"]=round(m/1000,1) if m is not None else None
        r["driving_minutes"]=round(s/60) if s is not None else None
    print(json.dumps(dict(origin="ICON Al Rawabi public landmark",traffic="non-live",rows=rows),ensure_ascii=False,indent=2))
    assert any(r["road_km"] is not None for r in rows)
if __name__=="__main__": main()
