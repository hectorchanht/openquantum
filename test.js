// OpenQuantum tests — `node test.js`. Fails (exit 1) if any seam breaks:
// the physics (fringes, dark stripes, one-slit hump), the seeded sampler, URL = state,
// the page wiring + STATUS truth (EN and 繁中), and — unless OFFLINE=1 — the live page.
'use strict';
const fs = require('fs');
const path = require('path');
const https = require('https');
const S = require('./doubleslit.js');

let failed = 0, passed = 0;
function ok(cond, name) { if (cond) passed++; else { failed++; console.error('FAIL ' + name); } }

// --- physics --------------------------------------------------------------------
ok(Math.abs(S.intensity(0, 2) - 1) < 1e-12 && Math.abs(S.intensity(0, 1) - 1) < 1e-12, 'central bright stripe at u = 0, both modes');
const minima = S.twoSlitMinima();
ok(minima.length >= 8, 'several dark stripes across the screen (' + minima.length + ')');
minima.forEach(u => ok(S.intensity(u, 2) < 1e-12, 'two slits: dark stripe at u=' + u.toFixed(3)));
const first = minima.find(u => u > 0);
ok(S.intensity(first, 1) > 0.5, 'one slit: no dark stripe where two slits have one (no fringes)');
ok(S.intensity(0.3, 2) !== (S.intensity(0.3, 1)), 'two slits differ from one slit');
// two slits is NOT two one-slit humps added: sum would never be zero at the first minimum
ok(S.intensity(first, 1) > 0.5 && S.intensity(first, 2) < 1e-12, 'interference, not addition: two-slit zero where one slit is bright');
for (let u = -1; u <= 1; u += 0.01) {
  const a = S.intensity(u, 2), b = S.intensity(u, 1);
  if (!(a >= 0 && a <= 1 && b >= 0 && b <= 1)) { ok(false, 'intensity in [0,1] at ' + u); break; }
}

// --- sampler -------------------------------------------------------------------
const a = new S.Experiment(42, 2); a.fire(500);
const b = new S.Experiment(42, 2); b.fire(200); b.fire(300);
ok(JSON.stringify(a.hits) === JSON.stringify(b.hits), 'same seed → same screen, however the shots were batched');
const c = new S.Experiment(43, 2); c.fire(500);
ok(JSON.stringify(a.hits) !== JSON.stringify(c.hits), 'different seed → different screen');
ok(a.hits.every(h => h.u >= -1 && h.u <= 1 && h.v >= 0 && h.v < 1), 'every hit lands on the screen');
ok(new S.Experiment(1, 2).fire(1).length === 1, 'fire one → exactly one dot');

const big = new S.Experiment(7, 2); big.fire(20000);
const nearDark = big.hits.filter(h => minima.some(m => Math.abs(h.u - m) < 0.01)).length / big.hits.length;
const nearBright = big.hits.filter(h => Math.abs(h.u) < 0.01).length / big.hits.length;
ok(nearBright > 15 * nearDark, 'dots pile up on bright stripes, avoid dark ones (bright ' + nearBright.toFixed(4) + ' vs dark band ' + nearDark.toFixed(4) + ')');
const one = new S.Experiment(7, 1); one.fire(20000);
const oneDark = one.hits.filter(h => Math.abs(h.u - first) < 0.01).length / one.hits.length;
ok(oneDark > 0.004, 'one slit: dots DO land where two-slit dark stripe is (' + oneDark.toFixed(4) + ')');
const hist = S.histogram(big.hits, 100);
ok(hist.reduce((x, y) => x + y, 0) === 20000, 'histogram counts every dot');
ok(big.fire(5).length === 0, 'capped at MAX_N, never runs away');

