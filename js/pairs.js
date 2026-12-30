// Plant ↔ pollinator pair cards and the saved plan.
import { getInteractions } from './api.js';

const PLAN_KEY = 'pm:plan'; // outside the cache prefix, so cache cleanup never deletes it
const $ = id => document.getElementById(id);
const binomial = name => name.split(' ').slice(0, 2).join(' ');

// Rule of thumb by genus: light (f=full sun, p=partial, s=shade) + smallest space (0 pots, 1 yard, 2 garden).
const GUIDE = {};
Object.entries({
  f0: 'Achillea Allium Asclepias Coreopsis Crotalaria Eschscholzia Evolvulus Gaillardia Lavandula Penstemon Sedum Thymus Tridax Verbena',
  fp0: 'Aquilegia Aster Barleria Campanula Catharanthus Clitoria Commelina Cyanthillium Echinacea Geranium Ixora Leucas Lobelia Ocimum Phlox Rudbeckia Salvia Trifolium Vernonia',
  ps0: 'Begonia Heuchera Impatiens Torenia Viola', p0: 'Exacum Primula',
  f1: 'Banksia Callistemon Calotropis Grevillea Helianthus Hibiscus Ipomoea Lantana Lupinus Melaleuca Rosa',
  fp1: 'Clerodendrum Jasminum Melastoma Monarda Murraya Mussaenda Osbeckia Passiflora Rubus Solidago Symphyotrichum Vaccinium',
  ps1: 'Digitalis Justicia Rhododendron',
  f2: 'Acacia Bombax Butea Cassia Erythrina Eucalyptus Ficus Prunus Quercus Salix Syzygium Tilia',
  fp2: 'Acer Bauhinia Cercis Cornus Sambucus',
}).forEach(([code, genera]) => genera.split(' ').forEach(g => {
  GUIDE[g] = { light: code.slice(0, -1), size: Number(code.at(-1)) };
}));

const LIGHT = { full: 'f', partial: 'p', shade: 's' };
const SIZE = { balcony: 0, yard: 1, garden: 2 };
const LIGHT_NAME = { f: 'full sun', p: 'partial shade', s: 'shade' };
const SIZE_NAME = ['pots or larger', 'small yard or larger', 'open garden'];

// true = fits, false = does not fit, null = no guideline for this genus
export function fits(scientific, { sun, space }) {
  const g = GUIDE[scientific.split(' ')[0]];
  return g ? g.light.includes(LIGHT[sun]) && g.size <= SIZE[space] : null;
}

export function weatherBadge(climate) {
  if (!climate?.ok) return 'Recent weather unavailable';
  const { rainMm, minLowC } = climate.data;
  const rain = rainMm < 100 ? 'Dry spell: water new plants' : rainMm > 600 ? 'Very wet: ensure drainage' : 'Moderate rain';
  return `${rain} · ${rainMm} mm in 92 days${minLowC <= 0 ? ' · frost recorded' : ''}`;
}

const topAnimals = pollinators => Object.entries(pollinators)
  .flatMap(([group, r]) => (r.ok ? r.data.slice(0, 10) : []).map((a, rank) => ({ ...a, group, rank })))
  .sort((a, b) => a.rank - b.rank); // interleaves bees, butterflies, birds

export function buildPairs(plants, animals, links) {
  const linked = new Set(links.map(l => `${binomial(l.plant)}|${binomial(l.animal)}`));
  const used = new Map();
  const uses = a => used.get(a.scientific) ?? 0;
  return plants.map(plant => {
    const matches = animals.filter(a => linked.has(`${plant.scientific}|${a.scientific}`));
    const animal = [...(matches.length ? matches : animals)].sort((a, b) => uses(a) - uses(b))[0] ?? null;
    if (animal) used.set(animal.scientific, uses(animal) + 1);
    return { plant, animal, recorded: matches.length > 0 };
  });
}

// ---------- DOM ----------
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}
const link = (href, text) => el('a', { href, textContent: text, target: '_blank', rel: 'noopener', className: 'underline' });

function figure(species, role) {
  const { photo } = species;
  return el('figure', { className: 'min-w-0' },
    el('img', { src: photo.url, alt: `${species.common} (${species.scientific})`, loading: 'lazy', className: 'aspect-square w-full rounded-md object-cover' }),
    el('figcaption', {},
      el('strong', { className: 'block', textContent: species.common }),
      el('em', { className: 'block text-sm', textContent: species.scientific }),
      el('span', { className: 'block text-xs opacity-70' }, `${role}. ${photo.attribution} [${photo.license.toUpperCase()}] `, link(photo.link, 'Source'))));
}

// ---------- Saved plan ----------
function loadPlan() {
  try {
    const plan = JSON.parse(localStorage.getItem(PLAN_KEY));
    return Array.isArray(plan) ? plan : [];
  } catch { return []; }
}
let plan = loadPlan();
let saveFailed = false;

