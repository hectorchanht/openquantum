// OpenQuantum — coverage burn #5 (2026-12-28): the publish guard and the live half of the smoke gate.
//  1. functions/_middleware.js + _routes.json: repo-only files answer 404, everything the page needs is served
//  2. .smoke/check-site.py --live: the daily alarm must go red on a broken live site (local server, no internet)
//  3. doubleslit.js: apparatus changed while a batch is still streaming; link fragment; sharp screens
// No internet, no writes to the repo (temp dirs only). Run alone: `node test-coverage-5.js`; test.js also runs it.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const S = require('./doubleslit.js');
const { page } = require('./test-coverage-2.js');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

function run(ok) {
  publishGuard(ok);
  smokeLive(ok);
  midStream(ok);
  return [];
}

// --- 1. publish guard ----------------------------------------------------------------------
function publishGuard(ok) {
  const routes = JSON.parse(read('_routes.json'));
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: __dirname, encoding: 'utf8' }).split('\0').filter(Boolean);
  // Pages serves `exclude` paths without asking the function, so the list itself is half of the guard.
  const fileOf = p => (p === '/' ? 'index.html' : [p.slice(1), p.slice(1) + '.html'].find(f => tracked.includes(f)));
  const SITE = /^(index\.html|404\.html|doubleslit\.js|sw\.js|dawn-chrome\.json|site\.webmanifest|[\w-]+\.(png|ico|svg))$/;
  ok(routes.version === 1 && routes.include.join() === '/*', 'publish: every path goes through the guard unless allowlisted');
  const odd = routes.exclude.filter(p => !SITE.test(fileOf(p) || ''));
  ok(routes.exclude.length > 0 && odd.length === 0, 'publish: the allowlist names only real site files, no wildcards (' + odd.join() + ')');

  // What a visitor's browser asks this host for: page tags, social image, manifest icons.
  const html = read('index.html'), host = 'https://' + JSON.parse(read('dawn-publish.json')).host;
  ok(html.includes('<meta property="og:url" content="' + host + '/">'), 'publish: dawn-publish.json host = the page\'s own URL');
  const needed = [...html.matchAll(/<(?:link|script|img)\b[^>]*?(?:href|src)="(\/[^"\/][^"]*)"/g)].map(m => m[1])
    .concat([...html.matchAll(/<meta (?:property|name)="(?:og|twitter):image" content="([^"]+)"/g)].map(m => m[1].replace(host, '')))
    .concat(JSON.parse(read('site.webmanifest')).icons.map(i => i.src));
  const blocked = [...new Set(needed)].filter(p => !routes.exclude.includes(p));
  ok(needed.length >= 9 && blocked.length === 0, 'publish: everything the page, its share card and its manifest load is allowlisted (' + blocked.join() + ')');

  const repoOnly = tracked.filter(f => !SITE.test(f)).map(f => '/' + f);
  const DENY = repoOnly.concat(['/no-such-page', '/README%2Emd', '//README.md', '/test%2Ejs', '/.github%2Fworkflows%2Ftest.yml',
    '/README.md/', '/README.md.html', '/icons/../README.md', '/doubleslit.js.map', '/DOUBLESLIT.JS', '/README.md?x=/doubleslit.js', '/.git/config', '/.env']);
  const ALLOW = ['/', '/index', '/index.html', '/?slits=2&n=50&seed=7', '/404', '/404.html'].concat(routes.exclude);

  // Pages bundles the two JSON imports; here they are inlined so plain Node can load the real file.
  const src = read('functions/_middleware.js')
    .replace("import routes from '../_routes.json';", 'const routes = ' + read('_routes.json') + ';')
    .replace("import config from '../dawn-publish.json';", 'const config = ' + read('dawn-publish.json') + ';');
  const driver = src + `
const out = {};
for (const [method, p] of ${JSON.stringify([].concat(DENY.map(p => ['GET', p]), ALLOW.map(p => ['GET', p]), [['HEAD', '/README.md'], ['POST', '/README.md']]))}) {
  let served = false; const asked = [];
  const r = await onRequest({
    request: new Request('https://site.test' + p, { method }),
    env: { ASSETS: { fetch: async u => { asked.push(new URL(u).pathname); return new Response('NOT FOUND PAGE'); } } },
    next: async () => { served = true; return new Response('FILE'); }
  });
  out[method + ' ' + p] = { served, asked: asked.join(), status: r.status, body: await r.text(), type: r.headers.get('content-type'), cache: r.headers.get('cache-control') };
}
console.log(JSON.stringify(out));`;
  const r = spawnSync(process.execPath, ['--input-type=module'], { input: driver, encoding: 'utf8' });
  let out = null; try { out = JSON.parse(r.stdout); } catch (e) {}
  ok(out, 'publish: the guard loads and answers (' + r.stderr.slice(0, 200) + ')');
  if (!out) return;
  const leaked = DENY.filter(p => { const a = out['GET ' + p]; return a.served || a.status !== 404 || a.body !== 'NOT FOUND PAGE' || a.asked !== '/404'; });
  ok(repoOnly.length > 15 && leaked.length === 0, 'publish: ' + repoOnly.length + ' repo-only files + odd spellings answer the 404 page (leaked: ' + leaked.join(' ') + ')');
  const lost = ALLOW.filter(p => !out['GET ' + p].served || out['GET ' + p].asked);
  ok(lost.length === 0, 'publish: the page, shared links and site files are passed through (lost: ' + lost.join(' ') + ')');
  const nf = out['GET /no-such-page'];
  ok(/^text\/html/.test(nf.type) && nf.cache === 'no-store', 'publish: the 404 is HTML and never cached, so a newly published path works at once');
  ok(out['HEAD /README.md'].status === 404 && out['HEAD /README.md'].body === '', 'publish: HEAD gets 404 with no body');
  ok(out['POST /README.md'].status === 404 && !out['POST /README.md'].served, 'publish: another method does not get around the guard');
}

