// Clock, Gregorian + Hebrew date, and weather for the city the user typed in Settings.
import { $, h, svg } from './dom.js';

const ICONS = {
  sun: [['circle', { cx: 12, cy: 12, r: 4.5 }], ['path', { d: 'M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8' }]],
  moon: [['path', { d: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z' }]],
  partly: [['path', { d: 'M8 5.5a4 4 0 0 1 7.6 1.6' }], ['path', { d: 'M5 3.5l1 1M3 8h1.5M9.5 2v1.5' }], ['path', { d: 'M7 19h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 19z' }]],
  cloud: [['path', { d: 'M6.5 19h11a4.5 4.5 0 0 0 .6-9 6 6 0 0 0-11.5 1.7A3.7 3.7 0 0 0 6.5 19z' }]],
  fog: [['path', { d: 'M4 9h16M3 13h18M5 17h14' }]],
  rain: [['path', { d: 'M6.5 15h11a4.5 4.5 0 0 0 .6-9 6 6 0 0 0-11.5 1.7A3.7 3.7 0 0 0 6.5 15z' }], ['path', { d: 'M8 18l-1 3M12 18l-1 3M16 18l-1 3' }]],
  snow: [['path', { d: 'M6.5 14h11a4.5 4.5 0 0 0 .6-9 6 6 0 0 0-11.5 1.7A3.7 3.7 0 0 0 6.5 14z' }], ['path', { d: 'M8 18h.01M12 20h.01M16 18h.01M10 22h.01M14 22h.01' }]],
  storm: [['path', { d: 'M6.5 14h11a4.5 4.5 0 0 0 .6-9 6 6 0 0 0-11.5 1.7A3.7 3.7 0 0 0 6.5 14z' }], ['path', { d: 'M13 14l-3 4h4l-3 4' }]],
};

function wmo(code, isDay) {
  if (code === 0) return { icon: isDay ? 'sun' : 'moon', key: 'wx.clear' };
  if (code <= 2) return { icon: 'partly', key: 'wx.partly' };
  if (code === 3) return { icon: 'cloud', key: 'wx.cloudy' };
  if (code === 45 || code === 48) return { icon: 'fog', key: 'wx.fog' };
  if (code >= 51 && code <= 57) return { icon: 'rain', key: 'wx.drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { icon: 'rain', key: 'wx.rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { icon: 'snow', key: 'wx.snow' };
  if (code >= 95) return { icon: 'storm', key: 'wx.storm' };
  return { icon: 'cloud', key: 'wx.cloudy' };
}

export class Hud {
  constructor({ t }) {
    this.t = t;
    this.settings = {};
    this.timer = setInterval(() => this.tick(), 1000);
    this.wxTimer = null;
    this.tick();
  }

  configure(s) {
    const cityChanged = s.city !== this.settings.city || s.tempUnit !== this.settings.tempUnit || s.uiLang !== this.settings.uiLang || s.offline !== this.settings.offline;
    this.settings = s;
    this.tick();
    if (cityChanged) this.refreshWeather();
    clearInterval(this.wxTimer);
    this.wxTimer = setInterval(() => this.refreshWeather(), 30 * 60 * 1000);
  }

  tick() {
    const now = new Date();
    const lang = this.settings.uiLang === 'en' ? 'en-GB' : 'he-IL';
    $('#clock').textContent = now.toLocaleTimeString('en-GB', { hour12: false });
    $('#date').textContent = now.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    let hd = '';
    if (this.settings.showHebrewDate !== false) {
      try { hd = new Intl.DateTimeFormat(this.settings.uiLang === 'en' ? 'en-u-ca-hebrew' : 'he-IL-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' }).format(now); } catch { hd = ''; }
    }
    $('#hdate').textContent = hd;
  }

  async refreshWeather() {
    const box = $('#weather');
    if (!this.settings.city) { box.replaceChildren(h('div', { class: 'weather-empty', text: this.t('weather.setCity') })); return; }
    if (this.settings.offline) { box.replaceChildren(h('div', { class: 'weather-empty', text: this.t('weather.offline') })); return; }
    const res = await window.jarvis.weather();
    if (!res.ok) { box.replaceChildren(h('div', { class: 'weather-empty', text: this.t('weather.error') })); return; }
    const d = res.data;
    if (!d) return;
    if (d.notFound) { box.replaceChildren(h('div', { class: 'weather-empty', text: this.t('weather.notFound', { city: d.city }) })); return; }
    const w = wmo(d.code, d.isDay);
    const icon = h('div', { class: 'wx-icon' }, svg('0 0 24 24', ICONS[w.icon]));
    const days = h('div', { class: 'wx-days' }, d.daily.slice(1, 3).map((x) => {
      const name = new Date(x.date + 'T12:00').toLocaleDateString(this.settings.uiLang === 'en' ? 'en-GB' : 'he-IL', { weekday: 'short' });
      return h('span', { text: `${name} ${Math.round(x.min)}°–${Math.round(x.max)}°` });
    }));
    box.replaceChildren(
      h('div', { class: 'wx' },
        h('div', null,
          h('div', { class: 'wx-city', text: d.city }),
          h('div', { class: 'wx-meta', text: `${this.t(w.key)} · ${this.t('weather.humidity')} ${d.humidity}% · ${this.t('weather.wind')} ${Math.round(d.wind)}` })),
        h('div', { class: 'wx-temp', dir: 'ltr', text: `${Math.round(d.temp)}°` }),
        icon),
      days);
    this.last = d;
  }
}
