// OpenQuantum — coverage burn #4 (2026-12-21): the gates and static seams that had 0 tests here.
//  1. .smoke/check-site.py: the landing gate must FAIL on a broken landing, not only pass on a good one
//  2. scripts/dawn-chrome.mjs: the CI wrapper must never pass silently (fetch faked, no network)
//  3. scripts/make-icons.mjs: icon artwork stays in the maskable safe zone (no Chrome needed)
//  4. index.html + 404.html: ids, label targets, i18n keys, controls, local files, header/footer props
//  5. analytics after a back/forward-cache restore
// No network, no writes to the repo (temp dirs only). Known bugs are reported (KNOWN BUG …), not failures.
// Run alone: `node test-coverage-4.js`; test.js also runs it.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const S = require('./doubleslit.js');
const { landing } = require('./test-coverage-2.js');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const HTML = read('index.html');

function run(ok) {
  const known = [];
  function knownBug(cond, name) { if (!cond) known.push(name); else ok(true, name); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oq-cov4-'));
  try {
    smokeGate(ok, tmp);
    chromeWrapper(ok, tmp);
    icons(ok);
    staticPages(ok);
    bfcache(ok, knownBug);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return known;
}

// --- 1. check-site.py --------------------------------------------------------------------
function smokeGate(ok, tmp) {
  const FILES = ['doubleslit.js', 'og.png', 'icon-192.png', 'favicon.svg', 'favicon.ico', 'favicon-32.png', 'apple-touch-icon.png', 'site.webmanifest'];
  let n = 0;
  // Copy the landing, break it, run the gate on the copy (raw HTML renderer, repo tree only).
  function gate(breakIt) {
    const dir = path.join(tmp, 'site' + (++n));
    fs.mkdirSync(dir);
    FILES.forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(dir, f)));
    fs.writeFileSync(path.join(dir, 'index.html'), HTML);
    if (breakIt) breakIt(dir);
    const r = spawnSync('python3', [path.join(__dirname, '.smoke', 'check-site.py'), '--repo', dir, '--no-live', '--json'],
      { encoding: 'utf8', env: Object.assign({}, process.env, { CHECK_SITE_CHROME: 'none', PYTHONIOENCODING: 'utf-8' }) });
    let bad = null;
    try { bad = JSON.parse(r.stdout).targets[0].checks.filter(c => !c.pass).map(c => c.check).join(); } catch (e) {}
    return { code: r.status, bad, why: (r.error && r.error.message) || r.stderr };
  }
  const edit = f => dir => {
    const p = path.join(dir, 'index.html'), before = fs.readFileSync(p, 'utf8'), after = f(before);
    if (after === before) throw new Error('mutation changed nothing');
    fs.writeFileSync(p, after);
  };
  const good = gate();
  ok(good.code === 0 && good.bad === '', 'smoke gate: this landing passes offline (exit ' + good.code + ', failed: ' + good.bad + ') ' + good.why);
  [
    ['roadmap section gone', edit(h => h.replace(/road\s*map|路線圖/gi, 'x')), 'roadmap', 1],
    ['END GOAL section gone', edit(h => h.replace(/end\s+goal|最終目標|終極目標/gi, 'x')), 'goal', 1],
    ['繁中 button gone', edit(h => h.replace(/<button[^>]*data-lang="zh"[^>]*>繁中<\/button>/g, '')), 'lang', 1],
    ['exhibit script file missing', dir => fs.unlinkSync(path.join(dir, 'doubleslit.js')), 'assets', 1],
    ['og:image file missing', dir => fs.unlinkSync(path.join(dir, 'og.png')), 'og', 1],
    ['og:image wrong size', dir => fs.copyFileSync(path.join(dir, 'icon-192.png'), path.join(dir, 'og.png')), 'og', 1],
    ['blank page', edit(h => h.replace(/<body[\s\S]*<\/body>/, '<body></body>')), 'text,goal,roadmap,lang', 1],
    ['no index.html', dir => fs.unlinkSync(path.join(dir, 'index.html')), 'load', 2]
  ].forEach(([name, breakIt, want, code]) => {
    const r = gate(breakIt);
    ok(r.code === code && r.bad === want, 'smoke gate: ' + name + ' → fails "' + want + '" with exit ' + code + ' (got "' + r.bad + '", exit ' + r.code + ')');
  });
}

