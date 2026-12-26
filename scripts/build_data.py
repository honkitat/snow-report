#!/usr/bin/env python3
"""Build snow-report data from Slopes.

Usage:
    python scripts/build_data.py <athlete_id> <email> <password> [--out data/]

Pulls the Slopes account's synced activity list, every activity, and each
activity's cleaned GPS log; writes data/<athlete_id>.json with per-day runs
(including simplified polylines) and season totals.

Requires: requests
"""
import sys, os, json, math, datetime, argparse
import requests

API = "https://my.getslopes.com/api/v2/"
JST = datetime.timezone(datetime.timedelta(hours=9))
UA = {"User-Agent": "snow-report/1.0"}


def signin(email, password):
    r = requests.post(API + "account/signin", json={"email": email, "password": password},
                      headers={**UA, "Content-Type": "application/json", "Accept": "application/json"}, timeout=30)
    r.raise_for_status()
    tok = r.headers.get("authorization")
    if not tok:
        raise SystemExit("Slopes sign-in returned no session token")
    return tok


def api_get(token, path):
    r = requests.get(API + path, headers={**UA, "Authorization": token, "Accept": "application/json"}, timeout=60)
    r.raise_for_status()
    return r.json()


def dp(points, eps):
    """Douglas-Peucker on (ts, lat, lon, alt) points."""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        ax, ay = points[i][1], points[i][2]
        bx, by = points[j][1], points[j][2]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy)
        best, bi = -1, -1
        for k in range(i + 1, j):
            px, py = points[k][1], points[k][2]
            d = math.hypot(px - ax, py - ay) if L == 0 else abs(dy * px - dx * py + bx * ay - by * ax) / L
            if d > best:
                best, bi = d, k
        if best > eps:
            keep[bi] = True
            stack += [(i, bi), (bi, j)]
    return [p for p, k in zip(points, keep) if k]


def motorised(act, prev=None):
    """True when a Run action is really a vehicle segment (car / bus / GPS jump).

    Slopes marks any fast GPS drift as a 'Run'; driving between resorts shows up as
    runs of 60-90 km/h, impossible grades (>45%), or a descent following a 'lift'
    that rides faster than 25 km/h (that lift is a vehicle too).
    """
    dist = act.get("distance", 0) or 0
    vert = act.get("vertical", 0) or 0
    avg = (act.get("average_speed", 0) or 0) * 3.6
    top = (act.get("top_speed", 0) or 0) * 3.6
    grade = vert / max(dist, 1)
    if avg > 50 or grade > 0.45 or vert > 900 or top > 75:
        return True
    if prev is not None and prev.get("type") == "Lift" and (prev.get("average_speed", 0) or 0) * 3.6 > 25:
        return True
    return False


def read_log(text):
    pts = []
    for line in text.splitlines():
        f = line.split(",")
        if len(f) < 4:
            continue
        try:
            pts.append((float(f[0]), float(f[1]), float(f[2]), float(f[3])))
        except ValueError:
            pass
    return pts


def build(athlete_id, email, password, outdir):
    token = signin(email, password)
    acct = api_get(token, "account")
    index = api_get(token, "account/sync")
    ids = [a["id"] for a in index.get("activities", {}).get("created", [])]

    days = {}
    for aid in ids:
        a = api_get(token, f"activities/{aid}")
        log = requests.get(a["asset_cleanlog_url"], headers=UA, timeout=90).text if a.get("asset_cleanlog_url") else ""
        pts = read_log(log)
        dt = datetime.datetime.fromtimestamp(a["start"], JST)
        key = dt.strftime("%Y-%m-%d")
        d = days.setdefault(key, {"date": key, "resort": ", ".join(a.get("resort_names") or []),
                                  "runs": [], "lifts": [], "vertical_m": 0.0, "distance_km": 0.0,
                                  "time_sec": 0.0, "top_speed_kmh": 0.0})
        actions = a.get("actions", [])
        for ai, act in enumerate(actions):
            if act.get("type") not in ("Run", "Lift"):
                continue
            prev = actions[ai - 1] if ai > 0 else None
            if act["type"] == "Run" and motorised(act, prev):
                print("  dropped motorised run", key, round((act.get("distance", 0) or 0) / 1000, 2), "km",
                      round((act.get("top_speed", 0) or 0) * 3.6, 1), "km/h")
                continue
            seg = [p for p in pts if act["start"] <= p[0] <= act["end"]]
            line = [[round(p[1], 5), round(p[2], 5)] for p in dp(seg, 0.00007)]
            rec = {"dist_km": round(act.get("distance", 0) / 1000, 3),
                   "vert_m": round(act.get("vertical", 0), 1),
                   "sec": int(act.get("duration", 0)),
                   "top_kmh": round(act.get("top_speed", 0) * 3.6, 1),
                   "start": int(act["start"]),
                   "alt_min": round(act.get("min_altitude", 0)),
                   "alt_max": round(act.get("max_altitude", 0)),
                   "line": line}
            if act["type"] == "Run":
                rec["n"] = len(d["runs"]) + 1
                d["runs"].append(rec)
                d["vertical_m"] += act.get("vertical", 0)
                d["distance_km"] += act.get("distance", 0) / 1000
                d["time_sec"] += act.get("duration", 0)
                d["top_speed_kmh"] = max(d["top_speed_kmh"], rec["top_kmh"])
            else:
                d["lifts"].append({**rec, "start": int(act["start"])})

    def season_of(date):
        y, m = int(date[:4]), int(date[5:7])
        return f"{y}/{y+1}" if m >= 7 else f"{y-1}/{y}"

    seasons = {}
    for k, d in days.items():
        d["runs"].sort(key=lambda r: r["start"])
        d["lifts"].sort(key=lambda l: l["start"])
        d["time_min"] = round(d.pop("time_sec") / 60, 1)
        d["distance_km"] = round(d["distance_km"], 2)
        d["vertical_m"] = round(d["vertical_m"], 2)
        seasons.setdefault(season_of(k), []).append(d)

    out = []
    for label in sorted(seasons):
        ds = sorted(seasons[label], key=lambda x: x["date"])
        out.append({"label": label, "days": ds, "totals": {
            "days": len(ds),
            "runs": sum(len(x["runs"]) for x in ds),
            "vertical_m": round(sum(x["vertical_m"] for x in ds)),
            "distance_km": round(sum(x["distance_km"] for x in ds), 1),
            "time_min": int(sum(x["time_min"] for x in ds)),
            "top_speed_kmh": max(x["top_speed_kmh"] for x in ds)}})

    data = {"id": athlete_id, "name": acct.get("firstname", "") + " " + acct.get("lastname", ""),
            "seasons": out}
    os.makedirs(outdir, exist_ok=True)
    path = os.path.join(outdir, athlete_id + ".json")
    json.dump(data, open(path, "w"), ensure_ascii=False)
    print("wrote", path, os.path.getsize(path), "bytes;", len(days), "days,", sum(len(d["runs"]) for d in days.values()), "runs")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("athlete_id")
    ap.add_argument("email")
    ap.add_argument("password")
    ap.add_argument("--out", default="data")
    a = ap.parse_args()
    build(a.athlete_id, a.email, a.password, a.out)