function setPlan(next) {
  plan = next;
  try { localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); saveFailed = false; }
  catch { saveFailed = true; }
  renderPlan();
  document.querySelectorAll('[data-save]').forEach(paintSave);
}

function paintSave(button) {
  const saved = plan.some(p => p.scientific === button.dataset.save);
  button.textContent = saved ? 'Saved to My Plan' : 'Save to My Plan';
  button.disabled = saved;
}

function renderPlan() {
  const items = plan.map(p => el('li', { className: 'flex gap-3' },
    el('img', { src: p.photo.url, alt: '', className: 'h-14 w-14 rounded object-cover' }),
    el('div', { className: 'min-w-0 flex-1' },
      el('strong', { className: 'block', textContent: p.common }),
      el('em', { className: 'block', textContent: p.scientific }),
      el('span', { className: 'block text-xs opacity-70' }, `${p.place} ${p.photo.attribution} [${p.photo.license.toUpperCase()}] `, link(p.photo.link, 'Source'))),
    el('button', { type: 'button', className: 'underline', textContent: 'Remove', ariaLabel: `Remove ${p.common}`,
      onclick: () => setPlan(plan.filter(x => x.scientific !== p.scientific)) })));
  $('garden-plan').replaceChildren(...[
    saveFailed && el('p', { textContent: 'Your browser blocked saving. This list will be lost on reload.' }),
    plan.length ? el('ul', { className: 'space-y-3' }, ...items) : el('p', { textContent: 'Saved plants will appear here.' }),
    plan.length && el('button', { type: 'button', className: 'pill mt-3', textContent: 'Clear all',
      onclick: () => { if (confirm('Remove every plant from your plan?')) setPlan([]); } }),
  ].filter(Boolean));
}

// ---------- Cards ----------
function card({ plant, animal, recorded }, state, linksOk) {
  const g = GUIDE[plant.scientific.split(' ')[0]];
  const guide = g
    ? `Rule of thumb: ${[...g.light].map(c => LIGHT_NAME[c]).join(' or ')}; ${SIZE_NAME[g.size]}`
    : 'No sun or space guideline for this genus';
  const badge = !animal ? 'No pollinator sightings loaded' : recorded ? 'Recorded interaction' : 'Seen in the same area';
  const save = el('button', { type: 'button', className: 'pill', onclick: () => setPlan([...plan, {
    scientific: plant.scientific, common: plant.common, photo: plant.photo,
    place: state.location.name ? `Found near ${state.location.name}.` : '',
  }]) });
  save.dataset.save = plant.scientific;
  paintSave(save);

  return el('article', { className: 'card' },
    el('p', { className: `badge ${recorded ? 'recorded' : ''}`, textContent: badge }),
    el('div', { className: 'grid grid-cols-2 gap-3' }, figure(plant, 'Plant'), animal && figure(animal, 'Visitor')),
    animal && el('p', { className: 'text-xs' },
      recorded ? 'GloBI has a flower-visit or pollination record for these two species (from anywhere in the world). '
        : linksOk ? 'No recorded link found. Both were sighted nearby. ' : 'GloBI could not be reached, so no link was checked. ',
      recorded && link(`https://www.globalbioticinteractions.org/?${new URLSearchParams({ interactionType: 'flowersVisitedBy', sourceTaxon: plant.scientific, targetTaxon: animal.scientific })}`, 'Check the record')),
    el('p', { className: 'text-xs', textContent: guide }),
    el('p', { className: 'text-xs', textContent: weatherBadge(state.climate) }),
    save);
}

let view = null; // { location, pairs, linksOk }

function render(state) {
  if (!view || view.location !== state.location) return;
  const scored = view.pairs.map(p => ({ ...p, fit: fits(p.plant.scientific, state.filters) }));
  const shown = scored.filter(p => p.fit !== false)
    .sort((a, b) => Number(b.fit === true) - Number(a.fit === true) || Number(b.recorded) - Number(a.recorded));
  const hidden = scored.length - shown.length;
  const note = !scored.length ? (state.plants.ok ? 'No native plants to show here.' : 'Native plants could not be loaded.')
    : `Sun and space tags are general guidelines, not live data.${hidden ? ` ${hidden} plant(s) hidden by your filters.` : ''}`;
  $('pairs-container').replaceChildren(
    el('p', { className: 'text-sm', textContent: note }),
    ...shown.map(p => card(p, state, view.linksOk)));
}

document.addEventListener('pm:data', async ({ detail: state }) => {
  const { location } = state;
  const plants = state.plants.ok ? state.plants.data.slice(0, 24) : [];
  const animals = topAnimals(state.pollinators);
  $('pairs-container').replaceChildren(el('p', { textContent: 'Checking recorded interactions…' }));
  const res = await getInteractions(plants.map(p => p.scientific), animals.map(a => a.scientific));
  if (state.location !== location) return; // user moved on
  view = { location, pairs: buildPairs(plants, animals, res.ok ? res.data : []), linksOk: res.ok };
  render(state);
});
document.addEventListener('pm:filters', ({ detail }) => render(detail));
renderPlan();