// --- exhibit № 2: which-path detector ----------------------------------------
// Detector on ⇒ the path is recorded ⇒ NO zeros at the two-slit dark stripes (two humps added).
minima.forEach(u => ok(S.pattern(u, 2, true) > 0.005, 'detector on: no dark stripe at u=' + u.toFixed(3) + ' (' + S.pattern(u, 2, true).toFixed(3) + ')'));
minima.forEach(u => ok(S.pattern(u, 2, false) < 1e-12, 'detector off: dark stripe still at u=' + u.toFixed(3)));
ok(S.pattern(0.37, 2, true) === S.intensity(0.37, 1), 'detector on = sum of two one-slit humps (normalised envelope)');
const det = new S.Experiment(7, 2, true); det.fire(20000);
const detDark = det.hits.filter(h => minima.some(m => Math.abs(h.u - m) < 0.01)).length / det.hits.length;
ok(detDark > 5 * nearDark, 'detector on: dots fill the two-slit dark stripes (' + detDark.toFixed(4) + ' vs ' + nearDark.toFixed(4) + ' without)');
const firstDark = det.hits.filter(h => Math.abs(h.u - first) < 0.01).length / det.hits.length;
ok(firstDark > 0.004, 'detector on: dots land on the first dark stripe (' + firstDark.toFixed(4) + ')');
ok(det.hits.every(h => h.path === 0 || h.path === 1), 'detector on: every dot carries the recorded path');
const left = det.hits.filter(h => h.path === 0).length / det.hits.length;
ok(left > 0.47 && left < 0.53, 'detector on: left/right paths ~50/50 (' + left.toFixed(3) + ')');
ok(new S.Experiment(7, 1, true).fire(50).every(h => h.path === 0), 'one slit + detector: the only path is recorded');
ok(big.hits.every(h => !('path' in h)), 'detector off: no path recorded');
const off = new S.Experiment(42, 2); off.fire(500);
const offExplicit = new S.Experiment(42, 2, false); offExplicit.fire(500);
ok(JSON.stringify(off.hits) === JSON.stringify(a.hits) && JSON.stringify(offExplicit.hits) === JSON.stringify(a.hits), 'detector off keeps exhibit № 1 stream (old links still rebuild)');
const d1 = new S.Experiment(42, 2, true); d1.fire(300);
const d2 = new S.Experiment(42, 2, true); d2.fire(100); d2.fire(200);
ok(JSON.stringify(d1.hits) === JSON.stringify(d2.hits), 'detector on: same seed → same screen');

// --- URL = state ---------------------------------------------------------------
const st = S.parseState('?slits=1&n=240&seed=12345');
ok(st.slits === 1 && st.n === 240 && st.seed === 12345, 'parse ?slits=1&n=240&seed=12345');
ok(S.stateQuery(st) === '?slits=1&n=240&seed=12345', 'state → query round-trips');
ok(S.parseState('').seed === null && S.parseState('').n === 0 && S.parseState('').slits === 2, 'no query → fresh two-slit screen');
ok(S.parseState('?slits=9&n=-4&seed=abc').slits === 2 && S.parseState('?slits=9&n=-4&seed=abc').n === 0, 'garbage → safe defaults, no throw');
ok(S.parseState('?n=999999&seed=1').n === S.MAX_N, 'huge n clamped');
ok(S.parseState('?n=50').n === 0, 'n without seed cannot be reproduced → empty screen');
const sd = S.parseState('?slits=2&n=300&seed=99&detector=1');
ok(sd.detector === true && S.stateQuery(sd) === '?slits=2&n=300&seed=99&detector=1', 'detector=1 parses and round-trips');
ok(S.parseState('?slits=2&n=3&seed=9').detector === false && S.parseState('?detector=yes').detector === false, 'detector defaults off; garbage → off');
ok(!S.stateQuery(S.parseState('?slits=2&n=3&seed=9')).includes('detector'), 'detector off → exhibit № 1 URL unchanged');
const re = new S.Experiment(st.seed, st.slits); re.fire(st.n);
const re2 = new S.Experiment(st.seed, st.slits); re2.fire(st.n);
ok(JSON.stringify(re.hits) === JSON.stringify(re2.hits), 'a shared link rebuilds the identical screen');

// --- copy ----------------------------------------------------------------------
const keys = Object.keys(S.T.en).sort().join();
ok(keys === Object.keys(S.T.zh).sort().join(), 'EN and 繁中 have the same strings');
['en', 'zh'].forEach(l => {
  ok(S.T[l].say(500, 1) !== S.T[l].say(500, 2), l + ': one-slit message differs from two-slit');
  ok(/10\.1119\/1\.16104/.test(S.T[l].exp), l + ': experiment claim cites Tonomura 1989 DOI');
  ok(/Copenhagen|哥本哈根/.test(S.T[l].int), l + ': interpretations are named as interpretations');
  ok(/10\.1103\/PhysRevLett\.75\.3783/.test(S.T[l].expDet), l + ': detector experiment cites Chapman et al. 1995 DOI');
  ok(/Copenhagen|哥本哈根/.test(S.T[l].intDet) && /collapse|塌縮/.test(S.T[l].intDet), l + ': collapse labelled interpretation-dependent');
  ok(/photon|光子/.test(S.T[l].moonMore) && /No eye|沒有眼睛/.test(S.T[l].moonMore), l + ': detector is a physical interaction, not an eye');
  ok(S.T[l].sayDet(500, 2) !== S.T[l].say(500, 2), l + ': detector message differs from interference message');
});

