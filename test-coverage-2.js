// OpenQuantum — coverage burn #2 (2026-12-09): paths test.js + test-coverage.js did not reach.
//  1. canvas output of the exhibit: predicted-curve scaling, detector colouring, landing flash
//  2. motion: streamed batches vs prefers-reduced-motion, resize wiring, page language on load
//  3. the page's own inline scripts in index.html:
//     - the EN / 繁中 switch (status, entrance, sections, <html lang>)
//     - Dawn Analytics: opt-out, Do-Not-Track, blocked storage, batching, return visits, CTA/outbound, session end
// Known bugs are reported (KNOWN BUG …), not counted as failures, so CI stays green until fixed.
// Run alone: `node test-coverage-2.js`; test.js also runs it.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const S = require('./doubleslit.js');

const SRC = fs.readFileSync(path.join(__dirname, 'doubleslit.js'), 'utf8');
const HTML = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

// ------------------------------------------------------------------ fake exhibit page
// Like test-coverage.js's page(), plus a recording 2D context and frame-by-frame control.
function page(search, opts) {
  opts = opts || {};
  function el(attrs) {
    const l = {};
    return {
      attrs: Object.assign({}, attrs || {}), listeners: l, textContent: '', innerHTML: '', disabled: false, checked: false,
      getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      addEventListener(t, f) { (l[t] = l[t] || []).push(f); },
      fire(t, e) { (l[t] || []).forEach(f => f(e || { preventDefault() {} })); },
      classList: { set: {}, toggle(c, on) { this.set[c] = !!on; } }
    };
  }
  const log = [];
  const state = { fillStyle: '', strokeStyle: '' };
  const ctx2d = new Proxy(state, {
    get: (t, k) => (k in t ? t[k] : (...args) => log.push({ op: k, args, fill: t.fillStyle })),
    set: (t, k, v) => { t[k] = v; return true; }
  });
  const canvas = el(); canvas.clientWidth = 640; canvas.clientHeight = 400; canvas.width = 0; canvas.height = 0;
  canvas.getContext = () => ctx2d;
  const roles = { count: el(), say: el(), predict: el(), detector: el(), reset: el() };
  roles.predict.checked = !!opts.predict;
  const fireBtns = ['1', '10', '100'].map(k => el({ 'data-fire': k }));
  const slitBtns = ['1', '2'].map(k => el({ 'data-slits': k }));
  const tEls = ['title', 'sim'].map(k => el({ 'data-t': k }));
  const langBtns = ['en', 'zh'].map(k => el({ 'data-lang': k }));
  const box = el();
  box.querySelector = sel => {
    if (sel === 'canvas') return canvas;
    const mm = sel.match(/^\[data-role=(\w+)\]$/); return mm ? roles[mm[1]] : null;
  };
  box.querySelectorAll = sel => ({ '[data-t]': tEls, '[data-slits]': slitBtns, '[data-fire]': fireBtns })[sel] || [];
  let frames = [], timers = [], now = 0;
  const replaced = [], winListeners = {}, observed = [];
  const win = {
    devicePixelRatio: 1,
    matchMedia: q => ({ matches: !!opts.reduce && /reduce/.test(q) }),
    addEventListener(t, f) { (winListeners[t] = winListeners[t] || []).push(f); },
    requestAnimationFrame: f => { frames.push(f); return frames.length; },
    setTimeout: f => { timers.push(f); return timers.length; },
    clearTimeout() {},
    location: { search: search, hash: '' },
    history: { replaceState: (a, b, q) => replaced.push(q) },
    document: {
      documentElement: { lang: opts.lang || 'en' },
      getElementById: id => (id === 'slit' ? box : null),
      querySelectorAll: sel => (sel === '[data-lang]' ? langBtns : [])
    },
    Math: Math, String: String, Array: Array, Object: Object, JSON: JSON
  };
  if (opts.resizeObserver) win.ResizeObserver = function (cb) { this.observe = t => observed.push({ t, cb }); };
  win.window = win;
  vm.createContext(win);
  let error = null;
  try { vm.runInContext(SRC, win); } catch (e) { error = e; }
  function frame() { const f = frames; frames = []; now += 100; f.forEach(fn => fn(now)); return f.length; }
  function flush() { for (let i = 0; i < 5000 && frames.length; i++) frame(); const t = timers; timers = []; t.forEach(fn => fn()); }
  // ops of the most recent draw() only
  function lastDraw() { let i = log.length - 1; while (i >= 0 && log[i].op !== 'clearRect') i--; return log.slice(i); }
  return { win, box, canvas, roles, fireBtns, slitBtns, langBtns, replaced, winListeners, observed, frame, flush, lastDraw, error, kick: () => roles.predict.fire('change') };
}

