'use strict';
/* Weather for a city the user typed manually (Open-Meteo, no account, no key, no location tracking). */
const { ensureOk } = require('./providers/stream');

const cache = new Map();

async function geocode(city, lang, guard) {
  const key = `${city}|${lang}`;
  if (cache.has(key)) return cache.get(key);
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=${lang === 'en' ? 'en' : 'he'}&format=json`;
  const res = await guard.fetch(url, {}, 'weather: city lookup');
  await ensureOk(res, 'Open-Meteo');
  const j = await res.json();
  const r = (j.results || [])[0];
  if (!r) return null;
  const place = { name: r.name, country: r.country || '', lat: r.latitude, lon: r.longitude };
  cache.set(key, place);
  return place;
}

async function getWeather({ city, lang, unit, guard }) {
  const c = String(city || '').trim().slice(0, 80);
  if (!c) return null;
  const place = await geocode(c, lang, guard);
  if (!place) return { notFound: true, city: c };
  const u = unit === 'f' ? '&temperature_unit=fahrenheit' : '';
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day' +
    `&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=3&timezone=auto${u}`;
  const res = await guard.fetch(url, {}, 'weather: forecast');
  await ensureOk(res, 'Open-Meteo');
  const j = await res.json();
  const cur = j.current || {};
  const d = j.daily || {};
  return {
    city: place.name,
    country: place.country,
    temp: cur.temperature_2m,
    feels: cur.apparent_temperature,
    humidity: cur.relative_humidity_2m,
    wind: cur.wind_speed_10m,
    code: cur.weather_code,
    isDay: cur.is_day === 1,
    unit: unit === 'f' ? 'F' : 'C',
    daily: (d.time || []).map((t, i) => ({ date: t, max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], code: d.weather_code[i] })),
    updated: new Date().toISOString(),
  };
}

module.exports = { getWeather };
