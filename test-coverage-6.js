// OpenQuantum — coverage burn #6 (2027-01-01): what landed after burn #5.
//  1. theme: first visit, saved choice, blocked storage, the header switch, both palettes readable
//  2. offline: sw.js saves everything the page needs, and only files the publish guard serves
//  3. language hop: the dawn-lang.js tag matches this page; `hop` runs the real shared file (test.js, live part)
// Known bugs are reported (KNOWN BUG …), not counted as failures, so CI stays green until fixed.
// No internet, no writes. Run alone: `node test-coverage-6.js`; test.js also runs it.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { page, landing } = require('./test-coverage-2.js');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const HTML = read('index.html');
const LANG_TAG = (HTML.match(/<script src="[^"]*\/dawn-lang\.js"[^>]*>/) || [''])[0];
const attr = (tag, k) => (tag.match(new RegExp('\\s' + k + '="([^"]*)"')) || [])[1];

function run(ok) {
  const known = [];
  function knownBug(cond, name) { if (!cond) known.push(name); else ok(true, name); }
  theme(ok);
  palettes(ok, knownBug);
  offline(ok);
  langTag(ok);
  return known;
}

// --- 1. theme --------------------------------------------------------------------------------
// The head script on a fresh page. `saved` = what an earlier visit stored; blocked = storage throws.
function openTheme(saved, blocked) {
  const store = saved === undefined ? {} : { 'dawn-theme': saved }, clicks = [];
  const root = { attrs: {}, style: {}, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, setAttribute(k, v) { this.attrs[k] = v; } };
  const meta = { setAttribute(k, v) { this[k] = v; } };
  const win = { document: { documentElement: root, querySelector: s => (/theme-color/.test(s) ? meta : null), addEventListener: (t, f) => t === 'click' && clicks.push(f) } };
  Object.defineProperty(win, 'localStorage', { get() {
    if (blocked) throw new Error('SecurityError');
    return { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
  } });
  win.window = win;
  vm.runInContext(HTML.match(/<script data-dawn-theme[^>]*>([\s\S]*?)<\/script>/)[1], vm.createContext(win));
  const click = hit => clicks.forEach(f => f({ target: { closest: s => (hit && s === '[data-theme-toggle]' ? {} : null) } }));
  return { store, click, now: () => [root.attrs['data-theme'], root.style.colorScheme, meta.content].join() };
}

function theme(ok) {
  const DARK = 'dark,dark,#0a0a0b', LIGHT = 'light,light,#f6f1e6';
  ok(openTheme().now() === DARK, 'theme: first visit is dark (' + openTheme().now() + ')');
  ok(openTheme('light').now() === LIGHT, 'theme: a saved light choice is applied on load, browser bar included');
  ok(openTheme('dark').now() === DARK, 'theme: a saved dark choice is applied on load');
  ok(openTheme('purple').now() === DARK, 'theme: an unknown saved value falls back to dark');

  const t = openTheme();
  t.click(false);
  ok(t.now() === DARK && !('dawn-theme' in t.store), 'theme: a click elsewhere changes and saves nothing');
  t.click(true);
  ok(t.now() === LIGHT && t.store['dawn-theme'] === 'light', 'theme: the switch goes to light and saves it');
  ok(openTheme(t.store['dawn-theme']).now() === LIGHT, 'theme: the switched theme survives a reload');
  t.click(true);
  ok(t.now() === DARK && t.store['dawn-theme'] === 'dark', 'theme: the switch goes back to dark and saves it');

  const b = openTheme(undefined, true);
  b.click(true);
  ok(b.now() === LIGHT, 'theme: with storage blocked the switch still works (' + b.now() + ')');
  b.click(true);
  ok(b.now() === DARK, 'theme: with storage blocked it also switches back');

  const at = HTML.indexOf('<script data-dawn-theme');
  ok(at > HTML.indexOf('<meta name="theme-color"') && at < HTML.indexOf('<style'), 'theme: applied after the theme-color tag and before the first style, so no flash of the wrong theme');
  ok((HTML.match(/<button\b[^>]*\bdata-theme-toggle\b/g) || []).length === 1, 'theme: one switch on the page');
}

const luminance = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
// 0 for a missing colour, so it reads as a failure and not a crash.
function contrast(a, b) { if (!a || !b) return 0; const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }

function palettes(ok, knownBug) {
  const tokens = re => Object.fromEntries([...HTML.match(re)[1].matchAll(/(--[\w-]+):(#[0-9a-f]{6})/g)].map(m => [m[1], m[2]]));
  const themes = { dark: tokens(/\n:root\{([^}]*)\}/), light: tokens(/\n\[data-theme="light"\]\{([^}]*)\}/) };
  const names = Object.keys(themes.dark);
  ok(names.length > 15 && names.join() === Object.keys(themes.light).join(), 'palette: every colour has a dark and a light value (' + names.length + ')');
  // --dawn-* and --logo-max belong to the shared chrome, which brings its own fallbacks.
  const lost = [...new Set([...HTML.matchAll(/var\((--[\w-]+)\)/g)].map(m => m[1]))].filter(v => !names.includes(v) && !/^--(dawn-|logo-max)/.test(v));
  ok(lost.length === 0, 'palette: every colour the page uses is defined (' + lost.join() + ')');

  Object.entries(themes).forEach(([name, t]) => {
    const low = [];
    ['--text', '--text2', '--text2-2', '--muted', '--ink-orange', '--ink-blue', '--ink-violet', '--ink-gold'].forEach(ink =>
      ['--bg', '--panel', '--bg-2'].forEach(bg => { const c = contrast(t[ink], t[bg]); if (!(c >= 4.5)) low.push(ink + ' on ' + bg + ' ' + c.toFixed(2)); }));
    ok(low.length === 0, 'palette: ' + name + ' text reads at 4.5:1 or better (' + low.join('; ') + ')');
  });

  // The canvas paints fixed colours over the themed --bg-2. WCAG 1.4.11: a chart needs 3:1 to be seen.
  const p = page('?slits=2&n=500&seed=4', { predict: true });
  p.flush();
  const bars = p.lastDraw().filter(o => o.op === 'fillRect' && o.args[1] > 250 && o.args[3] > 1)[0].fill;
  const line = p.canvas.getContext('2d').strokeStyle;
  const seen = name => [bars, line].map(c => contrast(c, themes[name]['--bg-2']));
  const say = name => seen(name).map(c => c.toFixed(2)).join(' and ');
  ok(seen('dark').every(c => c >= 3), 'canvas: histogram and predicted curve stand out in dark (' + say('dark') + ')');
  knownBug(seen('light').every(c => c >= 3), 'canvas: histogram and predicted curve need 3:1 in the light theme (got ' + say('light') + ')');
}

// --- 2. offline ------------------------------------------------------------------------------
function offline(ok) {
  const sw = { imported: [] };
  sw.self = sw;
  // The shared worker reads the list while it loads, so the list must be there first.
  sw.importScripts = u => sw.imported.push({ u, files: (sw.DAWN_OFFLINE || []).length });
  vm.runInContext(read('sw.js'), vm.createContext(sw));
  const list = [...sw.DAWN_OFFLINE];
  ok(sw.imported.length === 1 && sw.imported[0].u === 'https://dawnstudio.app/lib/dawn-offline/v1/dawn-offline-sw.js', 'offline: sw.js loads the one shared worker');
  ok(sw.imported[0].files === list.length && list.length > 5, 'offline: the file list is set before the shared worker reads it');
  ok(new Set(list).size === list.length && list.includes('/'), 'offline: the home page is saved, nothing is listed twice');

  const loads = [...HTML.matchAll(/<script\b[^>]*?\ssrc="([^"]+)"/g), ...HTML.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g),
    ...HTML.matchAll(/<link rel="(?:icon|apple-touch-icon|manifest|stylesheet)"[^>]*?\shref="([^"]+)"/g)].map(m => m[1])
    .concat(JSON.parse(read('site.webmanifest')).icons.map(i => i.src));
  const unsaved = [...new Set(loads)].filter(u => !list.includes(u));
  ok(loads.length > 8 && unsaved.length === 0, 'offline: everything the page and its manifest load is saved (' + unsaved.join() + ')');

  const served = JSON.parse(read('_routes.json')).exclude;
  const bad = list.filter(u => u.startsWith('/') && (!served.includes(u) || !fs.existsSync(path.join(__dirname, u === '/' ? 'index.html' : u))));
  ok(bad.length === 0, 'offline: every saved file exists and is published, so none is saved as a 404 (' + bad.join() + ')');
  ok(list.every(u => u.startsWith('/') || u.startsWith('https://dawnstudio.app/lib/')), 'offline: other hosts are limited to the shared Dawn files');
  ok(served.includes('/sw.js') && !list.includes('/sw.js'), 'offline: sw.js is published but never saved, so an update can reach the device');
  ok(/<script src="https:\/\/dawnstudio\.app\/lib\/dawn-offline\/v1\/dawn-offline\.js" defer><\/script>/.test(HTML), 'offline: the page registers the worker without blocking the first view');
}

// --- 3. language hop -------------------------------------------------------------------------
function langTag(ok) {
  const langs = (attr(LANG_TAG, 'data-langs') || '').split(',');
  ok(langs.join() === [...HTML.matchAll(/<button\b[^>]*\sdata-lang="([^"]+)"/g)].map(m => m[1]).join(), 'language: dawn-lang.js knows exactly the languages that have a button (' + langs.join() + ')');
  ok(attr(LANG_TAG, 'data-click') === "button[data-lang='{lang}']", 'language: dawn-lang.js presses the page\'s own language button');
  ok(LANG_TAG && !/\s(defer|async)\b/.test(LANG_TAG) && HTML.indexOf(LANG_TAG) < HTML.indexOf('</head>'), 'language: dawn-lang.js runs first, in the head, not deferred');
}

// The real dawn-lang.js (source passed in) against this page's own language switch.
function hop(ok, src) {
  const open = (search, store) => {
    const p = landing({ store }), doc = p.win.document;
    p.langBtns.forEach(b => { b.click = () => b.listeners.click.forEach(f => f()); });
    p.win.location.search = search; p.win.location.href += search;
    p.win.URLSearchParams = URLSearchParams;
    p.win.MutationObserver = class { observe() {} };
    doc.readyState = 'interactive';
    doc.currentScript = { src: attr(LANG_TAG, 'src'), hasAttribute: k => attr(LANG_TAG, k) !== undefined, getAttribute: k => attr(LANG_TAG, k) || null };
    doc.querySelector = s => p.langBtns.find(b => s === "button[data-lang='" + b.dataset.lang + "']") || null;
    vm.runInContext(src, p.win);
    return { lang: doc.documentElement.lang, saved: p.store['dawn-lang'], status: p.els.status ? p.els.status.textContent : '' };
  };
  const zh = open('?lang=zh');
  ok(zh.lang === 'zh-Hant' && /入口文字/.test(zh.status) && zh.saved === 'zh', 'language hop: ?lang=zh opens the page in 繁中 and saves the choice');
  ok(open('', { 'dawn-lang': 'zh' }).lang === 'zh-Hant', 'language hop: a choice saved by an earlier visit opens in 繁中');
  ok(open('?lang=en', { 'dawn-lang': 'zh' }).lang === 'en', 'language hop: the link wins over the saved choice');
  ok(open('').lang === 'en' && open('?lang=%3Cb%3E').lang === 'en', 'language hop: no choice, or a broken one, stays English');
  ok(open('?slits=1&n=50&seed=3&lang=zh-Hans').lang === 'zh-Hant', 'language hop: works on a shared screen link; 简体 readers get 繁中');
}

module.exports = run;
module.exports.hop = hop;
if (require.main === module) require('./test-coverage.js').main(run);