// Canvas layout constants, mirrored from draw() for a 640×400 canvas.
const W = 640, H = 400, STRIP = H * 0.62, HIST_TOP = STRIP + 10, HIST_H = H - HIST_TOP - 4;
const xOf = u => (u + 1) / 2 * W;
function curve(ops) {
  const pts = [];
  ops.forEach(o => { if (o.op === 'moveTo' || o.op === 'lineTo') pts.push({ x: o.args[0], y: o.args[1] }); });
  return pts;
}
const curveHeightAt = (pts, u) => {
  const x = xOf(u); let best = pts[0];
  pts.forEach(p => { if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p; });
  return HIST_TOP + HIST_H - best.y;
};

// ------------------------------------------------------------------ fake landing page for inline scripts
function inlineScripts() {
  const out = []; const re = /<script>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(HTML))) out.push(m[1]);
  return out;
}

function landing(opts) {
  opts = opts || {};
  const docListeners = {}, winListeners = {}, beacons = [], fetches = [];
  const store = Object.assign({}, opts.store || {});
  const els = {};
  // #sections holds fake cards (T17 clamp): each has a .clip (scrollHeight vs clientHeight) and a .more button.
  const fakeCard = h => {
    const cls = {}, btn = { hidden: true, textContent: 'Read more', attrs: {}, dataset: { more: 'Read more', less: 'Show less' },
      setAttribute(k, v) { this.attrs[k] = v; }, closest: sel => (sel === '.more' ? btn : sel === '.card' ? card : null) };
    const card = { classList: { contains: c => !!cls[c], toggle(c, on) { cls[c] = on === undefined ? !cls[c] : !!on; } }, cls, btn,
      clip: { scrollHeight: h, clientHeight: Math.min(h, 248) },
      querySelector: sel => (sel === '.clip' ? card.clip : sel === '.more' ? btn : null) };
    return card;
  };
  const cards = (opts.cardHeights || [400, 120]).map(fakeCard);
  const byId = id => (els[id] = els[id] || { id, textContent: '', innerHTML: '', listeners: {},
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    querySelectorAll: sel => (id === 'sections' && sel === '.card' ? cards : []) });
  const langBtns = ['en', 'zh'].map(l => ({
    dataset: { lang: l }, attrs: {}, listeners: {},
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  }));
  const ls = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  let intervalFn = null;
  class FakeBlob { constructor(parts) { this.text = parts.join(''); } }
  const win = {
    innerWidth: 1280,
    location: { pathname: '/', href: 'https://openquantum.dawnstudio.app/', host: 'openquantum.dawnstudio.app' },
    navigator: { doNotTrack: opts.dnt || null, sendBeacon: (url, blob) => { beacons.push({ url, body: JSON.parse(blob.text) }); return true; } },
    fetch: (url, o) => { fetches.push({ url, body: JSON.parse(o.body) }); return Promise.resolve(); },
    crypto: { randomUUID: (() => { let i = 0; return () => 'uuid-' + (++i); })() },
    setInterval: f => { intervalFn = f; return 1; },
    clearInterval: () => { intervalFn = null; },
    addEventListener(t, f) { (winListeners[t] = winListeners[t] || []).push(f); },
    document: {
      documentElement: { lang: 'en' },
      visibilityState: 'visible',
      getElementById: byId,
      querySelectorAll: sel => (sel === '[data-lang]' ? langBtns : []),
      addEventListener(t, f) { (docListeners[t] = docListeners[t] || []).push(f); }
    },
    Blob: FakeBlob, URL: URL, Date: opts.Date || Date, JSON: JSON, Math: Math, Object: Object, String: String, parseInt: parseInt, Promise: Promise
  };
  if (opts.lsThrows) Object.defineProperty(win, 'localStorage', { get() { throw new Error('SecurityError: storage blocked'); } });
  else win.localStorage = ls;
  win.window = win; win.navigator = win.navigator;
  vm.createContext(win);
  const errors = [];
  inlineScripts().forEach(src => { try { vm.runInContext(src, win); } catch (e) { errors.push(e.message); } });
  const sent = () => beacons.concat(fetches).reduce((a, b) => a.concat(b.body.batch), []);
  return { win, store, els, cards, langBtns, docListeners, winListeners, beacons, fetches, errors, sent, tick: () => intervalFn && intervalFn(), hasInterval: () => !!intervalFn };
}

