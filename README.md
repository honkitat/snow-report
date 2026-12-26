# Snow Report ❄

Interactive snowboarding report built from **Slopes** GPS logs — every run, lift, map, season total and photo on one page.

Live: https://honkitat.github.io/snow-report/

![season](https://img.shields.io/badge/season-2026%2F27-22d3ee) ![source](https://img.shields.io/badge/data-Slopes-f472b6)

## What it shows

- **Hero totals** — days, runs, vertical, distance, time on snow, top speed (per season).
- **Trail map** — every run drawn from the Slopes cleaned GPS log, coloured by vertical (or top speed); lift lines as dashed grey. Click a line for that run's numbers.
- **Vertical / speed charts** by day.
- **Day timeline** — every run and lift on a shared clock axis, so you can see the shape of a session.
- **Season highlights** — 8 recap cards in the style of Slopes' Highlights (days, vertical, highest point, “the day you didn't stop”, longest run, top speed, most runs, steepest run).
- **Head to head** — this season’s numbers, side by side with another athlete, bar per metric with the winner bolded.
- **Every run table** — sortable + filterable (incl. avg gradient); click a row to find it on the map. Map can colour runs by vertical, top speed or steepness.
- **Photo gallery** — Creative Commons mountain photos, credited, with lightbox.
- **Seasons table** + **head-to-head** with another athlete.

## Data model

```
data/
  athletes.json      # who's in the report: [{id,name,color,sub,full}]
  joe.json           # one file per athlete: seasons -> days -> runs (with polylines)
  chloe.json         # second athlete — motorised runs filtered out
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

## Motorised / driving segments

Slopes labels fast GPS drift and driving between resorts as `Run` actions (Chloe's 24 Dec
recording had 88 km/h "runs" and a 1,002 m drop in 30 s). `scripts/build_data.py` drops any
`Run` that is:

- average speed > 50 km/h, or top speed > 75 km/h
- vertical / distance > 45 % (impossible gradient) or vertical > 900 m
- preceded by a `Lift` whose average speed is > 25 km/h (that "lift" is a vehicle)

Dropped runs are printed at build time and never reach `data/<id>.json`. For Chloe this
removes 3 segments (2 on 2026-12-24, 1 on 2025-01-30); her 2026/27 season top speed falls
from 88.1 to **43.8 km/h**.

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
