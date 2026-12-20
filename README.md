# FlightIntel API

## TFR compatibility

`GET /tfrs` returns `{loaded, count, tfrs}` in FAA order. Each notice is the
original `tfrs.data` JSON written by the Kotlin `tfr-client`. Keep its field
names, types, first-window dates and geometry unchanged.

`GET /tfrs?include=schedules` adds a `schedules` array only on notices with
extra data. The response stays in the original format when the loader has
yet to add the nullable `schedules` column or the row has no schedules.
Both services can upgrade independently. The loader continues to generate
`tfr_list.xml` for older apps.

A schedule entry can reference one area and several outlines. For example,

```json
{
  "areaIndex": 0,
  "shapeIndices": [0, 1],
  "scheduled": true,
  "dayCodes": ["Monday", "Friday"],
  "windows": [
    {
      "active": "2026-12-21T20:30:00Z",
      "expires": "2026-12-26T02:00:00Z",
      "dailyStart": "2026-12-21T20:30:00Z",
      "dailyEnd": "2026-12-26T02:00:00Z",
      "separate": true
    }
  ]
}
```

Indexes are zero-based in the original `areas` and `shapes` arrays. An
entry can omit either or both references. Each window describes one FAA
schedule group. Window-level `dayCodes` override the area's defaults.
Overnight windows start on the listed UTC weekday.

Run `npm test` for the HTTP response and opt-in compatibility checks.
