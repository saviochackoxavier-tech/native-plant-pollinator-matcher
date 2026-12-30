# Smart Native Plant & Pollinator Matcher

## Run
    cd plant-matcher
    python3 -m http.server 8000
Open http://localhost:8000. Needs internet. Opening `index.html` as a file will not work.

## Data sources and attribution
| Source | Used for | Rules to keep |
|---|---|---|
| [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | Place search | Max 1 request/s, no autocomplete, cache results, credit OpenStreetMap |
| [OSM tiles](https://operations.osmfoundation.org/policies/tiles/) | Map | Show "© OpenStreetMap contributors"; no bulk downloading; light use only |
| [iNaturalist](https://www.inaturalist.org/pages/api+recommended+practices) | Sightings, photos | Credit each photographer and license; NC photos are non-commercial only |
| [Open-Meteo](https://open-meteo.com/en/terms) | Past 92 days of weather | CC BY 4.0 credit; free tier is non-commercial |
| [GloBI](https://www.globalbioticinteractions.org/) | Recorded interactions | Credit GloBI and the original studies |

Also loaded from CDNs: Tailwind CSS 3.4.17 (its play CDN is meant for prototypes) and Leaflet 1.9.4.

## Limits
- "Recorded interaction" means a GloBI record exists, possibly from elsewhere in the world.
- "Seen in the same area" does not mean the animal visits the plant.
- Sun and space tags are genus-level rules of thumb. Check them locally.
- "Native" relies on iNaturalist's records, which are incomplete. Confirm before planting.

## Test
    pip install playwright && playwright install chromium
    python3 tests/browser_test.py
