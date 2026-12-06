/* OpenQuantum exhibit № 1 — the double slit, one particle at a time.
 * Rules (from the founding brief; test.js fails if any breaks):
 *  - Each particle lands as ONE dot. The stripes appear only as dots pile up.
 *  - Where a dot lands is drawn at random from the pattern standard quantum mechanics
 *    predicts (Fraunhofer: two-slit fringes inside a one-slit envelope). This is a
 *    simulation of that prediction, labelled as such — not a live experiment.
 *  - One slit open → no stripes, just one broad hump.
 *  - URL = state: ?slits=1|2&n=<particles>&seed=<int> rebuilds the exact same screen.
 * Plain script, no build, no dependencies. Exposes window.OpenQuantumSlit and module.exports.
 */
(function (root) {
  'use strict';

  var MAX_N = 20000;
  // Screen coordinate u runs -1..1. First zero of the one-slit envelope at |u| = ENV_ZERO.
  // Slit separation / slit width = RATIO, so RATIO fringes sit inside each envelope half-lobe.
  var ENV_ZERO = 0.8;
  var RATIO = 4;

  // Relative intensity at screen position u (0..1, peak 1 at u = 0).
  function intensity(u, slits) {
    var beta = Math.PI * u / ENV_ZERO;
    var env = beta === 0 ? 1 : Math.pow(Math.sin(beta) / beta, 2);
    if (slits === 1) return env;
    var c = Math.cos(RATIO * beta);
    return env * c * c;
  }

  // Positions of the dark stripes (zeros) for two slits inside |u| <= 1.
  function twoSlitMinima() {
    var out = [];
    for (var k = 0; ; k++) {
      var u = (k + 0.5) * ENV_ZERO / RATIO;
      if (u > 1) break;
      out.push(u, -u);
    }
    return out.sort(function (a, b) { return a - b; });
  }

  // mulberry32: small seeded PRNG, so a seed reproduces the same screen everywhere.
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // One particle: rejection-sample u from intensity; v (0..1) is where along the slit's
  // length it lands (uniform — the slits are long, so nothing interesting happens that way).
  function fire(next, slits) {
    for (;;) {
      var u = next() * 2 - 1;
      if (next() <= intensity(u, slits)) return { u: u, v: next() };
    }
  }

  // An experiment: a seeded stream of hits. hits(n) is deterministic for (seed, slits).
  function Experiment(seed, slits) {
    this.seed = seed >>> 0;
    this.slits = slits === 1 ? 1 : 2;
    this.next = rng(this.seed ^ (this.slits === 1 ? 0x9E3779B9 : 0));
    this.hits = [];
  }
  Experiment.prototype.fire = function (k) {
    var added = [];
    for (var i = 0; i < k && this.hits.length < MAX_N; i++) {
      var h = fire(this.next, this.slits);
      this.hits.push(h); added.push(h);
    }
    return added;
  };

  function histogram(hits, bins) {
    var h = new Array(bins);
    for (var i = 0; i < bins; i++) h[i] = 0;
    for (var j = 0; j < hits.length; j++) {
      var b = Math.floor((hits[j].u + 1) / 2 * bins);
      h[Math.min(bins - 1, Math.max(0, b))]++;
    }
    return h;
  }

  // URL state. Anything malformed falls back to a fresh two-slit screen; never throws.
  function parseState(search) {
    var p = {};
    String(search || '').replace(/^\?/, '').split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i));
      p[k] = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1));
    });
    var slits = p.slits === '1' ? 1 : 2;
    var n = /^\d{1,6}$/.test(p.n || '') ? Math.min(MAX_N, parseInt(p.n, 10)) : 0;
    var seed = /^\d{1,10}$/.test(p.seed || '') && parseInt(p.seed, 10) <= 4294967295 ? parseInt(p.seed, 10) : null;
    return { slits: slits, n: seed === null ? 0 : n, seed: seed };
  }

  function stateQuery(s) {
    return '?slits=' + s.slits + '&n=' + s.n + '&seed=' + s.seed;
  }

  var T = {
    en: {
      title: 'Exhibit № 1 — the double slit',
      lede: 'Fire one particle at a time at a wall with two narrow slits. Each one lands as a single dot. Keep going and watch what the dots do together.',
      fire1: 'Fire one', fire10: 'Fire 10', fire100: 'Fire 100', reset: 'Clear screen',
      slits1: 'One slit', slits2: 'Two slits', slitsLabel: 'Slits open',
      predict: 'Show the predicted pattern',
      count: function (n) { return n === 1 ? '1 particle' : n.toLocaleString('en') + ' particles'; },
      hint: 'Tap the screen to fire one.',
      canvas: 'Detector screen. Each dot is where one particle landed.',
      say: function (n, s) {
        if (n === 0) return 'Screen is empty. Fire a particle.';
        if (n < 30) return 'Dots look random. No single dot shows a pattern.';
        if (s === 1) return 'One slit: one broad hump. No stripes.';
        if (n < 300) return 'Look again: some places are filling, some are staying empty.';
        return 'Stripes. Each particle came alone, yet together they draw an interference pattern.';
      },
      expTag: 'Experiment shows',
      exp: 'Done for real with single electrons, one at a time: dots first, stripes later. Tonomura et al., 1989, <a href="https://doi.org/10.1119/1.16104" rel="noopener">American Journal of Physics 57, 117</a>. Since then also with photons, atoms and molecules.',
      simTag: 'This page',
      sim: 'A simulation, not a live experiment. Each dot is drawn at random from the pattern quantum mechanics predicts. Close one slit and the stripes vanish: two slits is not two one-slit humps added together.',
      intTag: 'Interpretation',
      int: 'Why one particle “knows” about both slits is where interpretations differ: Copenhagen, many-worlds, pilot-wave. They all predict these same dots. None is shown here as fact.'
    },
    zh: {
      title: '展品 № 1 — 雙縫實驗',
      lede: '向一道開了兩條窄縫的牆，每次只發射一粒粒子。每粒只會落成一點。繼續發射，看看所有點加起來會怎樣。',
      fire1: '發射一粒', fire10: '發射 10 粒', fire100: '發射 100 粒', reset: '清空螢幕',
      slits1: '單縫', slits2: '雙縫', slitsLabel: '打開的縫',
      predict: '顯示理論預測圖案',
      count: function (n) { return n.toLocaleString('en') + ' 粒粒子'; },
      hint: '輕觸螢幕即可發射一粒。',
      canvas: '偵測螢幕。每一點是一粒粒子落下的位置。',
      say: function (n, s) {
        if (n === 0) return '螢幕仍是空的。發射一粒吧。';
        if (n < 30) return '點看似隨機。單獨一點看不出任何圖案。';
        if (s === 1) return '單縫：只有一個寬闊的峰，沒有條紋。';
        if (n < 300) return '再看：有些位置愈來愈密，有些始終空白。';
        return '條紋出現了。每粒粒子都是單獨飛來，合起來卻畫出干涉圖案。';
      },
      expTag: '實驗顯示',
      exp: '真實實驗以單個電子逐一發射：先是點，後見條紋。Tonomura 等，1989，<a href="https://doi.org/10.1119/1.16104" rel="noopener">American Journal of Physics 57, 117</a>。其後光子、原子、分子亦已做到。',
      simTag: '本頁',
      sim: '此為模擬，並非真實實驗。每一點按量子力學預測的圖案隨機抽出。關上一條縫，條紋即消失：雙縫並不等於兩個單縫的峰相加。',
      intTag: '詮釋',
      int: '一粒粒子為何「知道」兩條縫，各派詮釋說法不同：哥本哈根、多世界、導波。它們預測的點完全一樣。本頁不把任何一派當作事實。'
    }
  };

  var api = {
    MAX_N: MAX_N, ENV_ZERO: ENV_ZERO, RATIO: RATIO,
    intensity: intensity, twoSlitMinima: twoSlitMinima, rng: rng, fire: fire,
    Experiment: Experiment, histogram: histogram,
    parseState: parseState, stateQuery: stateQuery, T: T
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OpenQuantumSlit = api;

  // ---------------------------------------------------------------- page wiring
  if (typeof document === 'undefined') return;
  var box = document.getElementById('slit');
  if (!box) return;

  var canvas = box.querySelector('canvas');
  var ctx = canvas.getContext('2d');
  var countEl = box.querySelector('[data-role=count]');
  var sayEl = box.querySelector('[data-role=say]');
  var predictEl = box.querySelector('[data-role=predict]');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lang = (document.documentElement.lang || 'en').indexOf('zh') === 0 ? 'zh' : 'en';

  var st = parseState(location.search);
  if (st.seed === null) st.seed = Math.floor(Math.random() * 4294967296);
  var exp = new Experiment(st.seed, st.slits);
  exp.fire(st.n);
  var fresh = []; // { hit, t0 } for the landing flash
  var queue = 0, raf = 0, urlTimer = 0;

  function syncUrl() {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(function () {
      var q = stateQuery({ slits: exp.slits, n: exp.hits.length, seed: exp.seed });
      try { history.replaceState(null, '', q + location.hash); } catch (e) {}
    }, 250);
  }

  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: w, h: h };
  }

  function draw(now) {
    var s = size(), w = s.w, h = s.h;
    var stripH = h * 0.62, histTop = stripH + 10, histH = h - histTop - 4;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#060607';
    ctx.fillRect(0, 0, w, stripH);
    var r = Math.max(1, Math.min(2, w / 320));
    var n = exp.hits.length;
    ctx.fillStyle = n > 4000 ? 'rgba(255,190,140,.55)' : '#ffd2ad';
    for (var i = 0; i < n; i++) {
      var p = exp.hits[i];
      ctx.fillRect((p.u + 1) / 2 * w - r / 2, 4 + p.v * (stripH - 8) - r / 2, r, r);
    }
    // landing flash: the one authored moment
    var keep = [];
    for (var j = 0; j < fresh.length; j++) {
      var age = (now - fresh[j].t0) / 420;
      if (age >= 1) continue;
      keep.push(fresh[j]);
      var fx = (fresh[j].hit.u + 1) / 2 * w, fy = 4 + fresh[j].hit.v * (stripH - 8);
      var k = 1 - Math.pow(age, 0.5);
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,138,61,' + (0.85 * k).toFixed(3) + ')';
      ctx.arc(fx, fy, 2 + 7 * (1 - k), 0, Math.PI * 2);
      ctx.fill();
    }
    fresh = keep;
    // histogram: how many landed in each column
    var bins = Math.max(40, Math.min(120, Math.round(w / 5)));
    var hist = histogram(exp.hits, bins), max = 0;
    for (var b = 0; b < bins; b++) if (hist[b] > max) max = hist[b];
    var bw = w / bins;
    ctx.fillStyle = '#ff8a3d';
    if (max > 0) for (b = 0; b < bins; b++) {
      var bh = hist[b] / max * histH;
      ctx.fillRect(b * bw + 0.5, histTop + histH - bh, Math.max(1, bw - 1), bh);
    }
    ctx.fillStyle = '#26262b';
    ctx.fillRect(0, histTop + histH, w, 1);
    if (predictEl.checked) {
      // scale prediction to the histogram's expected peak
      var peak = max > 0 ? (n / bins) / meanIntensity(exp.slits) / max * histH : histH;
      ctx.strokeStyle = '#7fc8ff'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (var x = 0; x <= w; x += 2) {
        var y = histTop + histH - Math.min(histH, intensity(x / w * 2 - 1, exp.slits) * peak);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (queue > 0 || fresh.length) raf = requestAnimationFrame(step); else raf = 0;
  }

  var meanCache = {};
  function meanIntensity(s) {
    if (meanCache[s]) return meanCache[s];
    var sum = 0, N = 2000;
    for (var i = 0; i < N; i++) sum += intensity(-1 + (i + 0.5) * 2 / N, s);
    return (meanCache[s] = sum / N);
  }

  var lastStep = 0;
  function step(now) {
    if (queue > 0) {
      // stream: ~60 particles a second, faster for big batches
      var per = queue > 50 ? 4 : 1;
      if (reduce) per = queue;
      if (now - lastStep > (queue > 50 ? 0 : 60) || reduce) {
        var added = exp.fire(Math.min(per, queue));
        queue -= Math.min(per, queue);
        if (!reduce) added.forEach(function (h) { fresh.push({ hit: h, t0: now }); });
        lastStep = now;
        texts();
        syncUrl();
      }
    }
    draw(now);
  }

  function kick() { if (!raf) raf = requestAnimationFrame(step); }
  function shoot(k) {
    if (exp.hits.length + queue >= MAX_N) return;
    queue += k;
    kick();
  }

  function texts() {
    var t = T[lang], n = exp.hits.length;
    box.querySelectorAll('[data-t]').forEach(function (el) {
      var v = t[el.getAttribute('data-t')];
      if (typeof v === 'string') el.innerHTML = v;
    });
    countEl.textContent = t.count(n);
    sayEl.textContent = t.say(n, exp.slits);
    canvas.setAttribute('aria-label', t.canvas + ' ' + t.count(n) + '.');
    box.querySelectorAll('[data-slits]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(+b.getAttribute('data-slits') === exp.slits));
    });
    var full = n + queue >= MAX_N;
    box.querySelectorAll('[data-fire]').forEach(function (b) { b.disabled = full; });
  }

  box.querySelectorAll('[data-fire]').forEach(function (b) {
    b.addEventListener('click', function () { shoot(+b.getAttribute('data-fire')); });
  });
  canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); shoot(1); });
  box.querySelectorAll('[data-slits]').forEach(function (b) {
    b.addEventListener('click', function () {
      var s = +b.getAttribute('data-slits');
      if (s === exp.slits) return;
      queue = 0; fresh = [];
      exp = new Experiment(exp.seed, s);
      texts(); syncUrl(); kick();
    });
  });
  box.querySelector('[data-role=reset]').addEventListener('click', function () {
    queue = 0; fresh = [];
    exp = new Experiment(Math.floor(Math.random() * 4294967296), exp.slits);
    texts(); syncUrl(); kick();
  });
  predictEl.addEventListener('change', kick);
  document.querySelectorAll('[data-lang]').forEach(function (b) {
    b.addEventListener('click', function () { lang = b.getAttribute('data-lang') === 'zh' ? 'zh' : 'en'; texts(); });
  });
  if (window.ResizeObserver) new ResizeObserver(kick).observe(canvas);
  else window.addEventListener('resize', kick);

  texts();
  if (st.n === 0) syncUrl();
  kick();
})(typeof window !== 'undefined' ? window : this);
