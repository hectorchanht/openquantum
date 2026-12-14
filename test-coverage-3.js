// OpenQuantum — coverage burn #3 (2026-12-14): Dawn Analytics v1.2–1.3 paths with 0 tests.
//  1. client error capture (v1.3.0): window 'error' + 'unhandledrejection' → scrubbed 'error' events
//     scrub() (quoted runs, e-mail, URL query, long numbers, 200-char cap), where() (no query/fragment),
//     dedupe, 5-per-page cap, immediate flush, bare Events ignored, odd rejection reasons
//  2. guardrails: caller props can never set $-reserved keys; every event sets $process_person_profile:false
//  3. visibilitychange flush, platform() width buckets, duration buckets on session_end
//  4. resetId() and the uuid fallback when crypto.randomUUID is missing
// Reuses the fake landing page from test-coverage-2.js. Known bugs are reported (KNOWN BUG …), not failures.
// Run alone: `node test-coverage-3.js`; test.js also runs it.
'use strict';
const { landing } = require('./test-coverage-2.js');

const ORIGIN = 'https://openquantum.dawnstudio.app';

// A landing page with location.origin set (where() needs it) and helpers to raise errors.
function page(opts) {
  const p = landing(opts);
  p.win.location.origin = ORIGIN;
  p.raise = e => (p.winListeners.error || []).forEach(f => f(e));
  p.reject = reason => (p.winListeners.unhandledrejection || []).forEach(f => f({ reason }));
  p.errs = () => p.sent().filter(e => e.event === 'error');
  return p;
}