// --- 2. check-site.py --live ------------------------------------------------------------------
function smokeLive(ok) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oq-cov5-'));
  // One Python process: serve the repo's landing on localhost, break one thing per case, run the real CLI main().
  const driver = `
import contextlib, http.server, importlib.util, io, json, os, sys, threading
root, script = sys.argv[1], sys.argv[2]
spec = importlib.util.spec_from_file_location("check_site", script)
cs = importlib.util.module_from_spec(spec); spec.loader.exec_module(cs)
HOST = "https://openquantum.dawnstudio.app"
broken = {}
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split("?")[0]
        f = os.path.join(root, "index.html" if p == "/" else p.lstrip("/"))
        status, body = broken.get(p, (200, None))
        if status == 200 and body is None:
            if os.path.isfile(f):
                with open(f, "rb") as h: body = h.read()
            else: status = 404
        body = (body or b"").replace(HOST.encode(), base.encode()) if p == "/" else (body or b"")
        self.send_response(status); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
base = "http://127.0.0.1:%d" % srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
def go():
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf): code = cs.main(["--live", base, "--json"])
    t = json.loads(buf.getvalue())["targets"]
    return [code, ",".join(c["check"] for c in t[0]["checks"] if not c["pass"]), len(t), len(t[0]["checks"])]
icon = open(os.path.join(root, "icon-192.png"), "rb").read()
cases = {"good": {}, "page 500": {"/": (500, b"")}, "page 404": {"/": (404, b"")}, "empty page": {"/": (200, b"<html></html>")},
  "exhibit script 404": {"/doubleslit.js": (404, b"")}, "icon 500": {"/favicon.svg": (500, b"")},
  "og image 404": {"/og.png": (404, b"")}, "og image wrong size": {"/og.png": (200, icon)}, "og image is a web page": {"/og.png": (200, b"<html>")}}
out = {}
for name, b in cases.items():
    broken.clear(); broken.update(b); out[name] = go()
srv.shutdown(); srv.server_close()
out["host down"] = go()
print(json.dumps(out))
`;
  let r;
  try {
    const f = path.join(tmp, 'driver.py'); fs.writeFileSync(f, driver);
    r = spawnSync('python3', ['-B', f, __dirname, path.join(__dirname, '.smoke', 'check-site.py')],
      { encoding: 'utf8', timeout: 120000, env: Object.assign({}, process.env, { CHECK_SITE_CHROME: 'none', PYTHONIOENCODING: 'utf-8', no_proxy: '127.0.0.1' }) });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  let out = null; try { out = JSON.parse(r.stdout); } catch (e) {}
  ok(out, 'smoke live: runs against a local copy of the site (' + ((r.error && r.error.message) || r.stderr.slice(-300)) + ')');
  if (!out) return;
  const g = out.good;
  ok(g[0] === 0 && g[1] === '' && g[2] === 1 && g[3] === 7, 'smoke live: a healthy site passes all 7 checks, live target only (' + g.join(' | ') + ')');
  [['page 500', 2, 'load'], ['page 404', 2, 'load'], ['host down', 2, 'load'], ['empty page', 1, 'text,goal,roadmap,lang,og'],
    ['exhibit script 404', 1, 'assets'], ['icon 500', 1, 'assets'], ['og image 404', 1, 'og'], ['og image wrong size', 1, 'og'], ['og image is a web page', 1, 'og']
  ].forEach(([name, code, want]) => {
    ok(out[name][0] === code && out[name][1] === want, 'smoke live: ' + name + ' → fails "' + want + '" with exit ' + code + ' (got "' + out[name][1] + '", exit ' + out[name][0] + ')');
  });
}

