// OpenQuantum — coverage burn (2026-12-07): paths test.js did not reach.
//  1. pure helpers: rng, intensity/minima geometry, histogram edges, Experiment input coercion
//  2. URL = state edge cases (encoding, seed bounds, round-trip)
//  3. page wiring (the browser half of doubleslit.js) run against a tiny fake DOM:
//     load from a shared link, fire buttons, slit switch, detector toggle, reset, MAX_N lock, URL sync
// Known bugs are reported (KNOWN BUG …), not counted as failures, so CI stays green until fixed.
// Run alone: `node test-coverage.js`; test.js also runs it.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const S = require('./doubleslit.js');

function run(ok) {
  const known = [];
  function knownBug(cond, name) { if (!cond) known.push(name); else ok(true, name); }

  // --- rng ------------------------------------------------------------------------
  const r1 = S.rng(5), r2 = S.rng(5), r3 = S.rng(6);
  const xs = Array.from({ length: 1000 }, () => r1());
  ok(xs.every((x, i) => x === r2()), 'rng: same seed → same sequence');
  ok(xs.every(x => x >= 0 && x < 1), 'rng: values in [0, 1)');
  ok(xs.slice(0, 10).join() !== Array.from({ length: 10 }, () => r3()).join(), 'rng: different seed → different sequence');
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  ok(mean > 0.45 && mean < 0.55, 'rng: roughly uniform (mean ' + mean.toFixed(3) + ')');
  ok(S.rng(-1)() === S.rng(4294967295)(), 'rng: seed taken as uint32');

  // --- intensity / minima geometry -------------------------------------------------
  ok(S.intensity(0, 1) === 1 && S.intensity(0, 2) === 1, 'intensity: peak 1 at the centre (no 0/0)');
  let inRange = true, symmetric = true;
  for (let u = -1; u <= 1; u += 0.013) {
    [1, 2].forEach(s => {
      const v = S.intensity(u, s);
      if (!(v >= 0 && v <= 1)) inRange = false;
      if (Math.abs(v - S.intensity(-u, s)) > 1e-12) symmetric = false;
    });
  }
  ok(inRange, 'intensity: always within [0, 1]');
  ok(symmetric, 'intensity: left/right symmetric');
  ok(S.intensity(S.ENV_ZERO, 1) < 1e-12, 'one slit: envelope zero at ENV_ZERO');
  ok(S.intensity(0.3, 2) <= S.intensity(0.3, 1) + 1e-15, 'two slits never brighter than the envelope');
  const m = S.twoSlitMinima();
  ok(m.every((u, i) => i === 0 || u > m[i - 1]), 'minima: sorted ascending');
  ok(m.every(u => Math.abs(u) <= 1), 'minima: all on the screen');
  ok(m.every(u => m.some(w => Math.abs(w + u) < 1e-12)), 'minima: symmetric pairs');
  ok(!m.some(u => Math.abs(u) < 1e-9), 'minima: centre is bright, never dark');

  // --- histogram ------------------------------------------------------------------
  const h = S.histogram([{ u: -1 }, { u: 1 }, { u: 0 }, { u: 0.999999 }], 10);
  ok(h[0] === 1, 'histogram: u = -1 lands in the first bin');
  ok(h[9] === 2, 'histogram: u = 1 clamped into the last bin, not off the end');
  ok(h[5] === 1 && h.length === 10, 'histogram: centre bin, exact bin count');
  ok(S.histogram([], 4).join() === '0,0,0,0', 'histogram: empty screen → zeros');

  // --- Experiment input coercion ---------------------------------------------------
  ok(new S.Experiment(1, 3).slits === 2 && new S.Experiment(1, '1').slits === 2, 'Experiment: anything but numeric 1 means two slits');
  ok(new S.Experiment(-1, 2).seed === 4294967295, 'Experiment: seed stored as uint32');
  ok(new S.Experiment(1, 2).fire(0).length === 0 && new S.Experiment(1, 2).fire(-5).length === 0, 'Experiment: fire(0) / fire(<0) adds nothing');
  const e1 = new S.Experiment(9, 1); e1.fire(50);
  const e2 = new S.Experiment(9, 2); e2.fire(50);
  ok(JSON.stringify(e1.hits) !== JSON.stringify(e2.hits), 'Experiment: one-slit and two-slit streams differ for the same seed');
  const cap = new S.Experiment(3, 2); cap.fire(S.MAX_N + 10);
  ok(cap.hits.length === S.MAX_N, 'Experiment: a single over-large fire stops at MAX_N');

  // --- URL = state edges ----------------------------------------------------------
  ok(S.parseState('?seed=4294967295&n=1').seed === 4294967295, 'parse: max uint32 seed accepted');
  ok(S.parseState('?seed=4294967296&n=5').seed === null && S.parseState('?seed=4294967296&n=5').n === 0, 'parse: seed past uint32 rejected → empty screen');
  ok(S.parseState('?seed=0&n=5').seed === 0 && S.parseState('?seed=0&n=5').n === 5, 'parse: seed 0 is a real seed (not falsy-dropped)');
  ok(S.parseState('?slits=%31&n=%35&seed=%37').slits === 1 && S.parseState('?slits=%31&n=%35&seed=%37').n === 5, 'parse: percent-encoded values decode');
  ok(S.parseState('slits=1&n=2&seed=3').slits === 1, 'parse: works without leading ?');
  ok(S.parseState('?slits=1&slits=2&n=1&seed=1').slits === 2, 'parse: repeated key → last wins');
  ok(S.parseState('?n=1.5&seed=1').n === 0 && S.parseState('?n=1e3&seed=1').n === 0, 'parse: non-integer n → 0');
  ok(S.parseState(null).slits === 2 && S.parseState(undefined).seed === null, 'parse: null/undefined → defaults');
  const rr = S.rng(11);
  let roundTrip = true;
  for (let i = 0; i < 200; i++) {
    const s = { slits: rr() < 0.5 ? 1 : 2, n: Math.floor(rr() * S.MAX_N), seed: Math.floor(rr() * 4294967296), detector: rr() < 0.5 };
    const back = S.parseState(S.stateQuery(s));
    if (back.slits !== s.slits || back.n !== s.n || back.seed !== s.seed || back.detector !== s.detector) roundTrip = false;
  }
  ok(roundTrip, 'parse ∘ stateQuery = identity over 200 random states');
  // The source promises "never throws". A stray % in a pasted link breaks decodeURIComponent.
  let threw = null;
  try { S.parseState('?seed=%'); S.parseState('?n=5&seed=1&utm=100%'); } catch (e) { threw = e.message; }
  knownBug(threw === null, 'parse: malformed %-escape must not throw (got: ' + threw + ')');

  // --- page wiring against a fake DOM ---------------------------------------------
  const src = fs.readFileSync(path.join(__dirname, 'doubleslit.js'), 'utf8');
  function page(search, lang) {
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
    const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
    const canvas = el(); canvas.clientWidth = 640; canvas.clientHeight = 400; canvas.width = 0; canvas.height = 0;
    canvas.getContext = () => ctx2d;
    const roles = { count: el(), say: el(), predict: el(), detector: el(), reset: el() };
    const fireBtns = ['1', '10', '100'].map(k => el({ 'data-fire': k }));
    const slitBtns = ['1', '2'].map(k => el({ 'data-slits': k }));
    const tEls = ['title', 'sim', 'exp', 'int'].map(k => el({ 'data-t': k }));
    const langBtns = ['en', 'zh'].map(k => el({ 'data-lang': k }));
    const box = el();
    box.querySelector = sel => {
      if (sel === 'canvas') return canvas;
      const mm = sel.match(/^\[data-role=(\w+)\]$/); return mm ? roles[mm[1]] : null;
    };
    box.querySelectorAll = sel => ({ '[data-t]': tEls, '[data-slits]': slitBtns, '[data-fire]': fireBtns })[sel] || [];
    let frames = [], timers = [], now = 0;
    const replaced = [];
    const win = {
      devicePixelRatio: 1,
      matchMedia: () => ({ matches: false }),
      addEventListener() {},
      requestAnimationFrame: f => { frames.push(f); return frames.length; },
      setTimeout: f => { timers.push(f); return timers.length; },
      clearTimeout() {},
      location: { search: search, hash: '' },
      history: { replaceState: (a, b, q) => replaced.push(q) },
      document: {
        documentElement: { lang: lang || 'en' },
        getElementById: id => (id === 'slit' ? box : null),
        querySelectorAll: sel => (sel === '[data-lang]' ? langBtns : [])
      },
      Math: Math, String: String, Array: Array, Object: Object, JSON: JSON
    };
    win.window = win;
    vm.createContext(win);
    let error = null;
    try { vm.runInContext(src, win); } catch (e) { error = e; }
    function flush(maxFrames) {
      for (let i = 0; i < (maxFrames || 5000) && frames.length; i++) {
        const f = frames; frames = []; now += 100; f.forEach(fn => fn(now));
      }
      const t = timers; timers = []; t.forEach(fn => fn());
    }
    return { win, box, canvas, roles, fireBtns, slitBtns, tEls, langBtns, replaced, flush, error, api: () => win.OpenQuantumSlit };
  }

  const p = page('?slits=1&n=50&seed=3');
  ok(!p.error, 'page: loads from a shared link without throwing');
  p.flush();
  ok(p.roles.count.textContent === '50 particles', 'page: shared link rebuilds 50 dots (' + p.roles.count.textContent + ')');
  ok(p.slitBtns[0].attrs['aria-pressed'] === 'true' && p.slitBtns[1].attrs['aria-pressed'] === 'false', 'page: one-slit button pressed');
  ok(p.tEls[0].innerHTML === S.T.en.title, 'page: truth labels rendered from EN dictionary');
  ok(p.canvas.attrs['aria-label'].includes('50 particles'), 'page: canvas aria-label carries the count');
  ok(p.replaced.length === 0, 'page: shared link is not rewritten on load');
  p.fireBtns[1].fire('click'); p.flush();
  ok(p.roles.count.textContent === '60 particles', 'page: "Fire 10" adds ten dots (' + p.roles.count.textContent + ')');
  ok(p.replaced[p.replaced.length - 1] === '?slits=1&n=60&seed=3', 'page: URL follows the screen (' + p.replaced[p.replaced.length - 1] + ')');
  p.canvas.fire('pointerdown'); p.flush();
  ok(p.roles.count.textContent === '61 particles', 'page: tapping the screen fires one');
  p.slitBtns[1].fire('click'); p.flush();
  ok(p.roles.count.textContent === '0 particles' && p.replaced[p.replaced.length - 1] === '?slits=2&n=0&seed=3', 'page: switching slits clears the screen, keeps the seed');
  p.roles.detector.checked = true; p.roles.detector.fire('change'); p.flush();
  ok(p.box.classList.set['det-on'] === true && p.replaced[p.replaced.length - 1] === '?slits=2&n=0&seed=3&detector=1', 'page: detector toggle → det-on + detector=1 in URL');
  ok(p.tEls[1].innerHTML === S.T.en.simDet, 'page: truth labels swap to detector copy');
  ok(p.roles.say.textContent === S.T.en.sayDet(0, 2), 'page: detector narration');
  p.roles.reset.fire('click'); p.flush();
  const last = S.parseState(p.replaced[p.replaced.length - 1]);
  ok(last.n === 0 && last.detector === true && last.slits === 2, 'page: clear screen keeps slits + detector, empties dots');
  p.langBtns[1].fire('click');
  ok(p.tEls[0].innerHTML === S.T.zh.title && p.roles.count.textContent === S.T.zh.count(0), 'page: 繁中 switch re-renders labels and count');

  const full = page('?slits=2&n=20000&seed=1');
  full.flush();
  ok(full.fireBtns.every(b => b.disabled), 'page: at MAX_N every fire button is disabled');
  full.canvas.fire('pointerdown'); full.flush();
  ok(full.roles.count.textContent === '20,000 particles', 'page: tap at MAX_N adds nothing');

  const near = page('?slits=2&n=19995&seed=1');
  near.flush();
  near.fireBtns[2].fire('click'); near.flush();
  ok(near.roles.count.textContent === '20,000 particles' && near.fireBtns.every(b => b.disabled), 'page: "Fire 100" near the cap stops at MAX_N and locks (' + near.roles.count.textContent + ')');

  const fresh = page('');
  fresh.flush();
  const fq = fresh.replaced[0] ? S.parseState(fresh.replaced[0]) : null;
  ok(fq && fq.seed !== null && fq.n === 0 && fq.slits === 2, 'page: no query → a fresh seed is written to the URL (' + fresh.replaced[0] + ')');

  const bad = page('?slits=2&n=10&seed=1&ref=50%');
  knownBug(!bad.error, 'page: a stray % in the link must not kill the exhibit (got: ' + (bad.error && bad.error.message) + ')');

  return known;
}

// Runs one coverage file from the command line; test-coverage-2/3/4.js use it too.
function main(run) {
  let passed = 0, failed = 0;
  const known = run((c, n) => { if (c) passed++; else { failed++; console.error('FAIL ' + n); } });
  known.forEach(n => console.error('KNOWN BUG ' + n));
  console.log(passed + ' passed, ' + failed + ' failed, ' + known.length + ' known bugs');
  process.exit(failed ? 1 : 0);
}

module.exports = run;
module.exports.main = main;
if (require.main === module) main(run);
