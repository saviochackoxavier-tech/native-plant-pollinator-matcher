# Smart Native Plant & Pollinator Matcher

Pick a place and see native plants sighted nearby, paired with local bees, butterflies and nectar birds, with credited photos. No backend and no API keys.

## Quick start
    cd plant-matcher
    python3 -m http.server 8000
Open http://localhost:8000. Internet is required, and `file://` will not work (ES modules).

**Live hosting:** no public deployment ships with this project. Any static host can serve the folder. Check the Nominatim and OSM tile usage policies before sharing it widely.

**Tests** (mocked APIs; the CDN files still load from the internet unless `VENDOR` is set):

    pip install playwright && playwright install chromium
    python3 tests/browser_test.py

## Who it is for
- **Balcony gardeners:** shortlist plants for pots.
- **Urban landscapers:** a first-pass native list for a site, to be confirmed locally.
- **Students and educators:** compare sightings with recorded interactions.
- **Ecology enthusiasts:** explore what has been seen in an area.
- **Developers:** a small example of keyless, static API integration.

## Problems it addresses
| Problem | How the app handles it |
|---|---|
| Plant and pollinator data are scattered | `api.js` gathers place, sightings, weather and interactions; `pairs.js` shows them together |
| Pairing claims without evidence | GloBI records are labelled "Recorded interaction"; all other pairs say "Seen in the same area" |
| Public API rate limits | `api.js` spaces requests per tab; `cache.js` reuses results for 24 hours |
| One service failing | Each call returns its own error; older cached data is used when available |
| Losing a shortlist | `pairs.js` stores it in `pm:plan`, which cache cleanup does not touch |

## Features
- Place search and an interactive Leaflet map with click-to-pick.
- "Random Native Spot" with 8 locations.
- Sunlight and Space pills using genus-level rules of thumb. Listed genera that do not fit are hidden; unlisted genera stay visible.
- Weather badge and summary from Open-Meteo for the past 92 days. It describes the place, not a plant's tolerance.
- Side-by-side plant and visitor cards with photo credit, license and source link.
- Saved plan with Remove and Clear all.

## Project structure
    plant-matcher/
    ├── index.html
    ├── css/styles.css
    ├── js/
    │   ├── api.js        API wrappers and throttling
    │   ├── app.js        map, search, filters, status
    │   ├── cache.js      localStorage cache
    │   └── pairs.js      cards and saved plan
    ├── tests/browser_test.py
    ├── README.md
    ├── LICENSE
    ├── PRIVACY_POLICY.md
    ├── TERMS_OF_USE.md
    ├── SECURITY.md
    └── .gitignore

## How it works
```mermaid
flowchart TD
  U[Search, map click or Random Spot] --> A[app.js]
  A --> Q[api.js request]
  Q --> C{cache.js: fresh entry?}
  C -- yes --> R[Result]
  C -- no --> N[Nominatim]
  C -- no --> I[iNaturalist plants and pollinators]
  C -- no --> M[Open-Meteo]
  N --> R
  I --> R
  M --> R
  R --> G[GloBI lookup, also cached]
  G --> P[pairs.js cards]
  P --> S[(pm:plan)]
```
Species and weather calls run in parallel, subject to throttling. GloBI is queried once they return.

## Usage examples
1. **Search "Fort Kochi".** Choose the matching result if several appear. The map moves there and cards load.
2. **Click the map, then filter.** Tap a coordinate and choose "Partial Shade" and "Balcony / Pots". Cards update without a new fetch.
3. **Explore and save.** Press "Random Native Spot", then "Save to My Plan" on a card. The plant is still listed after a reload.

## Case studies (illustrative scenarios, not real user reports)
**Balcony planning on a zero budget.** A renter with a sunny balcony picks their neighbourhood, selects "Full Sun" and "Balcony / Pots", and saves a few candidates, favouring those with recorded interactions. Before getting plants, they confirm native status and growing needs with a local nursery or flora. The app costs nothing; plants and pots may not.

**Classroom biodiversity lab.** A teacher has students load the school's area and sort cards by badge. For each recorded interaction, students follow "Check the record" and examine its source. For each "Seen in the same area" pair, they discuss why co-occurrence is not interaction. GloBI records are compiled from many studies and are not independently verified by this app.

## Data sources and attribution
| Source | Used for | Rules |
|---|---|---|
| [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | Place search | Max 1 request/s, no autocomplete, credit OpenStreetMap |
| [OSM tiles](https://operations.osmfoundation.org/policies/tiles/) | Map | Credit "© OpenStreetMap contributors", no bulk download |
| [iNaturalist](https://www.inaturalist.org/pages/terms) | Sightings, photos | Credit author and license; NC photos are non-commercial only; SA carries share-alike terms |
| [Open-Meteo](https://open-meteo.com/en/terms) | Recent weather | CC BY 4.0 credit; free tier is non-commercial |
| [GloBI](https://www.globalbioticinteractions.org/) | Interactions | Cite GloBI and the original studies |

## Limitations
- GloBI records may come from anywhere in the world. A missing record does not mean no interaction.
- Sun and space tags are general rules, and many genera are not covered.
- iNaturalist records and native status are incomplete. Sighting counts are not abundance.
- Birds are limited to hummingbirds, sunbirds and honeyeaters.
- Live API behaviour has only been simulated in tests.
- The Tailwind play CDN is meant for prototyping; build the CSS for production.

## License
MIT for the code (see `LICENSE`). Photos and data keep their own licenses.