// --- entrance: 指月之指 ----------------------------------------------------------
// The 楞嚴經 quote must stay verbatim to the primary source: CBETA T19n0945, 卷2, p0111a08–a10
// (checked 2026-12-07 against https://cbdata.dila.edu.tw/stable/juans?work=T0945&juan=2):
// 「如人以手指月示人，彼人因指當應看月，若復觀指以為月體…」
const CBETA_TEXT = '如人以手指月示人，彼人因指當應看月，若復觀指以為月體，此人豈唯亡失月輪，亦亡其指。';
const CBETA_URL = 'https://cbetaonline.dila.edu.tw/zh/T19n0945_p0111a08';
function dict(h) { const m = h.match(/const I=(\{.*?\});\n/); return m ? JSON.parse(m[1]) : null; }
function gateChecks(h, where) {
  const I = dict(h);
  ok(I && I.en.gate && I.zh.gate, where + ': entrance text in both dictionaries');
  if (!I) return;
  const gi = h.indexOf('<section class="card gate" id="gate"'), si = h.indexOf('<section class="card slit" id="slit"');
  ok(gi > 0 && gi < si, where + ': entrance card sits above the exhibits');
  ok(h.includes(I.en.gate.replace('<h2>', '<h2 id="gate-title">')), where + ': pre-rendered entrance equals EN dictionary');
  ok(h.includes("getElementById('gate').innerHTML=I[l].gate"), where + ': language switch swaps the entrance text');
  ['en', 'zh'].forEach(l => {
    const g = I[l].gate, brk = l === 'en' ? 'Where it breaks:' : '失效之處：';
    const fingers = (g.match(/class="tag fing"/g) || []).length, breaks = g.split(brk).length - 1;
    ok(fingers >= 4 && fingers === breaks, l + ' (' + where + '): every finger says where it breaks (' + fingers + ' fingers, ' + breaks + ' breaks)');
    ok(g.includes('href="#slit"'), l + ' (' + where + '): entrance points at the exhibits');
    ok(/№ 1/.test(g) && /№ 2/.test(g), l + ' (' + where + '): names both exhibits');
    ok(g.includes(CBETA_URL) && /945/.test(g) && /111a/.test(g), l + ' (' + where + '): 指月 cited to 楞嚴經 卷二 (T945, p.111a) with the CBETA link');
  });
  ok(/Śūraṅgama Sūtra, scroll 2/.test(I.en.gate), where + ': EN names the source');
  const q = (I.zh.gate.match(/《楞嚴經》卷二：「([^」]+)」/) || [])[1] || '';
  ok(q.length > 8 && CBETA_TEXT.startsWith(q.replace(/。$/, '')), where + ': 繁中 quote verbatim to CBETA (' + q + ')');
  ok(!/[咗嘅唔冇喺啲嘢畀睇]/.test(I.zh.gate), where + ': 繁中 entrance in written Chinese');
  ok(!/[们这说观点视频]/.test(I.zh.gate), where + ': 繁中 entrance has no simplified characters');
}

