// localStorage cache. Expired entries are kept as an offline fallback.
const PREFIX = 'pm:v1:';
export const DAY = 24 * 60 * 60 * 1000;

export function readCache(key) {
  try {
    const entry = JSON.parse(localStorage.getItem(PREFIX + key));
    if (!entry) return null;
    return { value: entry.v, fresh: Date.now() - entry.t < DAY };
  } catch {
    return null; // blocked storage or corrupt JSON
  }
}

export function writeCache(key, value) {
  const payload = JSON.stringify({ t: Date.now(), v: value });
  try {
    localStorage.setItem(PREFIX + key, payload);
  } catch {
    clearCache(); // quota full: drop our own entries only, retry once
    try { localStorage.setItem(PREFIX + key, payload); } catch { /* run uncached */ }
  }
}

export function clearCache() {
  try {
    Object.keys(localStorage)
      .filter(k => k.startsWith(PREFIX))
      .forEach(k => localStorage.removeItem(k));
  } catch { /* storage unavailable */ }
}
