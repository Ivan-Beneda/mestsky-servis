# Mestský servis

A bilingual public collection-point finder and a separate, simulated municipal service desk. The map uses real municipal open data. All 7 starter reports, teams, deadlines and work orders are fictional.

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=mestsky-servis&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=mestsky-servis) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![A bilingual municipal service desk with geolocated demo requests, duplicate checks and work orders](docs/preview.webp)

## Try it

1. Search for a street, select a material, filter readings below 80% or zoom a cluster. The list is a keyboard-accessible alternative to the map. Distances are straight-line estimates from the selected point. A point link shares its public location only.
2. Start a sample report. The wizard checks for an exact match and offers related cases up to 125 m away. Follow the existing one or choose a different example.
3. In Dispatch, select a qualified crew and an available slot. Advance the model clock if necessary. Start and finish the visit. Verify the work in Reports, or request one rework. Print a case or export the filtered register as CSV.

## How it works

[The reducer](rules.js) accepts finite command arrays and checks location, material, qualification, deadlines, slot ownership and the report lifecycle. A restricted-access case gets half the normal target. The target hour is the first hour overdue. Dispatch counts a verified case as on time if work finished before that hour, even if review happened later. Suggestions try the most urgent unassigned case first and select the earliest feasible crew slot in the next 16 model work hours. An 8-hour day begins at 08:00. The demo spans 30 model workdays.

[The SQL service](service.js) stores a bounded snapshot under the SHA-256 digest of a random browser key. Writes use revision-checked SQL. Parallel attempts to register the same event cannot silently overwrite each other. A conflict returns the current revision. Node uses SQLite and the hosted version uses D1. The map continues to work independently of the case database.

[The readings adapter](readings.js) sends only a fixed empty JSON object to the city's documented read endpoint. It coalesces requests, caches per process for five minutes and marks old readings on outage. It matches stations by name and position, and bins by type and volume. Missing readings remain unknown. The retrieval date is not a sensor measurement timestamp. The map is a local SVG with a separate interactive marker layer.

## Run locally

Node.js 24+ with no package dependencies.

```sh
npm test
npm start
```

Open [Slovak](http://127.0.0.1:4182/) or [English](http://127.0.0.1:4182/?lang=en). The server binds to loopback. SQLite lives in the ignored `local/` directory. Set `PORT` to change the port. Tests use an in-memory database and a stubbed feed. The HTTP tests race 16 competing reports and two dispatchers booking the same crew.

## Data attribution and reproduction

- [Mesto Trnava · Kontajnerové hniezda](https://opendata.trnava.sk/sk/dataset/kontajnerove-hniezda), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Public endpoint](https://opendata.trnava.sk/api/datasets/v1/city-dashboard/smart-bins/geojson/list), POST with `{}`. Retrieved 12 December 2026 at 15:07:43 UTC. The [derived point data](web/points.js) has 123 locations and 490 bins, sorted, rounded to six decimal places and grouped into four materials. Labels are shortened and translated. No original station IDs or free-form addresses are used. [Field descriptions](https://opendata.trnava.sk/sk/dataset/smart-kontajner-detail).
- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [separate map layer](web/map.svg) contains projected, simplified geometry with selected road labels and is available under ODbL 1.0. Data timestamp 11 December 2026 at 21:21:20 UTC. [Query](tools/trnava.overpassql) run on 12 December via [Overpass](https://ovp.dresel.systems/api/interpreter). No third-party tiles.
- The two input feeds are mutable. The original snapshots are excluded from this repository. For matching local copies, run `python tools/points.py local/points.geojson` and `python tools/basemap.py local/ways.json` with Python 3.11+. Both scripts guard their input using SHA-256. A refreshed static map or site list requires review of geometry, dates, stable point references and tests. The optional reading refresh does not change station order.

## Design and type

The palette and typography refer to the [City of Trnava design manual, pp. 14–19](https://www.trnava.sk/content/files/podstr/Dizajn_Manual_TT_2025.pdf#page=14), consulted on 12 December 2026. The interface uses royal blue and gold with original illustrations and navigation. This is an independent portfolio study with no municipal endorsement or official city mark.

Self-hosted [Work Sans](https://fontsource.org/fonts/work-sans) ([SIL OFL](web/Work-Sans-OFL.txt)) in Latin and Latin Extended WOFF2 subsets from Fontsource 5.3.1.

## Scope

Independent demonstration, with no connection to municipal intake or crew dispatch. See [the city's official information](https://www.trnava.sk/zivotne-situacie/806/vybavovanie-staznosti-a-podnetov) for actual procedures. No GPS, participant details, uploaded photos, free text in submissions or outgoing reports. Searches stay in the browser. The two workspaces are views of one simulation, without real staff authentication. Following is an in-app bookmark. Snapshots expire 24 hours after the last write and their storage slots can then be reused.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance.
