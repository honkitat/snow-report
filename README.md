# Snow Report ❄

Interactive snowboarding report built from **Slopes** GPS logs — every run, lift, map, season total and photo on one page.

Live: https://honkitat.github.io/snow-report/

![season](https://img.shields.io/badge/season-2026%2F27-22d3ee) ![source](https://img.shields.io/badge/data-Slopes-f472b6)

## What it shows

- **Hero totals** — days, runs, vertical, distance, time on snow, top speed (per season).
- **Trail map** — every run drawn from the Slopes cleaned GPS log, coloured by vertical (or top speed); lift lines as dashed grey. Click a line for that run's numbers.
- **Vertical / speed charts** by day.
- **Highlights** — biggest day, longest run, fastest run, most runs.
- **Every run table** — sortable + filterable; click a row to find it on the map.
- **Photo gallery** — Creative Commons mountain photos, credited, with lightbox.
- **Seasons table** + **head-to-head** with another athlete.

## Data model

```
data/
  athletes.json      # who's in the report: [{id,name,color,sub,full}]
  joe.json           # one file per athlete: seasons -> days -> runs (with polylines)
  benny.json         # summary-only athlete (comparison numbers only)
photos.json          # gallery entries {file,title,artist,license,page}
images/              # gallery files
```

`data/joe.json` shape:

```json
{ "id": "joe", "name": "Joe Hon",
  "seasons": [
    { "label": "2026/2027",
      "days": [
        { "date": "2026-12-21", "resort": "Niseko United",
          "runs": [ {"n":1,"vert_m":..,"dist_km":..,"sec":..,"top_kmh":..,
                     "alt_min":..,"alt_max":..,"start":1797..,
                     "line": [[lat,lon], ...]} ],
          "lifts": [ {"vert_m":..,"line": [...]} ],
          "vertical_m": 5249, "distance_km": 25.6, "time_min": 139.2, "top_speed_kmh": 44.6 } ],
      "totals": {"days":4,"runs":42,"vertical_m":15847,"distance_km":79.1,"time_min":511,"top_speed_kmh":52.9} }
  ] }
```

## Add another athlete (full)

1. `pip install requests`
2. `python scripts/build_data.py <id> "<slopes email>" "<slopes password>"`
   — signs in to the Slopes API (`POST /api/v2/account/signin`), reads `account/sync`,
   pulls each activity + its cleaned GPS log, simplifies the track (Douglas–Peucker
   ε=0.00007°) and writes `data/<id>.json`.
3. Add `{"id":"<id>","name":"…","color":"#a3e635","sub":"Slopes · Android","full":true}` to `data/athletes.json`.
4. Commit & push — the athlete chip appears in the top bar, with their own seasons and map.

## Add a comparison-only athlete

Put a `data/<id>.json` shaped `{"id":"…","name":"…","summary":{"2026/2027":{days,runs,vertical_m,distance_km,time_min,top_speed_kmh}}}`
and set `"full": false` in `athletes.json`. They get a hero summary and a head-to-head card, no map.

Numbers from the Slopes app's season comparison screen work for this.

## How it was built

- Vanilla HTML/CSS/JS, no build step. Leaflet 1.9 (map) + Chart.js 4 (charts) from CDN.
- Basemap: OpenTopoMap, inverted to a dark theme in CSS (`.leaflet-tile-pane{filter:invert(1) …}`).
- Data pulled via the Slopes v2 API (same endpoints the Slopes app uses). Garmin Connect
  numbers were checked separately — Garmin's distance/time include lift rides, Slopes counts
  only runs, so the two never match exactly.

## Pitfalls

- Slopes' own web logbook (`my.getslopes.com`) only exposes runs + duration; the per-run
  vertical/distance/polyline data lives in the JSON API (`/api/v2/activities/{id}`) and the
  `asset_cleanlog_url` CSV.
- The `line` is simplified — good for drawing, not for re-computing distance.
- CARTO basemap tiles now show an "API KEY REQUIRED" watermark: don't use them.