// --- 2. dawn-chrome.mjs --------------------------------------------------------------------
function chromeWrapper(ok, tmp) {
  // A preload swaps fetch for a canned reply, so the wrapper runs for real but offline.
  // The wrapper's temp dir is pointed at ours to see whether it cleans up.
  const work = path.join(tmp, 'chrome'); fs.mkdirSync(work);
  let n = 0;
  function wrapper(args, status, component) {
    const pre = path.join(tmp, 'fetch' + (++n) + '.mjs');
    fs.writeFileSync(pre, 'globalThis.fetch = async u => { console.error("GET " + u); return { ok: ' + (status === 200) + ', status: ' + status + ', text: async () => ' + JSON.stringify(component) + ' }; };\n');
    return spawnSync(process.execPath, ['--import', pathToFileURL(pre).href, path.join(__dirname, 'scripts', 'dawn-chrome.mjs')].concat(args),
      { encoding: 'utf8', env: Object.assign({}, process.env, { TMPDIR: work }) });
  }
  const echo = 'console.log("dawn-chrome: OK " + JSON.stringify(process.argv.slice(2)));';
  const good = wrapper([], 200, echo);
  ok(good.status === 0 && good.stdout.includes(JSON.stringify(['check', __dirname])), 'chrome wrapper: defaults to `check` on this repo (' + good.stdout.trim() + good.stderr.trim() + ')');
  ok(good.stderr.includes('GET https://dawnstudio.app/lib/dawn-chrome/v1/dawn-chrome.mjs'), 'chrome wrapper: fetches the one shared component');
  ok(wrapper(['sync'], 200, 'console.log(process.argv[2]);').stdout.trim() === 'sync', 'chrome wrapper: passes `sync` through');
  ok(wrapper(['check'], 404, echo).status === 1, 'chrome wrapper: component not fetched → fail');
  const silent = wrapper(['check'], 200, '');
  ok(silent.status === 1 && /did not run/.test(silent.stderr), 'chrome wrapper: component exits 0 without saying OK → fail, not a silent pass');
  const drift = wrapper(['check'], 200, 'console.error("drift in index.html"); process.exit(3);');
  ok(drift.status === 3 && /drift in index\.html/.test(drift.stderr), 'chrome wrapper: component failure → its exit code and message come through');
  ok(wrapper(['check'], 200, 'process.kill(process.pid, "SIGKILL"); setInterval(() => {}, 1000);').status === 1, 'chrome wrapper: component killed by a signal → fail');
  ok(fs.readdirSync(work).filter(f => f.startsWith('dawn-chrome-')).length === 0, 'chrome wrapper: leaves no temp dir behind');
}

// --- 3. make-icons.mjs ---------------------------------------------------------------------
function icons(ok) {
  // Imported in a child process: it is an ES module and run() is synchronous.
  const url = pathToFileURL(path.join(__dirname, 'scripts', 'make-icons.mjs')).href;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e',
    'const m = await import(' + JSON.stringify(url) + '); console.log(JSON.stringify({ BG: m.BG, OUT: m.OUT, svg: m.OUT.map(o => m.iconSvg(o[2])) }));'], { encoding: 'utf8' });
  let m = null; try { m = JSON.parse(r.stdout); } catch (e) {}
  ok(m, 'icons: importing the maker only exports, it renders nothing (' + r.stderr.slice(0, 200) + ')');
  if (!m) return;
  const manifest = JSON.parse(read('site.webmanifest'));
  ok(m.BG === manifest.background_color && HTML.includes('<meta name="theme-color" content="' + m.BG + '">'), 'icons: icon background = manifest background = page theme-color');
  m.OUT.forEach(([name, px], i) => {
    const radius = +(m.svg[i].match(/<circle cx="50" cy="50" r="([\d.]+)"/) || [])[1];
    ok(radius > 20 && radius <= 40, 'icons: ' + name + ' disc centred, inside the 80% safe zone (r=' + radius + ' of 40)');
    ok(m.svg[i].includes('<rect width="100" height="100" fill="' + m.BG + '"/>'), 'icons: ' + name + ' background is full-bleed');
    ok(manifest.icons.some(x => x.src === '/' + name && x.sizes === px + 'x' + px), 'icons: ' + name + ' is the one the manifest declares');
  });
}

