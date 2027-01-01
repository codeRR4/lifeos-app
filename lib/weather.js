// The weather where the owner is, for the tile on Today. Vercel works out a rough place from the connection, so there is no location prompt.
// Only that place, rounded to about 11 km, goes to Open-Meteo. Nothing is stored or logged.
// WMO weather codes, up to and including: which icon, and the words.
const KIND = [[0, 'clear', 'Clear'], [1, 'clear', 'Mostly clear'], [2, 'cloud', 'Partly cloudy'], [3, 'cloud', 'Cloudy'], [48, 'fog', 'Fog'], [57, 'rain', 'Drizzle'], [67, 'rain', 'Rain'], [77, 'snow', 'Snow'], [82, 'rain', 'Showers'], [86, 'snow', 'Snow showers'], [99, 'storm', 'Thunderstorms']];
const find = code => KIND.find(([top]) => code <= top) || [];
export const kind = (code, day) => { const k = find(code)[1] || ''; return k === 'clear' && !day ? 'stars' : k; };

export async function weather(headers) {
  const [lat, lon] = ['latitude', 'longitude'].map(k => parseFloat(headers.get(`x-vercel-ip-${k}`)));
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return {};
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(1)}&longitude=${lon.toFixed(1)}&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,is_day,precipitation_probability&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&forecast_hours=7&timezone=auto`, { signal: AbortSignal.timeout(8e3) }).catch(() => null);
  const w = r?.ok ? await r.json().catch(() => null) : null, now = w?.current, h = w?.hourly;
  if (!Number.isInteger(now?.weather_code) || !h?.time || !w.daily) return {};   // no answer: the tile is left out
  let place = ''; try { place = decodeURIComponent(headers.get('x-vercel-ip-city') || ''); } catch {}
  return {
    sky: kind(now.weather_code, now.is_day), text: find(now.weather_code)[2] || '', place, temp: Math.round(now.temperature_2m),
    low: Math.round(w.daily.temperature_2m_min[0]), high: Math.round(w.daily.temperature_2m_max[0]),
    hours: h.time.slice(1, 7).map((time, i) => ({ time, sky: kind(h.weather_code[i + 1], h.is_day[i + 1]), rain: h.precipitation_probability[i + 1] ?? 0, temp: Math.round(h.temperature_2m[i + 1]) })),
  };
}
