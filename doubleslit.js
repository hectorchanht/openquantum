/* OpenQuantum exhibit № 1 — the double slit, one particle at a time.
 * Rules (from the founding brief; test.js fails if any breaks):
 *  - Each particle lands as ONE dot. The stripes appear only as dots pile up.
 *  - Where a dot lands is drawn at random from the pattern standard quantum mechanics
 *    predicts (Fraunhofer: two-slit fringes inside a one-slit envelope). This is a
 *    simulation of that prediction, labelled as such — not a live experiment.
 *  - One slit open → no stripes, just one broad hump.
 *  - URL = state: ?slits=1|2&n=<particles>&seed=<int>[&detector=1] rebuilds the exact same screen.
 *  - Exhibit № 2 (the moon question): a which-path detector. On → a photon bounces off each
 *    particle at the slits and records left/right. That interaction alone erases the stripes:
 *    the pattern becomes two one-slit humps added (|ψL|² + |ψR|²), never zero at the dark stripes.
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

  // What the screen shows. With the which-path detector on, the path is recorded, the two
  // amplitudes no longer interfere, and the screen gets |ψL|² + |ψR|². In the far field both
  // one-slit humps are the same shape, so the sum, normalised, is the one-slit envelope.
  function pattern(u, slits, detector) {
    return intensity(u, detector ? 1 : slits);
  }

  // One particle: rejection-sample u from the pattern; v (0..1) is where along the slit's
  // length it lands (uniform — the slits are long, so nothing interesting happens that way).
  // With the detector on, the hit also carries the detector's record: path 0 = left, 1 = right.
  function fire(next, slits, detector) {
    var path = detector ? (slits === 2 && next() < 0.5 ? 1 : 0) : -1;
    for (;;) {
      var u = next() * 2 - 1;
      if (next() <= pattern(u, slits, detector)) {
        var h = { u: u, v: next() };
        if (detector) h.path = path;
        return h;
      }
    }
  }

  // An experiment: a seeded stream of hits. hits(n) is deterministic for (seed, slits, detector).
  // Detector off keeps exhibit № 1's exact stream, so its old shared links still rebuild.
  function Experiment(seed, slits, detector) {
    this.seed = seed >>> 0;
    this.slits = slits === 1 ? 1 : 2;
    this.detector = !!detector;
    this.next = rng(this.seed ^ (this.slits === 1 ? 0x9E3779B9 : 0) ^ (this.detector ? 0x85EBCA6B : 0));
    this.hits = [];
  }
  Experiment.prototype.fire = function (k) {
    var added = [];
    for (var i = 0; i < k && this.hits.length < MAX_N; i++) {
      var h = fire(this.next, this.slits, this.detector);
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
    return { slits: slits, n: seed === null ? 0 : n, seed: seed, detector: p.detector === '1' };
  }

  function stateQuery(s) {
    return '?slits=' + s.slits + '&n=' + s.n + '&seed=' + s.seed + (s.detector ? '&detector=1' : '');
  }

  var T = {
    en: {
      title: 'Exhibit № 1 — the double slit',
      lede: 'Fire particles at two slits, one at a time, and watch the dots add up.',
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
      int: 'Why one particle “knows” about both slits is where interpretations differ: Copenhagen, many-worlds, pilot-wave. They all predict these same dots. None is shown here as fact.',
      moonTitle: 'Exhibit № 2 — the moon question',
      // short line on the surface; the mechanism sits behind the <details> (design lint T7, conv-427)
      moonLede: 'Does the pattern change when someone looks? Turn on the detector and see.',
      moonHow: 'How the detector “looks”',
      moonMore: 'At the slits, a photon bounces off each particle and records which slit it went through. No eye, no person — one collision.',
      detector: 'Which-path detector',
      sayDet: function (n, s) {
        if (n === 0) return 'Detector on. Fire a particle: its dot is coloured by the slit the detector recorded.';
        if (s === 1) return 'One slit, detector on: the path was never in doubt, so nothing changes. One broad hump.';
        if (n < 300) return 'Orange dots: detector said left slit. Blue: right. Watch the dark stripes.';
        return 'No stripes. A photon bumped each particle, and two slits became two one-slit humps added together. Nobody looked.';
      },
      expDet: 'Done for real: Chapman et al. bounced single photons off atoms inside an atom interferometer. The farther apart the two paths were where the photon hit, the more the stripes faded; keeping only atoms whose photon flew off in a narrow range of directions brought them back. <a href="https://doi.org/10.1103/PhysRevLett.75.3783" rel="noopener">Physical Review Letters 75, 3783 (1995)</a>.',
      simDet: 'A simulation. With the detector on, each dot is drawn from the one-slit pattern and coloured by the detector’s record. That is what quantum mechanics predicts when the path is fully recorded. A real detector that records the path only partly makes the stripes fade, not vanish.',
      intDet: 'The prediction needs only the interaction: the particle gets entangled with the photon, and that alone erases the stripes — no one has to read the record. What “collapse” means is interpretation: a real jump (Copenhagen), branches that never meet again (many-worlds), or a path the particle always had (pilot-wave). None is shown here as fact.'
    },
    zh: {
      title: '展品 № 1 — 雙縫實驗',
      lede: '向兩條窄縫逐粒發射粒子，看點如何累積。',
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
      int: '一粒粒子為何「知道」兩條縫，各派詮釋說法不同：哥本哈根、多世界、導波。它們預測的點完全一樣。本頁不把任何一派當作事實。',
      moonTitle: '展品 № 2 — 月亮問題',
      moonLede: '有人看的時候，圖案會變嗎？打開偵測器看看。',
      moonHow: '偵測器怎樣「看」',
      moonMore: '在縫口，一粒光子撞向每粒粒子，記下它穿過哪條縫。沒有眼睛，沒有人——只是一次碰撞。',
      detector: '路徑偵測器',
      sayDet: function (n, s) {
        if (n === 0) return '偵測器已開。發射一粒：點的顏色即偵測器記下的縫。';
        if (s === 1) return '單縫加偵測器：路徑本無疑問，故毫無改變。仍是一個寬闊的峰。';
        if (n < 300) return '橙點：偵測器記為左縫。藍點：右縫。留意暗紋的位置。';
        return '沒有條紋。光子撞過每粒粒子，雙縫即變成兩個單縫的峰相加。全程無人觀看。';
      },
      expDet: '真實實驗：Chapman 等以單個光子撞擊原子干涉儀中的原子。光子撞擊處兩條路徑相距愈遠，條紋愈淡；只保留光子飛向某一窄小角度範圍的原子，條紋又再出現。<a href="https://doi.org/10.1103/PhysRevLett.75.3783" rel="noopener">Physical Review Letters 75, 3783（1995）</a>。',
      simDet: '此為模擬。偵測器開啟時，每一點按單縫圖案抽出，並按偵測器的記錄上色。這正是路徑被完整記錄時量子力學的預測。真實偵測器若只記下部分路徑資訊，條紋只會變淡，不會全消。',
      intDet: '此預測只需要互動本身：粒子與光子糾纏，單此已足以抹去條紋——毋須任何人讀取記錄。「塌縮」是甚麼，則屬詮釋：真實的躍變（哥本哈根）、不再相遇的分支（多世界）、粒子本來就只走一條路（導波）。本頁不把任何一派當作事實。'
    }
  };

  var api = {
    MAX_N: MAX_N, ENV_ZERO: ENV_ZERO, RATIO: RATIO,
    intensity: intensity, pattern: pattern, twoSlitMinima: twoSlitMinima, rng: rng, fire: fire,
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
  var detectorEl = box.querySelector('[data-role=detector]');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lang = (document.documentElement.lang || 'en').indexOf('zh') === 0 ? 'zh' : 'en';

  var st = parseState(location.search);
  if (st.seed === null) st.seed = Math.floor(Math.random() * 4294967296);
  var exp = new Experiment(st.seed, st.slits, st.detector);
  exp.fire(st.n);
  if (detectorEl) detectorEl.checked = exp.detector;
  var fresh = []; // { hit, t0 } for the landing flash
  var queue = 0, raf = 0, urlTimer = 0;

  function syncUrl() {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(function () {
      var q = stateQuery({ slits: exp.slits, n: exp.hits.length, seed: exp.seed, detector: exp.detector });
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
    var dense = n > 4000;
    var warm = dense ? 'rgba(255,190,140,.55)' : '#ffd2ad', cool = dense ? 'rgba(143,205,255,.6)' : '#a9dcff';
    ctx.fillStyle = warm;
    for (var i = 0; i < n; i++) {
      var p = exp.hits[i];
      if (exp.detector) ctx.fillStyle = p.path === 1 ? cool : warm;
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
      ctx.fillStyle = (fresh[j].hit.path === 1 ? 'rgba(127,200,255,' : 'rgba(255,138,61,') + (0.85 * k).toFixed(3) + ')';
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
      var shown = exp.detector ? 1 : exp.slits;
      var peak = max > 0 ? (n / bins) / meanIntensity(shown) / max * histH : histH;
      ctx.strokeStyle = '#7fc8ff'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (var x = 0; x <= w; x += 2) {
        var y = histTop + histH - Math.min(histH, intensity(x / w * 2 - 1, shown) * peak);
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
      var k = el.getAttribute('data-t');
      // truth labels swap to the detector's version while it is on
      var v = (exp.detector && typeof t[k + 'Det'] === 'string') ? t[k + 'Det'] : t[k];
      if (typeof v === 'string') el.innerHTML = v;
    });
    countEl.textContent = t.count(n);
    sayEl.textContent = (exp.detector ? t.sayDet : t.say)(n, exp.slits);
    box.classList.toggle('det-on', exp.detector);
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
      exp = new Experiment(exp.seed, s, exp.detector);
      texts(); syncUrl(); kick();
    });
  });
  box.querySelector('[data-role=reset]').addEventListener('click', function () {
    queue = 0; fresh = [];
    exp = new Experiment(Math.floor(Math.random() * 4294967296), exp.slits, exp.detector);
    texts(); syncUrl(); kick();
  });
  predictEl.addEventListener('change', kick);
  // Same seed, new apparatus: flipping the detector clears the screen, like re-running the experiment.
  if (detectorEl) detectorEl.addEventListener('change', function () {
    queue = 0; fresh = [];
    exp = new Experiment(exp.seed, exp.slits, detectorEl.checked);
    texts(); syncUrl(); kick();
  });
  document.querySelectorAll('[data-lang]').forEach(function (b) {
    b.addEventListener('click', function () { lang = b.getAttribute('data-lang') === 'zh' ? 'zh' : 'en'; texts(); });
  });
  if (window.ResizeObserver) new ResizeObserver(kick).observe(canvas);
  else window.addEventListener('resize', kick);

  texts();
  if (st.n === 0) syncUrl();
  kick();
})(typeof window !== 'undefined' ? window : this);