// --- 4. static pages -------------------------------------------------------------------------
function staticPages(ok) {
  const markup = HTML.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').replace(/<style>[\s\S]*?<\/style>/g, '');
  const all = re => [...markup.matchAll(re)].map(x => x[1]);
  const ids = all(/\sid="([^"]+)"/g), dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  ok(ids.length > 5 && dup.length === 0, 'page: every id is unique (' + dup.join() + ')');
  const noTarget = all(/aria-labelledby="([^"]+)"/g).concat(all(/href="#([^"]+)"/g)).filter(x => !ids.includes(x));
  ok(noTarget.length === 0, 'page: every aria-labelledby and #link has a target (' + noTarget.join() + ')');

  // texts() skips a key it does not know, so a typo would leave that line in English for 繁中 readers.
  const keys = all(/data-t="([^"]+)"/g);
  ['en', 'zh'].forEach(l => {
    const missing = keys.filter(k => typeof S.T[l][k] !== 'string' || !S.T[l][k]);
    ok(keys.length > 15 && missing.length === 0, 'page: every data-t key has a string in ' + l + ' (' + missing.join() + ')');
  });
  ['en', 'zh'].forEach(l => {
    const orphan = Object.keys(S.T[l]).filter(k => /Det$/.test(k) && k !== 'sayDet' && !keys.includes(k.slice(0, -3)));
    ok(orphan.length === 0, 'page: every detector text in ' + l + ' replaces a label that exists (' + orphan.join() + ')');
  });

  const cta = all(/data-cta="([^"]+)"/g);
  ok(cta.length > 3 && new Set(cta).size === cta.length, 'page: data-cta ids are unique, so click counts are not merged');
  const buttons = markup.match(/<button\b[^>]*>/g) || [];
  ok(buttons.length > 8 && buttons.every(b => /type="button"/.test(b)), 'page: every button is type="button"');
  const imgs = markup.match(/<img\b[^>]*>/g) || [];
  ok(imgs.length > 0 && imgs.every(i => /\salt="/.test(i)), 'page: every image has an alt attribute');

  const local = [...new Set([...HTML.matchAll(/<(?:link|script|img)\b[^>]*?(?:href|src)="(\/[^"\/][^"]*)"/g)].map(x => x[1]))];
  const gone = local.filter(f => !fs.existsSync(path.join(__dirname, f)));
  ok(local.length >= 6 && gone.length === 0, 'page: every local file the page loads is in the repo (' + gone.join() + ')');

  const chrome = JSON.parse(read('dawn-chrome.json'));
  chrome.pages.forEach(f => {
    const h = read(f), part = n => (h.match(new RegExp('<!--dawn-chrome:' + n + '-->([\\s\\S]*?)<!--/dawn-chrome:' + n + '-->', 'g')) || []);
    ok(part('header').length === 1 && part('footer').length === 1, 'chrome: ' + f + ' has one shared header and one footer');
    ok((part('header')[0] || '').includes(chrome.header.actions), 'chrome: ' + f + ' header carries the language switch from dawn-chrome.json');
  });

  const nf = read('404.html');
  ok(/<meta name="robots" content="noindex">/.test(nf), '404: not indexed');
  ok(/<a href="\/">/.test(nf) && nf.includes('找不到這一頁'), '404: links home, in both languages, without JavaScript');
  ok(/data-product="openquantum"/.test(nf) && /DA\.init\(\{ game: 'openquantum'/.test(HTML), '404: same product slug as the page analytics');
}

// --- 5. back/forward cache --------------------------------------------------------------------
function bfcache(ok, knownBug) {
  const b = landing();
  const fire = (t, e) => (b.winListeners[t] || []).forEach(f => f(e));
  fire('pagehide', { persisted: true });
  const n = b.sent().length;
  ok(b.sent().some(e => e.event === 'session_end'), 'bfcache: leaving sends session_end');
  fire('pageshow', { persisted: true }); // the visitor pressed Back: same page object, scripts do not re-run
  b.win.DA.track('after_back');
  b.win.DA.flush();
  knownBug(b.sent().length > n, 'analytics: a page restored by the Back button (bfcache) must keep counting (events after restore: ' + (b.sent().length - n) + ')');
}

module.exports = run;
if (require.main === module) {
  let passed = 0, failed = 0;
  const known = run((c, n) => { if (c) passed++; else { failed++; console.error('FAIL ' + n); } });
  known.forEach(n => console.error('KNOWN BUG ' + n));
  console.log(passed + ' passed, ' + failed + ' failed, ' + known.length + ' known bugs');
  process.exit(failed ? 1 : 0);
}
