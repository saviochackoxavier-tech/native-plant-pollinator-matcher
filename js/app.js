import { searchLocation, reverseGeocode, getNativePlants, getPollinators, getClimate } from './api.js';
import { readCache, writeCache } from './cache.js';
import './pairs.js';

const $ = id => document.getElementById(id);
const FILTER_KEY = 'ui:filters';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const state = {
  location: null, plants: null, pollinators: null, climate: null,
  filters: { sun: 'full', space: 'balcony', ...readCache(FILTER_KEY)?.value },
};

let map = null;
let marker = null;
let runId = 0;      // ignores responses for locations the user has left
let searchId = 0;
let clickTimer = 0;

function setStatus(message, type = '') {
  $('status').textContent = message;
  $('status').className = `px-4 py-2 text-sm text-center ${type}`;
}

function initMap() {
  if (!window.L) return setStatus('The map failed to load. Search still works.', 'error');
  map = L.map('map').setView([20, 0], 2);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  map.on('click', ({ latlng }) => {
    const { lat, lng } = latlng.wrap();
    placeMarker(latlng.lat, latlng.lng);
    searchId++;
    $('search-results').hidden = true;
    clearTimeout(clickTimer); // rapid taps fetch only once
    clickTimer = setTimeout(() => selectLocation(lat, lng), 600);
  });
}

function placeMarker(lat, lng) {
  if (!map) return;
  marker ??= L.circleMarker([lat, lng], { radius: 10, color: '#1f4d36', weight: 3, fillColor: '#f2b705', fillOpacity: 1 }).addTo(map);
  marker.setLatLng([lat, lng]);
  map.flyTo([lat, lng], Math.max(map.getZoom(), 10), { animate: !reducedMotion });
}

function setLoading(on) {
  $('skeletons').hidden = !on;
  $('climate-skeleton').hidden = !on;
  if (!on) return;
  $('climate').hidden = true;
  $('climate-note').hidden = true;
  $('pairs-container').replaceChildren();
}

function renderClimate({ ok, data, stale }) {
  $('climate-skeleton').hidden = true;
  $('climate-note').hidden = false;
  if (!ok) {
    $('climate-note').textContent = 'Recent weather is unavailable for this location.';
    return;
  }
  $('climate').hidden = false;
  $('climate-temp').textContent = `${data.avgHighC}° / ${data.avgLowC}°C`;
  $('climate-rain').textContent = `${data.rainMm} mm`;
  $('climate-humidity').textContent = data.humidity == null ? 'No data' : `${data.humidity}%`;
  $('climate-note').textContent = `Past ${data.periodDays} days, not a yearly average.${stale ? ' Showing saved data.' : ''}`;
}

function reportProblems(results) {
  const failed = results.filter(r => !r.ok);
  const errors = [...new Set(results.map(r => r.error).filter(Boolean))].join('; ');
  if (failed.length === results.length) setStatus(`Nothing could be loaded. Try again shortly. (${errors})`, 'error');
  else if (failed.length) setStatus(`Some data could not be loaded. (${errors})`, 'warn');
  else if (results.some(r => r.stale)) setStatus('Offline or rate limited: showing saved data.', 'warn');
  else if (!state.plants.data.length) setStatus('No native plant sightings found here. Try a nearby town.', 'warn');
  else setStatus('Results loaded.');
}

async function selectLocation(lat, lng, name) {
  const id = ++runId;
  const current = () => id === runId;
  Object.assign(state, { location: { lat, lng, name }, plants: null, pollinators: null, climate: null });
  placeMarker(lat, lng);
  setLoading(true);
  setStatus('Loading plants, pollinators and weather…');
  $('place-name').textContent = name ?? `${lat.toFixed(3)}, ${lng.toFixed(3)}`;

  if (!name) {
    reverseGeocode(lat, lng).then(r => {
      if (current() && r.ok) $('place-name').textContent = state.location.name = r.data.name;
    });
  }
  try {
    const climate = getClimate(lat, lng).then(r => {
      if (current()) renderClimate(state.climate = r);
      return r;
    });
    const [w, plants, pollinators] = await Promise.all([climate, getNativePlants(lat, lng), getPollinators(lat, lng)]);
    if (!current()) return;
    Object.assign(state, { plants, pollinators });
    setLoading(false);
    reportProblems([w, plants, ...Object.values(pollinators)]);
    document.dispatchEvent(new CustomEvent('pm:data', { detail: state }));
  } catch (err) {
    if (!current()) return;
    console.error(err);
    setLoading(false);
    setStatus('Something went wrong showing the results. Reload and try again.', 'error');
  }
}

async function onSearch(event) {
  event.preventDefault();
  const query = $('search-input').value.trim();
  if (!query) return;
  const id = ++searchId;
  clearTimeout(clickTimer);
  $('search-btn').disabled = true;
  $('search-results').hidden = true;
  setStatus('Searching…');
  const res = await searchLocation(query);
  $('search-btn').disabled = false;
  if (id !== searchId) return setStatus('');
  if (!res.ok) return setStatus(`Search failed. (${res.error})`, 'error');
  if (!res.data.length) return setStatus('No place found. Check the spelling or add a country.', 'warn');

  const pick = p => {
    $('search-results').hidden = true;
    selectLocation(p.lat, p.lng, p.name);
  };
  if (res.data.length === 1) return pick(res.data[0]);
  $('search-results').replaceChildren(...res.data.map(p => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'w-full p-2 text-left hover:bg-green-50';
    button.textContent = p.name;
    button.onclick = () => pick(p);
    li.append(button);
    return li;
  }));
  $('search-results').hidden = false;
  setStatus('Choose the matching place.');
}

const SPOTS = [
  ['Fort Kochi, India', 9.966, 76.242], ['Munnar, Western Ghats, India', 10.089, 77.06],
  ['Kew Gardens, London', 51.478, -0.295], ['Kirstenbosch, Cape Town', -33.988, 18.432],
  ['Kyoto, Japan', 35.012, 135.768], ['Central Park, New York', 40.785, -73.968],
  ['Daintree, Australia', -16.17, 145.42], ['Monteverde, Costa Rica', 10.3, -84.82],
];
let lastSpot = -1;

function randomSpot() {
  let i = Math.floor(Math.random() * (SPOTS.length - (lastSpot < 0 ? 0 : 1)));
  if (lastSpot >= 0 && i >= lastSpot) i++; // never the same spot twice in a row
  lastSpot = i;
  const [name, lat, lng] = SPOTS[i];
  clearTimeout(clickTimer);
  searchId++;
  $('search-results').hidden = true;
  $('search-input').value = '';
  selectLocation(lat, lng, name);
}

function initFilters() {
  for (const group of document.querySelectorAll('[data-filter]')) {
    const key = group.dataset.filter;
    const paint = () => group.querySelectorAll('.pill').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.value === state.filters[key])));
    group.addEventListener('click', e => {
      const pill = e.target.closest('.pill');
      if (!pill) return;
      state.filters[key] = pill.dataset.value;
      paint();
      writeCache(FILTER_KEY, state.filters);
      document.dispatchEvent(new CustomEvent('pm:filters', { detail: state }));
    });
    paint();
  }
}

$('search-form').addEventListener('submit', onSearch);
$('random-btn').addEventListener('click', randomSpot);
initFilters();
initMap();
