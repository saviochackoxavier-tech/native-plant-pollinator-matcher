// Keyless API wrappers. Every export resolves to { ok, data, error, stale } and never throws.
import { readCache, writeCache } from './cache.js';

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const INAT = 'https://api.inaturalist.org/v1';
const METEO = 'https://api.open-meteo.com/v1/forecast';
const GLOBI = 'https://api.globalbioticinteractions.org/interaction';
const LICENSES = ['cc0', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa']; // no ND: cards crop photos
const RADII_KM = [25, 100, 300];
const MIN_PLANTS = 8;

function throttle(gapMs) {
  let next = 0;
  return () => {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + gapMs;
    return new Promise(resolve => setTimeout(resolve, at - now));
  };
}
const slot = { nominatim: throttle(1100), inat: throttle(1000), meteo: throttle(0), globi: throttle(1000) };

async function request(host, url, transform) {
  const cached = readCache(url);
  if (cached?.fresh) return { ok: true, data: cached.value, error: null, stale: false };
  try {
    await slot[host]();
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(res.status === 429 ? 'Rate limited. Try again in a minute.' : `HTTP ${res.status}`);
    const data = transform(await res.json());
    writeCache(url, data);
    return { ok: true, data, error: null, stale: false };
  } catch (err) {
    const error = `${host}: ${err.message}`;
    if (cached) return { ok: true, data: cached.value, error, stale: true };
    return { ok: false, data: null, error, stale: false };
  }
}

const round = n => Number(n).toFixed(2); // ~1 km: better cache hits, less location detail sent
const fail = error => ({ ok: false, data: null, error, stale: false });

// ---------- Location (Nominatim) ----------
const toPlace = p => ({ name: p.display_name, lat: Number(p.lat), lng: Number(p.lon) });

export function searchLocation(query) {
  const q = query.trim();
  if (!q) return Promise.resolve(fail('Enter a place name.'));
  const params = new URLSearchParams({ format: 'jsonv2', limit: 5, q });
  return request('nominatim', `${NOMINATIM}/search?${params}`, json => json.map(toPlace));
}

export function reverseGeocode(lat, lng) {
  const params = new URLSearchParams({ format: 'jsonv2', zoom: 10, lat: round(lat), lon: round(lng) });
  return request('nominatim', `${NOMINATIM}/reverse?${params}`,
    json => ({ name: json.display_name ?? 'Unnamed location', lat: Number(lat), lng: Number(lng) }));
}

// ---------- Species (iNaturalist) ----------
function toSpecies(json) {
  const bySpecies = new Map();
  for (const obs of json.results) {
    const taxon = obs.taxon;
    const photo = obs.photos?.find(p => LICENSES.includes(p.license_code));
    if (!taxon?.name || !photo) continue;
    const scientific = taxon.name.split(' ').slice(0, 2).join(' '); // merge subspecies
    let s = bySpecies.get(scientific);
    if (!s) {
      s = {
        id: taxon.id,
        scientific,
        common: taxon.preferred_common_name ?? scientific,
        sightings: 0,
        months: [],
        photo: {
          url: photo.url.replace('square', 'medium'),
          attribution: photo.attribution,
          license: photo.license_code,
          link: `https://www.inaturalist.org/observations/${obs.id}`,
        },
      };
      bySpecies.set(scientific, s);
    }
    s.sightings++;
    const month = obs.observed_on_details?.month;
    if (month && !s.months.includes(month)) s.months.push(month);
  }
  return [...bySpecies.values()].sort((a, b) => b.sightings - a.sightings);
}

function observations(lat, lng, radius, extra) {
  const params = new URLSearchParams({
    lat: round(lat), lng: round(lng), radius,
    quality_grade: 'research', captive: false, photos: true,
    photo_license: LICENSES.join(','), hrank: 'species',
    order_by: 'votes', per_page: 200, locale: 'en',
    ...extra,
  });
  return request('inat', `${INAT}/observations?${params}`, toSpecies);
}

// Widens the radius when results are thin. Never falls back to non-native plants.
export async function getNativePlants(lat, lng) {
  let best = null;
  for (const radius of RADII_KM) {
    const res = await observations(lat, lng, radius, { native: true, iconic_taxa: 'Plantae' });
    if (!res.ok) return best ?? res;
    best = { ...res, radiusKm: radius };
    if (res.data.length >= MIN_PLANTS) break;
  }
  return best;
}

// Taxon IDs are looked up by scientific name rather than hard-coded.
const GROUPS = {
  bees: ['Anthophila'],
  butterflies: ['Papilionoidea'],
  birds: ['Trochilidae', 'Nectariniidae', 'Meliphagidae'], // hummingbirds, sunbirds, honeyeaters
};

function taxonId(name) {
  const params = new URLSearchParams({ q: name, per_page: 10 });
  return request('inat', `${INAT}/taxa?${params}`,
    json => {
      const match = json.results.find(t => t.name === name);
      if (!match) throw new Error(`taxon ${name} not found`);
      return match.id;
    });
}

async function getGroup(lat, lng, names, radius) {
  const lookups = await Promise.all(names.map(taxonId));
  const ids = lookups.filter(r => r.ok).map(r => r.data);
  if (!ids.length) return fail(lookups[0].error);
  const res = await observations(lat, lng, radius, { taxon_id: ids.join(',') });
  return { ...res, partial: ids.length < names.length, radiusKm: radius };
}

export async function getPollinators(lat, lng, radius = 50) {
  const entries = await Promise.all(Object.entries(GROUPS)
    .map(async ([group, names]) => [group, await getGroup(lat, lng, names, radius)]));
  return Object.fromEntries(entries);
}

// ---------- Recorded interactions (GloBI), one batched query ----------
export function getInteractions(plants, animals) {
  if (!plants.length || !animals.length) return Promise.resolve({ ok: true, data: [], error: null, stale: false });
  const params = new URLSearchParams({ fields: 'source_taxon_name,target_taxon_name', limit: 4096 });
  plants.forEach(n => params.append('sourceTaxon', n));
  animals.forEach(n => params.append('targetTaxon', n));
  ['flowersVisitedBy', 'pollinatedBy'].forEach(t => params.append('interactionType', t));
  return request('globi', `${GLOBI}?${params}`, ({ columns, data }) => {
    const p = columns.indexOf('source_taxon_name');
    const a = columns.indexOf('target_taxon_name');
    if (p < 0 || a < 0) throw new Error('unexpected response');
    const unique = new Set(data.filter(r => r[p] && r[a]).map(r => `${r[p]}|${r[a]}`));
    return [...unique].map(key => { const [plant, animal] = key.split('|'); return { plant, animal }; });
  });
}

// ---------- Recent weather (Open-Meteo) ----------
const PAST_DAYS = 92;

function toClimate({ daily }) {
  const past = key => daily[key].slice(0, PAST_DAYS).filter(v => v != null);
  const sum = a => a.reduce((t, v) => t + v, 0);
  const highs = past('temperature_2m_max');
  const lows = past('temperature_2m_min');
  const rain = past('precipitation_sum');
  if (!highs.length || !lows.length || !rain.length) throw new Error('no data for this point');
  const humid = daily.relative_humidity_2m_mean ? past('relative_humidity_2m_mean') : [];
  return {
    humidity: humid.length ? Math.round(sum(humid) / humid.length) : null,
    periodDays: PAST_DAYS,
    avgHighC: Math.round(sum(highs) / highs.length),
    avgLowC: Math.round(sum(lows) / lows.length),
    minLowC: Math.round(Math.min(...lows)),
    rainMm: Math.round(sum(rain)),
    rainDays: rain.filter(v => v >= 1).length,
    next7RainMm: Math.round(sum(daily.precipitation_sum.slice(PAST_DAYS).filter(v => v != null))),
  };
}

export function getClimate(lat, lng) {
  const params = new URLSearchParams({
    latitude: round(lat), longitude: round(lng),
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,relative_humidity_2m_mean',
    past_days: PAST_DAYS, forecast_days: 7, timezone: 'auto',
  });
  return request('meteo', `${METEO}?${params}`, toClimate);
}

// ---------- Everything for one location; each part fails on its own ----------
export async function getLocationData(lat, lng) {
  const [plants, pollinators, climate] = await Promise.all([
    getNativePlants(lat, lng), getPollinators(lat, lng), getClimate(lat, lng),
  ]);
  return { plants, pollinators, climate };
}