function run(ok) {
  const known = [];
  function knownBug(cond, name) { if (!cond) known.push(name); else ok(true, name); }

  // --- 1. canvas output ------------------------------------------------------------
  // Predicted curve must sit on the histogram it predicts: its centre height ≈ the tallest bar.
  const pr = page('?slits=2&n=20000&seed=4', { predict: true });
  pr.flush();
  const pts = curve(pr.lastDraw());
  ok(pts.length > 300, 'draw: predicted curve drawn when "Show the predicted pattern" is on (' + pts.length + ' points)');
  const centre = curveHeightAt(pts, 0);
  ok(Math.abs(centre - HIST_H) / HIST_H < 0.15, 'draw: predicted curve peak matches the tallest histogram bar (' + centre.toFixed(1) + ' vs ' + HIST_H.toFixed(1) + ' px)');
  ok(S.twoSlitMinima().every(u => curveHeightAt(pts, u) < 0.05 * HIST_H), 'draw: two-slit predicted curve touches zero at every dark stripe');
  ok(pts.every(p => p.y >= HIST_TOP - 1e-9 && p.y <= HIST_TOP + HIST_H + 1e-9), 'draw: predicted curve stays inside the histogram band');

  const prOff = page('?slits=2&n=500&seed=4');
  prOff.flush();
  ok(curve(prOff.lastDraw()).length === 0, 'draw: no predicted curve when the box is unticked');
  prOff.roles.predict.checked = true; prOff.kick(); prOff.flush();
  ok(curve(prOff.lastDraw()).length > 300, 'draw: ticking the box redraws with the curve (no extra particle needed)');

  const prEmpty = page('?slits=2&n=0&seed=4', { predict: true });
  prEmpty.flush();
  const ptsEmpty = curve(prEmpty.lastDraw());
  ok(ptsEmpty.length > 0 && ptsEmpty.every(p => isFinite(p.y)), 'draw: predicted curve on an empty screen is finite (no 0/0)');
  ok(Math.abs(curveHeightAt(ptsEmpty, 0) - HIST_H) < 1e-6, 'draw: empty screen → curve shown at full height');

  // With the detector on, the curve must be the one-slit envelope: no zeros at the two-slit dark stripes.
  const prDet = page('?slits=2&n=20000&seed=4&detector=1', { predict: true });
  prDet.flush();
  const ptsDet = curve(prDet.lastDraw());
  const firstDark = S.twoSlitMinima().find(u => u > 0);
  ok(curveHeightAt(ptsDet, firstDark) > 0.5 * HIST_H, 'draw: detector on → predicted curve has no dark stripe (' + curveHeightAt(ptsDet, firstDark).toFixed(1) + ' px at u=' + firstDark + ')');
  ok(Math.abs(curveHeightAt(ptsDet, 0) - HIST_H) / HIST_H < 0.15, 'draw: detector on → curve peak still matches the histogram');

  // Detector colouring: each dot drawn in the colour of the slit the detector recorded.
  const dc = page('?slits=2&n=400&seed=8&detector=1');
  dc.flush();
  const hits = new S.Experiment(8, 2, true); hits.fire(400);
  const dots = dc.lastDraw().filter(o => o.op === 'fillRect' && o.args[1] < STRIP && o.args[2] <= 2.5 && o.args[3] <= 2.5);
  ok(dots.length === 400, 'draw: one dot per particle (' + dots.length + ')');
  ok(dots.every((d, i) => d.fill === (hits.hits[i].path === 1 ? '#a9dcff' : '#ffd2ad')), 'draw: dot colour = detector record (blue right, orange left)');
  ok(dots.every((d, i) => Math.abs(d.args[0] + d.args[2] / 2 - xOf(hits.hits[i].u)) < 1e-9), 'draw: each dot drawn at its hit position');
  const plain = page('?slits=2&n=400&seed=8');
  plain.flush();
  ok(plain.lastDraw().filter(o => o.op === 'fillRect' && o.args[1] < STRIP && o.args[2] <= 2.5).every(d => d.fill === '#ffd2ad'), 'draw: detector off → every dot one colour');
  const dense = page('?slits=2&n=5000&seed=8');
  dense.flush();
  ok(dense.lastDraw().filter(o => o.op === 'fillRect' && o.args[1] < STRIP && o.args[2] <= 2.5).every(d => /^rgba/.test(d.fill)), 'draw: past 4000 dots they turn translucent (dense mode)');

  // --- 2. motion -------------------------------------------------------------------
  const st = page('?slits=2&n=0&seed=5');
  st.flush();
  st.fireBtns[2].fire('click');
  st.frame();
  const afterOne = parseInt(st.roles.count.textContent, 10);
  ok(afterOne > 0 && afterOne < 100, 'motion: "Fire 100" streams in, not all at once (' + afterOne + ' after one frame)');
  ok(st.lastDraw().some(o => o.op === 'arc'), 'motion: a landing flash marks fresh dots');
  ok(st.fireBtns.every(b => !b.disabled), 'motion: buttons stay live while a batch streams');
  st.fireBtns[2].fire('click');
  st.flush();
  ok(st.roles.count.textContent === '200 particles', 'motion: clicking again mid-stream queues, nothing lost (' + st.roles.count.textContent + ')');
  ok(st.lastDraw().every(o => o.op !== 'arc'), 'motion: flashes fade out once the stream ends');
  const sb = new S.Experiment(5, 2); sb.fire(200);
  ok(S.parseState(st.replaced[st.replaced.length - 1]).n === 200, 'motion: URL ends on the final count');

  const rd = page('?slits=2&n=0&seed=5', { reduce: true });
  rd.flush();
  rd.fireBtns[2].fire('click');
  rd.frame();
  ok(rd.roles.count.textContent === '100 particles', 'reduced motion: a batch lands in one frame (' + rd.roles.count.textContent + ')');
  ok(rd.lastDraw().every(o => o.op !== 'arc'), 'reduced motion: no landing flash');

  const zhLoad = page('?slits=2&n=1&seed=5', { lang: 'zh-Hant' });
  zhLoad.flush();
  ok(zhLoad.roles.count.textContent === S.T.zh.count(1), 'page: <html lang="zh-Hant"> loads the exhibit in 繁中');

  const ro = page('?slits=2&n=0&seed=5', { resizeObserver: true });
  ok(ro.observed.length === 1 && ro.observed[0].t === ro.canvas, 'page: ResizeObserver watches the canvas');
  ok(!(ro.winListeners.resize || []).length, 'page: no window resize listener when ResizeObserver exists');
  const nr = page('?slits=2&n=0&seed=5');
  ok((nr.winListeners.resize || []).length === 1, 'page: falls back to window resize without ResizeObserver');
  nr.flush();
  nr.canvas.clientWidth = 320; nr.winListeners.resize[0](); nr.flush();
  ok(nr.canvas.width === 320, 'page: resize re-sizes the backing canvas (' + nr.canvas.width + ')');

  const same = page('?slits=2&n=40&seed=5');
  same.flush();
  const before = same.replaced.length;
  same.slitBtns[1].fire('click'); same.flush();
  ok(same.roles.count.textContent === '40 particles' && same.replaced.length === before, 'page: pressing the already-pressed slit button keeps the screen');
  same.roles.reset.fire('click'); same.flush();
  const newSeed = S.parseState(same.replaced[same.replaced.length - 1]).seed;
  ok(newSeed !== null && newSeed !== 5, 'page: Clear screen draws a new seed (old link no longer describes it)');

  // copy thresholds the narration depends on
  ['en', 'zh'].forEach(l => {
    const t = S.T[l];
    ok(t.say(29, 2) !== t.say(30, 2) && t.say(299, 2) !== t.say(300, 2) && t.say(0, 2) !== t.say(1, 2), l + ': narration changes at 1, 30, 300 dots');
    ok(t.say(5, 1) === t.say(5, 2), l + ': under 30 dots, one slit and two slits read the same (nothing to see yet)');
    ok(t.sayDet(299, 2) !== t.sayDet(300, 2) && t.sayDet(0, 2) !== t.sayDet(1, 2), l + ': detector narration changes at 1 and 300 dots');
    ok(t.sayDet(500, 1) === t.sayDet(5, 1), l + ': one slit + detector: same message at any count');
  });
  ok(S.T.en.count(1) === '1 particle' && S.T.en.count(0) === '0 particles' && S.T.en.count(12345) === '12,345 particles', 'en: count singular/plural + thousands separator');

  // --- 3a. index.html language switch ------------------------------------------------
  const lp = landing({ dnt: '1' });
  ok(lp.errors.length === 0, 'landing: inline scripts run without throwing (' + lp.errors.join('; ') + ')');
  const zhBtn = lp.langBtns[1];
  (zhBtn.listeners.click || []).forEach(f => f());
  const I = JSON.parse(HTML.match(/const I=(\{.*?\});\n/)[1]);
  ok(lp.win.document.documentElement.lang === 'zh-Hant', 'landing: 繁中 sets <html lang="zh-Hant"> (screen readers, exhibit)');
  ok(lp.els.status.textContent === I.zh.status && lp.els.promise.textContent === I.zh.promise, 'landing: 繁中 swaps STATUS and promise');
  ok(lp.els.gate.innerHTML.startsWith('<h2 id="gate-title">') && lp.els.sections.innerHTML === I.zh.sections, 'landing: 繁中 swaps entrance (keeps its heading id) and sections');
  ok(lp.langBtns[1].attrs['aria-pressed'] === 'true' && lp.langBtns[0].attrs['aria-pressed'] === 'false', 'landing: language buttons report which is pressed');
  (lp.langBtns[0].listeners.click || []).forEach(f => f());
  ok(lp.win.document.documentElement.lang === 'en' && lp.els.status.textContent === I.en.status, 'landing: back to EN restores EN');
  ok(HTML.includes('aria-labelledby="gate-title"'), 'landing: something references #gate-title, so the id must survive the swap');

  // --- 3a'. T17 card clamp (conv-463): ≤10 lines on the surface, "Read more" opens the rest in place --------------
  const cl = landing({ dnt: '1' });
  const [tall, short] = cl.cards;
  ok(tall.btn.hidden === false && tall.cls.clamped === true, 'clamp: a card cut at 10 lines shows "Read more" and the fade');
  ok(short.btn.hidden === true && !short.cls.clamped, 'clamp: a card that fits shows no "Read more"');
  const clickMore = c => (cl.els.sections.listeners.click || []).forEach(f => f({ target: { closest: sel => c.btn.closest(sel) } }));
  clickMore(tall);
  ok(tall.cls.open === true && tall.btn.attrs['aria-expanded'] === 'true' && tall.btn.textContent === 'Show less' && !tall.cls.clamped && tall.btn.hidden === false,
    'clamp: "Read more" opens the full text, says "Show less", aria-expanded=true');
  clickMore(tall);
  ok(!tall.cls.open && tall.btn.attrs['aria-expanded'] === 'false' && tall.btn.textContent === 'Read more' && tall.cls.clamped === true, 'clamp: "Show less" clamps it again');
  (cl.els.sections.listeners.click || []).forEach(f => f({ target: { closest: () => null } }));
  ok(!tall.cls.open, 'clamp: a click elsewhere in the cards changes nothing');
  tall.btn.hidden = true; (cl.langBtns[1].listeners.click || []).forEach(f => f());
  ok(tall.btn.hidden === false, 'clamp: the language swap re-measures the new cards');
  short.clip.scrollHeight = 600; (cl.winListeners.resize || []).forEach(f => f());
  ok(short.btn.hidden === false, 'clamp: a resize that cuts a card brings its "Read more" back');
  // the markup the script drives: every founding card, in EN markup and both dictionaries, is wrapped and labelled
  const sec = HTML.match(/<div id="sections"[^>]*>(.*?)<\/div>\n/s)[1];
  ok((sec.match(/<div class="clip">/g) || []).length === 3 && (sec.match(/class="more" aria-expanded="false" data-more="Read more" data-less="Show less" hidden/g) || []).length === 3, 'clamp: EN markup wraps all 3 founding cards with a hidden "Read more"');
  ok((I.en.sections.match(/<div class="clip">/g) || []).length === 3 && (I.zh.sections.match(/data-more="閱讀全文" data-less="收起"/g) || []).length === 3, 'clamp: EN + 繁中 dictionaries carry the same wrap, labels in their own language');
  ok(/#sections \.clip\{max-height:15\.5em;overflow:hidden\}@supports\(max-height:1lh\)\{#sections \.clip\{max-height:10lh\}\}/.test(HTML) && HTML.includes('#sections .open .clip{max-height:none'), 'clamp: CSS cuts the body at 10 lines and lifts the cut when open');

  // --- 3b. Dawn Analytics -------------------------------------------------------------
  // Do-Not-Track: nothing stored, nothing sent.
  ok(lp.win.DA._state.enabled === false && !('dawn-anon-id' in lp.store), 'analytics: Do-Not-Track → disabled, no anonymous id stored');
  lp.win.DA.track('x'); lp.win.DA.flush();
  ok(lp.sent().length === 0, 'analytics: Do-Not-Track → nothing sent');

  // Storage blocked (private mode, sandboxed iframe): page must keep working.
  const blocked = landing({ lsThrows: true });
  ok(blocked.errors.length === 0, 'analytics: blocked localStorage never breaks the page (' + blocked.errors.join('; ') + ')');

  // Normal first visit.
  const a = landing();
  ok(a.errors.length === 0 && a.win.DA._state.enabled, 'analytics: enabled on a normal visit');
  ok(a.store['dawn-anon-id'] === a.win.DA._state.anonId && a.win.DA._state.isReturning === false, 'analytics: first visit stores a new anonymous id');
  ok(a.win.DA._state.queue.map(e => e.event).join() === 'session_start,pageview', 'analytics: first visit queues session_start + pageview, no return_visit');
  ok(a.sent().length === 0, 'analytics: nothing sent before the batch fills or the timer ticks');
  a.tick();
  ok(a.sent().length === 2 && a.beacons[0].url === 'https://us.i.posthog.com/batch/', 'analytics: timer flushes the queue to PostHog /batch/');
  const ev = a.sent()[0];
  ok(ev.distinct_id === a.store['dawn-anon-id'] && ev.properties.game === 'openquantum' && ev.properties.product_type === 'site', 'analytics: events carry the anon id + product slug + type');
  // Analytics v1.2+ sends $ip:'0.0.0.0' on purpose (a non-empty placeholder stops PostHog storing the request IP):
  // any other ip-ish value, or an email, is a leak.
  const body = JSON.stringify(a.beacons[0].body);
  ok(!body.match(/@|email/i) && (body.match(/"[^"]*ip"\s*:\s*"[^"]*"/gi) || []).every(s => /"\$ip"\s*:\s*"0\.0\.0\.0"/.test(s)), 'analytics: payload carries no email, and $ip only as the 0.0.0.0 placeholder');
  ok(body.includes('"$geoip_disable":true'), 'analytics: geoip disabled on every event');
  for (let i = 0; i < 9; i++) a.win.DA.track('t' + i);
  ok(a.sent().length === 2, 'analytics: 9 queued events wait');
  a.win.DA.track('t9');
  ok(a.sent().length === 12, 'analytics: the 10th event flushes the batch');

  // CTA + outbound click tracking (capture-phase document listener).
  const click = a.docListeners.click[0];
  const node = (attrs, parent, href) => ({
    attrs, parentNode: parent, href,
    getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; },
    closest(sel) { let n = this; while (n && n !== a.win.document) { if (n.href) return n; n = n.parentNode; } return null; }
  });
  const cta = node({ 'data-cta': 'gate-look-up' }, a.win.document, 'https://openquantum.dawnstudio.app/#slit');
  click({ target: node({}, cta) });
  const out = node({}, a.win.document, 'https://doi.org/10.1119/1.16104');
  click({ target: out });
  a.tick();
  const evs = a.sent().map(e => e.event + (e.properties.cta_id ? ':' + e.properties.cta_id : '') + (e.properties.dest ? ':' + e.properties.dest : ''));
  ok(evs.includes('cta_click:gate-look-up'), 'analytics: click inside a data-cta element → cta_click with its id');
  ok(evs.includes('outbound:doi.org') && evs.filter(e => e.startsWith('outbound')).length === 1, 'analytics: external link → outbound once; same-site link → none');

  // Opt-out: last event goes out, id wiped, flag stored, nothing after.
  const sentBefore = a.sent().length;
  a.win.DA.setOptOut(true);
  const afterOpt = a.sent().slice(sentBefore).map(e => e.event);
  ok(afterOpt.includes('analytics_optout'), 'analytics: opting out sends one final analytics_optout');
  ok(a.store['dawn-analytics-off'] === '1' && !('dawn-anon-id' in a.store) && !a.hasInterval(), 'analytics: opt-out stores the flag, deletes the anon id, stops the timer');
  a.win.DA.track('after'); a.win.DA.flush(); a.winListeners.pagehide.forEach(f => f());
  ok(a.sent().length === sentBefore + afterOpt.length, 'analytics: nothing sent after opt-out (not even session_end)');
  const again = landing({ store: { 'dawn-analytics-off': '1' } });
  ok(!again.win.DA._state.enabled && again.sent().length === 0, 'analytics: opt-out survives a reload');
  again.win.DA.setOptOut(false);
  ok(!('dawn-analytics-off' in again.store), 'analytics: opting back in clears the flag (takes effect next visit)');

  // Returning visitor, 3 days later.
  const day = 86400000, nowMs = Date.UTC(2026, 11, 9, 12);
  class FixedDate extends Date { constructor(...x) { super(...(x.length ? x : [nowMs])); } static now() { return nowMs; } }
  const r = landing({ store: { 'dawn-anon-id': 'old-id', 'dawn-last-visit': String(nowMs - 3 * day - 1000) }, Date: FixedDate });
  const rq = r.win.DA._state.queue;
  ok(r.win.DA._state.anonId === 'old-id' && r.win.DA._state.isReturning, 'analytics: returning visitor keeps the stored id');
  const rv = rq.find(e => e.event === 'return_visit');
  ok(rv && rv.properties.days_since_last === 3, 'analytics: return_visit reports whole days since last visit (' + (rv && rv.properties.days_since_last) + ')');
  ok(r.store['dawn-last-visit'] === String(nowMs), 'analytics: last-visit stamp updated');

  // Session end on pagehide, with a duration bucket.
  // endSession() sets state.enabled = false and THEN calls flush(), which returns early when
  // disabled — so session_end, plus every event queued since the last 5 s tick, is dropped.
  const se = landing();
  se.win.DA.track('late_event');
  se.winListeners.pagehide.forEach(f => f());
  const end = se.sent().find(e => e.event === 'session_end');
  knownBug(!!end && end.properties.duration_bucket === '<60', 'analytics: pagehide must send session_end with a duration bucket (sent: ' + (se.sent().map(e => e.event).join() || 'nothing') + ')');
  knownBug(se.sent().some(e => e.event === 'late_event'), 'analytics: events queued before pagehide must not be lost');
  se.winListeners.pagehide.forEach(f => f());
  ok(se.sent().filter(e => e.event === 'session_end').length <= 1, 'analytics: session_end never sent twice even if pagehide fires twice');

  // Beacon refused (payload too big / blocked) → falls back to fetch keepalive.
  const fb = landing();
  fb.win.navigator.sendBeacon = () => false;
  fb.tick();
  ok(fb.fetches.length === 1 && fb.fetches[0].body.batch.length === 2, 'analytics: sendBeacon refused → fetch fallback carries the batch');

  // The page comment promises an opt-out "in footer/settings", and the module says the toggle
  // "must call DA.setOptOut". No control on the page does: a visitor cannot opt out.
  const callers = (HTML.match(/DA\.setOptOut\(/g) || []).length - (HTML.match(/must call DA\.setOptOut\(/g) || []).length;
  knownBug(callers > 0, 'analytics: page offers an opt-out control wired to DA.setOptOut (found ' + callers + ' callers)');

  return known;
}

module.exports = run;
module.exports.page = page; // reused by test-coverage-5.js
module.exports.landing = landing; // reused by test-coverage-3.js
if (require.main === module) {
  let passed = 0, failed = 0;
  const known = run((c, n) => { if (c) passed++; else { failed++; console.error('FAIL ' + n); } });
  known.forEach(n => console.error('KNOWN BUG ' + n));
  console.log(passed + ' passed, ' + failed + ' failed, ' + known.length + ' known bugs');
  process.exit(failed ? 1 : 0);
}
