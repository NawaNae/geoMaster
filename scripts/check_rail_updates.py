#!/usr/bin/env python3
"""
GeoMaster TW — Taiwan Rail / MRT / LRT Station Auto-Update Checker.

Compares local `data/transport-data.js` stations against live data from:
  1. MOTC TDX Open API (official, authoritative — set TDX_CLIENT_ID & TDX_CLIENT_SECRET)
     - TRA (v3), THSR (v2), TRTC, KRTC, TYMC, TMRT, NTMC, KLRT, ALRT
  2. OpenStreetMap Overpass API (free, zero API key fallback)

Usage:
  python scripts/check_rail_updates.py                 # auto (TDX if env vars set, else OSM)
  python scripts/check_rail_updates.py --source tdx    # force MOTC TDX API
  python scripts/check_rail_updates.py --source osm    # force OpenStreetMap Overpass
  python scripts/check_rail_updates.py --json          # machine-readable JSON diff
  python scripts/check_rail_updates.py --dry-run       # parse local dataset only (offline check)
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRANSPORT_JS = ROOT / "data" / "transport-data.js"

TDX_TOKEN_URL = "https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token"
TDX_ENDPOINTS = [
    ("TRA", "https://tdx.transportdata.tw/api/basic/v3/Rail/TRA/Station?$format=JSON"),
    ("THSR", "https://tdx.transportdata.tw/api/basic/v2/Rail/THSR/Station?$format=JSON"),
    ("TRTC", "https://tdx.transportdata.tw/api/basic/v2/Rail/Metro/Station/TRTC?$format=JSON"),
    ("KRTC", "https://tdx.transportdata.tw/api/basic/v2/Rail/Metro/Station/KRTC?$format=JSON"),
    ("TYMC", "https://tdx.transportdata.tw/api/basic/v2/Rail/Metro/Station/TYMC?$format=JSON"),
    ("TMRT", "https://tdx.transportdata.tw/api/basic/v2/Rail/Metro/Station/TMRT?$format=JSON"),
    ("NTMC", "https://tdx.transportdata.tw/api/basic/v2/Rail/Metro/Station/NTMC?$format=JSON"),
    ("KLRT", "https://tdx.transportdata.tw/api/basic/v2/Rail/Metro/Station/KLRT?$format=JSON"),
]

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

OVERPASS_QUERY = """
[out:json][timeout:35];
(
  node["railway"~"^(station|halt)$"](21.85,119.30,25.35,122.05);
  way["railway"~"^(station|halt)$"](21.85,119.30,25.35,122.05);
);
out center tags;
""".strip()

IGNORED_STATUS_VALUES = {"construction", "proposed", "disused", "abandoned", "razed", "planned"}


def normalize_name(raw: str) -> str:
    s = (raw or "").strip().replace("台", "臺")
    s = re.sub(r"\s+", "", s)
    # Strip trailing station codes like A18, V07, C24, K05, LB08, G15b, R01
    s = re.sub(r"[A-Za-z]{1,2}\d{1,2}[a-z]?$", "", s)
    # Strip common prefixes/suffixes for fuzzy comparison
    s = re.sub(r"^(高鐵|臺鐵|台鐵|捷運|輕軌)", "", s)
    s = re.sub(r"(臨時站|車站|站)$", "", s)
    # Remove parenthetical notes
    s = re.sub(r"[（(][^）)]*[）)]", "", s)
    return s.lower()


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def parse_local_stations(js_path: Path) -> list[dict]:
    text = js_path.read_text(encoding="utf-8")
    # Slice up to the end of TAIWAN_SELECTABLE_LINES
    start = text.find("const TAIWAN_SELECTABLE_LINES")
    end = text.find("const LINE_DISPLAY_META", start if start >= 0 else 0)
    body = text[start:end] if start >= 0 and end > start else text

    line_pat = re.compile(r'id:\s*"([^"]+)"[\s\S]*?stations:\s*\[([\s\S]*?)\]\s*\n\s*\}')
    st_pat = re.compile(r'\[\s*"([^"]+)"\s*,\s*([0-9.-]+)\s*,\s*([0-9.-]+)\s*\]')

    stations: list[dict] = []
    for lm in line_pat.finditer(body):
        line_id, st_block = lm.group(1), lm.group(2)
        for sm in st_pat.finditer(st_block):
            name, lat, lng = sm.group(1), float(sm.group(2)), float(sm.group(3))
            stations.append({
                "line_id": line_id,
                "name": name,
                "norm": normalize_name(name),
                "lat": lat,
                "lng": lng,
            })
    return stations


def http_json(url: str, *, data: bytes | None = None, headers: dict | None = None, timeout: int = 30):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": "GeoMasterTW-RailChecker/1.0", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_tdx_stations(client_id: str, client_secret: str) -> list[dict]:
    token_body = urllib.parse.urlencode({
        "grant_type": "client_credentials",
        "client_id": client_id,
        "client_secret": client_secret,
    }).encode("utf-8")
    tok = http_json(TDX_TOKEN_URL, data=token_body, headers={"Content-Type": "application/x-www-form-urlencoded"})
    access_token = tok["access_token"]
    auth_headers = {"Authorization": f"Bearer {access_token}"}

    out: list[dict] = []
    for op, url in TDX_ENDPOINTS:
        try:
            payload = http_json(url, headers=auth_headers)
        except urllib.error.HTTPError as exc:
            print(f"[warn] TDX {op} HTTP {exc.code}", file=sys.stderr)
            continue
        rows = payload.get("Stations", payload) if isinstance(payload, dict) else payload
        for row in rows:
            pos = row.get("StationPosition") or {}
            lat, lng = pos.get("PositionLat"), pos.get("PositionLon")
            zh = (row.get("StationName") or {}).get("Zh_tw", "").strip()
            if not zh or lat is None or lng is None:
                continue
            out.append({
                "source": f"TDX:{op}",
                "operator": op,
                "station_id": row.get("StationID", ""),
                "name": zh,
                "norm": normalize_name(zh),
                "lat": float(lat),
                "lng": float(lng),
                "address": row.get("StationAddress", ""),
            })
    return out


def fetch_osm_stations() -> list[dict]:
    data = urllib.parse.urlencode({"data": OVERPASS_QUERY}).encode("utf-8")
    payload = None
    last_err = None
    for endpoint in OVERPASS_URLS:
        try:
            payload = http_json(endpoint, data=data, timeout=45)
            break
        except Exception as exc:
            last_err = exc
    if payload is None:
        raise RuntimeError(f"Overpass query failed: {last_err}")

    out: list[dict] = []
    for el in payload.get("elements", []):
        tags = el.get("tags") or {}
        if any(tags.get(k) in IGNORED_STATUS_VALUES for k in ("railway", "construction", "lifecycle", "status")):
            continue
        if tags.get("construction:railway") or tags.get("disused:railway") or tags.get("abandoned:railway"):
            continue
        name = (tags.get("name:zh-Hant") or tags.get("name:zh") or tags.get("name") or "").strip()
        lat = el.get("lat") if "lat" in el else (el.get("center") or {}).get("lat")
        lng = el.get("lon") if "lon" in el else (el.get("center") or {}).get("lon")
        if not name or lat is None or lng is None:
            continue
        out.append({
            "source": "OSM",
            "operator": tags.get("operator") or tags.get("network") or tags.get("station") or "rail",
            "station_id": str(el.get("id", "")),
            "name": name,
            "norm": normalize_name(name),
            "lat": float(lat),
            "lng": float(lng),
            "address": "",
        })
    return out


def diff_stations(local: list[dict], remote: list[dict], radius_m: float = 400.0) -> list[dict]:
    local_norms = {s["norm"] for s in local if s["norm"]}
    missing: list[dict] = []
    seen_norms: set[str] = set()

    for r in remote:
        rn = r["norm"]
        if not rn or rn in seen_norms or rn in local_norms:
            continue
        # Check proximity to any existing local station (handles renamed/alias stations)
        nearest = None
        nearest_dist = float("inf")
        for loc in local:
            d = haversine_m(r["lat"], r["lng"], loc["lat"], loc["lng"])
            if d < nearest_dist:
                nearest_dist = d
                nearest = loc
        if nearest_dist <= radius_m:
            continue
        seen_norms.add(rn)
        missing.append({
            **r,
            "nearest_local": nearest["name"] if nearest else None,
            "nearest_line": nearest["line_id"] if nearest else None,
            "nearest_dist_km": round(nearest_dist / 1000.0, 2) if nearest else None,
        })
    return missing


def main() -> int:
    parser = argparse.ArgumentParser(description="Check Taiwan rail/MRT stations against live open data.")
    parser.add_argument("--source", choices=["auto", "tdx", "osm"], default="auto")
    parser.add_argument("--radius-m", type=float, default=400.0, help="Spatial match tolerance in meters (default: 400)")
    parser.add_argument("--json", action="store_true", help="Output JSON report")
    parser.add_argument("--dry-run", action="store_true", help="Only inspect local transport-data.js without network calls")
    args = parser.parse_args()

    local = parse_local_stations(TRANSPORT_JS)
    unique_local = len({(s["line_id"], s["name"]) for s in local})

    if args.dry_run:
        info = {"local_entries": len(local), "unique_line_stations": unique_local, "has_pingzhen": any(s["norm"] == "平鎮" for s in local)}
        print(json.dumps(info, ensure_ascii=False, indent=2) if args.json else f"Local dataset OK: {len(local)} station entries ({unique_local} unique line-stations).")
        return 0

    tdx_id = os.environ.get("TDX_CLIENT_ID", "").strip()
    tdx_secret = os.environ.get("TDX_CLIENT_SECRET", "").strip()
    use_tdx = args.source == "tdx" or (args.source == "auto" and tdx_id and tdx_secret)

    if use_tdx:
        if not tdx_id or not tdx_secret:
            print("Error: --source tdx requires TDX_CLIENT_ID and TDX_CLIENT_SECRET env vars.", file=sys.stderr)
            return 2
        remote = fetch_tdx_stations(tdx_id, tdx_secret)
        src_label = "MOTC TDX API"
    else:
        remote = fetch_osm_stations()
        src_label = "OpenStreetMap Overpass API"

    missing = diff_stations(local, remote, radius_m=args.radius_m)
    if args.json:
        print(json.dumps({"source": src_label, "local_count": len(local), "remote_count": len(remote), "missing_candidates": missing}, ensure_ascii=False, indent=2))
        return 0

    print(f"Source: {src_label} | Local: {len(local)} | Remote: {len(remote)} | Missing candidates: {len(missing)}")
    for item in missing:
        print(
            f"  + [{item['operator']}] {item['name']} ({item['lat']:.4f}, {item['lng']:.4f}) "
            f"— nearest: {item['nearest_local']} ({item['nearest_line']}, {item['nearest_dist_km']} km)"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