// --- page ----------------------------------------------------------------------
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
function pageChecks(h, where) {
  ok(/<section class="card slit" id="slit"/.test(h), where + ': exhibit card present');
  ok(/<canvas role="img"/.test(h), where + ': canvas present with role=img');
  ok(/<script src="\/doubleslit\.js" defer><\/script>/.test(h), where + ': exhibit script wired');
  ['data-fire="1"', 'data-fire="10"', 'data-fire="100"', 'data-slits="1"', 'data-slits="2"', 'data-role="predict"', 'data-role="reset"', 'data-role="count"', 'data-role="say"']
    .forEach(sel => ok(h.includes(sel), where + ': control ' + sel));
  ok(h.includes('data-role="detector"'), where + ': which-path detector toggle present');
  ok((h.match(/Entrance text live — 指月之指/g) || []).length === 2, where + ': STATUS (EN) says the entrance text is live, in markup and dictionary');
  ok(h.includes('入口文字已上線 — 指月之指'), where + ': STATUS (繁中) matches');
  ok((h.match(/not eyesight\. <strong>Live above \(2026-12-07\)/g) || []).length === 2 && h.includes('唔係眼力。<strong>已上線'), where + ': roadmap item 2 marked live (EN markup + dictionary, 繁中)');
  ok((h.match(/where you look up\. <strong>Live above \(2026-12-07\)/g) || []).length === 2 && h.includes('抬頭望嘅地方。<strong>已上線'), where + ': roadmap item 3 marked live (EN markup + dictionary, 繁中)');
  ok(!h.includes('Exhibit № 1 live —') && !h.includes('下一步：月亮問題'), where + ': stale exhibit-1 STATUS gone');
  ok(!h.includes('Exhibit № 2 live — the moon question') && !h.includes('下一步：指月之指入口文字'), where + ': stale exhibit-2 STATUS gone');
  gateChecks(h, where);
  ok(!h.includes('first release in preparation') && !h.includes('首個版本準備中'), where + ': stale founding STATUS gone');
  ok(h.includes('The moon question') || h.includes('moon question'), where + ': roadmap kept (next step listed)');
  ok(h.includes('END GOAL') && h.includes('What it is'), where + ': founding sections kept');
  ok(h.includes('tag exp') && h.includes('tag sim') && h.includes('tag int'), where + ': three truth labels shown');
  ok(h.includes('og:image') && h.includes('twitter:card'), where + ': link media card intact');
}
pageChecks(html, 'local');
// pre-rendered copy matches the dictionary (no flash of different text)
['title', 'lede', 'sim', 'int', 'exp', 'moonTitle', 'moonLede', 'moonHow', 'moonMore', 'detector'].forEach(k => ok(html.includes(S.T.en[k]), 'pre-rendered EN "' + k + '" equals dictionary'));

