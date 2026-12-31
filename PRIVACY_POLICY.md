# Privacy Policy
Last updated: 31 December 2026

The app has no backend, accounts, analytics or advertising code, and its authors receive no data from it. Whoever hosts a copy may keep ordinary server logs.

## Stored in your browser (`localStorage`)
- `pm:plan`: saved plants, photo credits and the place name where each was found.
- `pm:v1:*`: cached API responses and filter choices. Keys can contain your search text and approximate coordinates.

Cached entries are reused for 24 hours but are **not deleted** then; they remain as a fallback until storage fills or you clear them. Clear this site's data in your browser to remove everything. "Clear all" removes only the saved plan.

## Requests sent directly from your browser
Each provider receives your IP address and ordinary browser headers, under its own privacy policy.

| Service | Also receives |
|---|---|
| Nominatim | Search text, or coordinates of a map click |
| OpenStreetMap tiles | Map areas you view |
| iNaturalist and its image hosts | Coordinates rounded to 2 decimals, photo requests |
| Open-Meteo | Rounded coordinates |
| GloBI | Species names |
| cdnjs, Tailwind CDN | Requests for library files |

The app does not request your device's GPS location.