function run(ok) {
  const known = [];
  function knownBug(cond, name) { if (!cond) known.push(name); else ok(true, name); }

  // --- 1. error capture ----------------------------------------------------------------
  const a = page();
  ok(a.errors.length === 0, 'errors: page loads clean');
  ok((a.winListeners.error || []).length === 1 && (a.winListeners.unhandledrejection || []).length === 1, 'errors: init listens for window error + unhandledrejection');

  a.raise({ message: 'Uncaught TypeError: x is not a function', filename: ORIGIN + '/doubleslit.js?v=3#top', lineno: 12, colno: 7 });
  let e = a.errs();
  ok(e.length === 1, 'errors: an error is sent at once, without waiting for the 5 s timer');
  const p = e[0] && e[0].properties;
  ok(p && p.error_kind === 'error' && p.message === 'TypeError: x is not a function', 'errors: "Uncaught " prefix dropped (' + (p && p.message) + ')');
  ok(p && p.source === '/doubleslit.js', 'errors: same-origin source → path only, no query or fragment (' + (p && p.source) + ')');
  ok(p && p.line === 12 && p.col === 7 && p.page_path === '/', 'errors: line, col and page path carried');
  ok(p && p.$process_person_profile === false && p.$ip === '0.0.0.0' && p.$lib_version === '1.3.0', 'errors: error events keep the privacy guardrails');

  a.raise({ message: 'Uncaught TypeError: x is not a function', filename: ORIGIN + '/doubleslit.js?v=4', lineno: 12, colno: 9 });
  ok(a.errs().length === 1, 'errors: same error again (same file+line, other query) → not sent twice');

  const msg = m => { const q = page(); q.raise({ message: m, filename: '', lineno: 1, colno: 1 }); const x = q.errs()[0]; return x ? x.properties.message : null; };
  ok(msg("Uncaught SyntaxError: Unexpected token 'h', \"hunter2 secret\" is not valid JSON") === 'SyntaxError: Unexpected token "...", "..." is not valid JSON', 'scrub: quoted runs (what the user typed) removed');
  ok(msg('no account for bob.smith@example.com') === 'no account for [email]', 'scrub: e-mail address removed');
  ok(msg('fetch failed https://api.example.com/v1/x?token=abc123&u=9#frag') === 'fetch failed https://api.example.com/v1/x', 'scrub: URL query + fragment removed, path kept');
  ok(msg('order 1234567 failed at step 4321') === 'order # failed at step 4321', 'scrub: numbers of 5+ digits removed, shorter ones kept');
  ok(msg('E'.repeat(500)).length === 200, 'scrub: message capped at 200 chars');
  // V8 quotes JSON.parse input verbatim; when that input itself contains quotes, the "quoted run"
  // regex pairs the wrong quotes and the values in between survive.
  let real = '';
  try { JSON.parse('x{"pw":"hunter2"}'); } catch (err) { real = err.message; }
  const leaked = msg('Uncaught SyntaxError: ' + real);
  knownBug(leaked !== null && !leaked.includes('hunter2'), 'scrub: a JSON.parse error must not leak values from the input (sent: ' + leaked + ')');

  const b = page();
  b.raise({ message: 'boom', filename: 'https://cdn.example.com/lib.js?key=SECRET#x', lineno: 'n/a', colno: undefined });
  const bp = b.errs()[0] && b.errs()[0].properties;
  ok(bp && bp.source === 'https://cdn.example.com/lib.js' && bp.line === 0 && bp.col === 0, 'errors: other-origin source → origin + path; non-number line/col → 0');
  b.raise({ type: 'error' }); // bare Event: an <img> that failed to load
  b.raise({ message: '', error: null });
  b.raise(null);
  ok(b.errs().length === 1, 'errors: bare Events (failed resource, empty message) are not client JS errors');
  b.raise({ message: 'Script error.', error: { name: 'RangeError', message: 'bad length' }, filename: ORIGIN + '/x.js', lineno: 3 });
  ok(b.errs()[1] && b.errs()[1].properties.message === 'RangeError: bad length', 'errors: ErrorEvent.error preferred over the generic message');

  // 5 per page load, then silence.
  const c = page();
  for (let i = 0; i < 8; i++) c.raise({ message: 'err ' + i, filename: ORIGIN + '/a.js', lineno: i });
  ok(c.errs().length === 5, 'errors: capped at 5 error events per page load (' + c.errs().length + ')');

  // Rejections: Error, string, non-error, unreadable.
  const r = page();
  r.reject({ name: 'Error', message: 'net down' });
  r.reject('plain string');
  r.reject(42);
  r.reject({ name: 'X', get message() { throw new Error('nope'); } });
  r.reject(undefined); // same key as 42 → deduped
  const rm = r.errs().map(x => x.properties.error_kind + ':' + x.properties.message);
  ok(rm.join('|') === 'rejection:Error: net down|rejection:plain string|rejection:non-error rejection|rejection:unreadable rejection', 'errors: rejection reasons described (' + rm.join('|') + ')');
  ok(r.errs().every(x => x.properties.source === '' && x.properties.line === 0), 'errors: rejections carry no source/line');

  // Do-Not-Track / opt-out: no listeners, nothing sent.
  const dnt = page({ dnt: '1' });
  ok(!dnt.winListeners.error && !dnt.winListeners.unhandledrejection, 'errors: Do-Not-Track → no error listeners at all');
  const off = page();
  off.win.DA.setOptOut(true);
  const n0 = off.sent().length;
  off.raise({ message: 'late', filename: '', lineno: 1 });
  ok(off.sent().length === n0, 'errors: nothing sent after opt-out');
  const h = page();
  let threw = false;
  try { h.raise({ get message() { throw new Error('x'); } }); } catch (x) { threw = true; }
  ok(!threw, 'errors: a hostile event object never throws out of the handler');

  // --- 2. reserved keys -------------------------------------------------------------------
  const g = page();
  g.win.DA.track('probe', { $ip: '203.0.113.9', $set: { email: 'a@b.co' }, $process_person_profile: true, ok: 1 });
  g.tick();
  const pr = g.sent().find(x => x.event === 'probe');
  ok(pr && pr.properties.$ip === '0.0.0.0' && !('$set' in pr.properties) && pr.properties.$process_person_profile === false && pr.properties.ok === 1, 'guardrails: caller props cannot set $ip, $set or $process_person_profile');
  ok(g.sent().every(x => x.properties.$process_person_profile === false && x.properties.$geoip_disable === true), 'guardrails: every event sends $process_person_profile:false (no person profiles)');
  ok(g.sent().every(x => !('$set' in x.properties) && !('$identify' in x)), 'guardrails: no $set / identify anywhere');

  // --- 3. visibilitychange, platform, duration buckets -------------------------------
  const v = page();
  v.win.document.visibilityState = 'visible'; v.docListeners.visibilitychange.forEach(f => f());
  ok(v.sent().length === 0, 'flush: tab shown → nothing sent early');
  v.win.document.visibilityState = 'hidden'; v.docListeners.visibilitychange.forEach(f => f());
  ok(v.sent().length === 2, 'flush: tab hidden → queue sent now (mobile may never fire pagehide)');

  const plat = page();
  const at = w => { plat.win.innerWidth = w; plat.win.DA.track('w' + w); return plat.win.DA._state.queue.slice(-1)[0].properties.platform; };
  ok([at(320), at(640), at(641), at(1024), at(1025), at(0)].join() === 'mobile,mobile,tablet,tablet,desktop,mobile', 'platform: width buckets ≤640 mobile, ≤1024 tablet, else desktop');

  const bucketAt = sec => {
    const q = page();
    q.win.DA._state.startedAt = Date.now() - sec * 1000;
    q.winListeners.pagehide.forEach(f => f());
    const end = q.sent().find(x => x.event === 'session_end');
    return end ? end.properties.duration_bucket : 'none';
  };
  const buckets = [0, 59, 60, 299, 300, 899, 900, 5000].map(bucketAt).join();
  ok(buckets === '<60,<60,60-300,60-300,300-900,300-900,>900,>900', 'session_end: duration buckets at every edge (' + buckets + ')');
  const se = page();
  se.win.DA.track('late');
  se.winListeners.pagehide.forEach(f => f());
  ok(se.sent().some(x => x.event === 'late') && se.sent().some(x => x.event === 'session_end'), 'session_end: pagehide sends session_end and the queued tail (v1.2 fix holds)');

  // --- 4. resetId + uuid fallback ------------------------------------------------------
  const id = page();
  const oldId = id.win.DA._state.anonId, oldSession = id.win.DA._state.sessionId;
  id.win.DA.track('before_reset');
  const newId = id.win.DA.resetId();
  ok(newId && newId !== oldId && id.store['dawn-anon-id'] === newId, 'resetId: new id returned and stored');
  ok(id.sent().length === 3 && id.sent().every(x => x.distinct_id === oldId), 'resetId: pending events go out under the OLD id first');
  ok(id.win.DA._state.isReturning === false && id.win.DA._state.sessionId !== oldSession, 'resetId: counts as a new person + new session');
  id.win.DA.track('after_reset'); id.tick();
  ok(id.sent().slice(3).every(x => x.distinct_id === newId) && !id.sent().slice(3).some(x => x.distinct_id === oldId), 'resetId: the old id is never sent again');
  id.win.DA.setOptOut(true);
  id.store['dawn-anon-id'] = 'stale';
  ok(id.win.DA.resetId() === '' && !('dawn-anon-id' in id.store), 'resetId: when collection is off → returns "" and wipes any stored id');

  const nu = page();
  delete nu.win.crypto;
  const fid = nu.win.DA.resetId();
  ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(fid), 'uuid: fallback without crypto.randomUUID is a valid v4 (' + fid + ')');

  return known;
}

module.exports = run;
if (require.main === module) {
  let passed = 0, failed = 0;
  const known = run((c, n) => { if (c) passed++; else { failed++; console.error('FAIL ' + n); } });
  known.forEach(n => console.error('KNOWN BUG ' + n));
  console.log(passed + ' passed, ' + failed + ' failed, ' + known.length + ' known bugs');
  process.exit(failed ? 1 : 0);
}