// --- 3. exhibit: changes while a batch streams --------------------------------------------------
function midStream(ok) {
  const count = p => parseInt(p.roles.count.textContent.replace(/,/g, ''), 10);
  const lastUrl = p => S.parseState(p.replaced[p.replaced.length - 1]);
  const streaming = search => { const p = page(search); p.flush(); p.fireBtns[2].fire('click'); p.frame(); p.frame(); return p; };

  // Leftover particles from the old apparatus must not land on the new screen: the link would still
  // rebuild it, but the visitor would see dots they never fired.
  [['one-slit switch', p => p.slitBtns[0].fire('click')],
    ['detector switch', p => { p.roles.detector.checked = true; p.roles.detector.fire('change'); }],
    ['Clear screen', p => p.roles.reset.fire('click')]
  ].forEach(([name, act]) => {
    const p = streaming('?slits=2&n=0&seed=7'), before = count(p);
    act(p); p.flush();
    ok(before > 0 && before < 100 && count(p) === 0, 'mid-stream: ' + name + ' drops the rest of the batch (' + before + ' → ' + count(p) + ')');
    ok(lastUrl(p).n === 0, 'mid-stream: ' + name + ' → the link says 0 particles');
    p.fireBtns[1].fire('click'); p.flush();
    ok(count(p) === 10 && lastUrl(p).n === 10, 'mid-stream: firing still works after ' + name + ' (' + count(p) + ')');
  });

  // The promise of the shared link: what streamed in live is what the link rebuilds, dot for dot.
  const dots = p => p.lastDraw().filter(o => o.op === 'fillRect' && o.args[2] === 2 && o.args[3] === 2).map(o => o.args.join() + o.fill).join(' ');
  ['', '&detector=1'].forEach(d => {
    const live = page('?slits=2&n=0&seed=7' + d); live.flush();
    live.fireBtns[2].fire('click'); live.flush(); live.fireBtns[0].fire('click'); live.flush();
    const again = page(live.replaced[live.replaced.length - 1]); again.flush();
    ok(count(live) === 101 && dots(live).length > 0 && dots(live) === dots(again), 'link: rebuilds the streamed screen dot for dot' + (d && ' (detector on)'));
  });

  const cap = page('?slits=2&n=' + S.MAX_N + '&seed=1'); cap.flush();
  const locked = cap.fireBtns.every(b => b.disabled);
  cap.roles.reset.fire('click'); cap.flush();
  ok(locked && cap.fireBtns.every(b => !b.disabled), 'full screen: Clear screen unlocks the fire buttons');

  const h = page('?slits=2&n=3&seed=1'); h.flush();
  h.win.location.hash = '#slit'; h.fireBtns[0].fire('click'); h.flush();
  ok(/&n=4&seed=1#slit$/.test(h.replaced[h.replaced.length - 1]), 'link: the #fragment survives the URL sync (' + h.replaced[h.replaced.length - 1] + ')');

  const s = page('?slits=2&n=3&seed=1'); s.flush();
  const widths = [1, 2, 3, undefined].map(r => { s.win.devicePixelRatio = r; s.kick(); s.flush(); return s.canvas.width + 'x' + s.canvas.height; });
  ok(widths.join() === '640x400,1280x800,1280x800,640x400', 'canvas: sharp on 2× screens, capped at 2×, safe without devicePixelRatio (' + widths.join() + ')');
}

module.exports = run;
if (require.main === module) {
  let passed = 0, failed = 0;
  run((c, n) => { if (c) passed++; else { failed++; console.error('FAIL ' + n); } });
  console.log(passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}