// --- design lint seams (T3 conv-411, T7 conv-427) --------------------------------
// T3: a maskable icon exists, is a real opaque 512px PNG, and is distinct from the "any" icon.
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'site.webmanifest'), 'utf8'));
const pngInfo = f => { const d = fs.readFileSync(path.join(__dirname, f)); return { sig: d.slice(0, 8).toString('hex') === '89504e470d0a1a0a', w: d.readUInt32BE(16), h: d.readUInt32BE(20), colour: d[25] }; };
const mask = manifest.icons.filter(i => String(i.purpose || '').split(/\s+/).includes('maskable'));
ok(mask.length === 1 && mask[0].sizes === '512x512', 'T3: manifest has one 512px icon with purpose "maskable"');
ok(manifest.icons.some(i => !i.purpose || /\bany\b/.test(i.purpose)), 'T3: manifest keeps a purpose "any" icon');
ok(mask.length === 1 && !manifest.icons.some(i => i !== mask[0] && i.src === mask[0].src), 'T3: maskable icon is its own file, not the "any" icon re-tagged');
manifest.icons.forEach(i => { const f = i.src.replace(/^\//, ''), p = pngInfo(f), [w, h] = i.sizes.split('x').map(Number);
  ok(p.sig && p.w === w && p.h === h, 'T3: ' + f + ' is a PNG of its declared size ' + i.sizes);
  ok(p.colour === 2, 'T3: ' + f + ' is opaque RGB (no transparent surround for launchers to paint light)'); });
// T7: control explanations stay one short line on the surface; the mechanism is behind <details>.
const weight = t => [...t].reduce((n, ch) => n + (/[　-鿿豈-﫿]/.test(ch) ? 2 : 1), 0);
['en', 'zh'].forEach(l => ['lede', 'moonLede'].forEach(k => ok(weight(S.T[l][k]) < 80, 'T7: ' + l + ' ' + k + ' is short (' + weight(S.T[l][k]) + ' < 80 weighted chars)')));
ok(/<details class="how"><summary data-t="moonHow">[^<]+<\/summary><p data-t="moonMore">/.test(html), 'T7: detector mechanism sits inside <details class="how">');
ok(html.includes('.slit .moon details.how:not([open])>:not(summary){display:none}'), 'T7: closed details body is display:none (lint measures closed content as visible)');
['<div class="hero" data-design-lint="content">', 'id="gate" aria-labelledby="gate-title" data-design-lint="content">', '<div id="sections" data-design-lint="content">'].forEach(m =>
  ok(html.includes(m), 'T7: page content (hero promise, entrance text, founding cards) marked as content: ' + m.slice(0, 30)));

function get(u) {
  return new Promise((res, rej) => https.get(u, { headers: { 'cache-control': 'no-cache' } }, r => {
    let d = ''; r.setEncoding('utf8'); r.on('data', x => d += x); r.on('end', () => res({ status: r.statusCode, body: d }));
  }).on('error', rej));
}

(async () => {
  if (process.env.OFFLINE !== '1') {
    try {
      const base = 'https://openquantum.dawnstudio.app/';
      // CI on push starts before the ~10–20 s deploy lands: wait (max 150 s) for the live page to
      // equal the repo's, then assert. If it never matches, the checks below fail loudly.
      // The edge may inject its own analytics beacon tag; that is not ours, so it is stripped first.
      const served = b => b.replace(/<script[^>]*cloudflareinsights[\s\S]*?<\/script>\n/g, '').trimEnd();
      let page = await get(base + '?t=' + Date.now());
      for (let i = 0; i < 30 && served(page.body) !== html.trimEnd(); i++) {
        await new Promise(r => setTimeout(r, 5000));
        page = await get(base + '?t=' + Date.now());
      }
      ok(served(page.body) === html.trimEnd(), 'live: index.html identical to repo (deploy landed)');
      ok(page.status === 200, 'live: page 200');
      pageChecks(page.body, 'live');
      const js = await get(base + 'doubleslit.js?t=' + Date.now());
      ok(js.status === 200 && js.body.includes('OpenQuantumSlit'), 'live: doubleslit.js served');
      ok(js.body === fs.readFileSync(path.join(__dirname, 'doubleslit.js'), 'utf8'), 'live: doubleslit.js identical to repo');
      const mf = await get(base + 'site.webmanifest?t=' + Date.now());
      ok(mf.status === 200 && mf.body === fs.readFileSync(path.join(__dirname, 'site.webmanifest'), 'utf8'), 'live: site.webmanifest identical to repo (maskable icon declared)');
      const mi = await new Promise((res, rej) => https.get(base + 'icon-maskable-512.png?t=' + Date.now(), r => { const c = []; r.on('data', x => c.push(x)); r.on('end', () => res({ status: r.statusCode, body: Buffer.concat(c) })); }).on('error', rej));
      ok(mi.status === 200 && mi.body.equals(fs.readFileSync(path.join(__dirname, 'icon-maskable-512.png'))), 'live: icon-maskable-512.png identical to repo');
      const sw = await get(base + 'sw.js?t=' + Date.now());
      ok(sw.status === 200 && sw.body === fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8'), 'live: sw.js identical to repo (offline file list)');
      // Shared files this page cannot do without: a 404 there breaks the language hop or offline use here, silently.
      const shared = {};
      for (const f of ['dawn-lang/v1/dawn-lang.js', 'dawn-offline/v1/dawn-offline.js', 'dawn-offline/v1/dawn-offline-sw.js']) {
        const r = await get('https://dawnstudio.app/lib/' + f + '?t=' + Date.now());
        shared[f] = r.body;
        ok(r.status === 200 && r.body.length > 200 && !/^\s*</.test(r.body), 'live: shared ' + f + ' served as a script');
      }
      require('./test-coverage-6.js').hop(ok, shared['dawn-lang/v1/dawn-lang.js']);
    } catch (e) { ok(false, 'live: unreachable — ' + e.message); }
  }
  // coverage burn 2026-12-07: helpers, URL edges, page wiring on a fake DOM (see test-coverage.js)
  // coverage burn 2026-12-09: canvas output, motion, index.html lang switch + analytics (see test-coverage-2.js)
  // coverage burn 2026-12-14: analytics error capture, guardrails, buckets, resetId (see test-coverage-3.js)
  // coverage burn 2026-12-21: smoke gate, chrome wrapper, icon maker, static page seams, bfcache (see test-coverage-4.js)
  // coverage burn 2026-12-28: publish guard, live smoke gate, mid-stream changes (see test-coverage-5.js)
  // coverage burn 2027-01-01: theme, offline file list, language hop (see test-coverage-6.js)
  const known = require('./test-coverage.js')(ok).concat(require('./test-coverage-2.js')(ok), require('./test-coverage-3.js')(ok), require('./test-coverage-4.js')(ok), require('./test-coverage-5.js')(ok), require('./test-coverage-6.js')(ok));
  known.forEach(n => console.error('KNOWN BUG ' + n));
  console.log(passed + ' passed, ' + failed + ' failed' + (known.length ? ', ' + known.length + ' known bugs' : ''));
  process.exit(failed ? 1 : 0);
})();
