// Run with Node 20+ before changing the Pages entry point.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';

const load = path => readFileSync(new URL('../docs/' + path, import.meta.url), 'utf8');
const sha = data => createHash('sha256').update(data).digest('hex');
const main = load('index.html');
const game = load('play/index.html');
const reference = load('b01/index.html');
const legacy = load('b23.html');
assert.equal(sha(game), '3648ae986fa21d0ebd427f92cb4be39b6c6396cac362aefd17ff87ff553f6166');
assert.equal(sha(reference), '1dda26d37f572a1a78bc127e53bdea0168abf1028c9122a68b6828b793ab8a1f');
assert.equal(sha(legacy), 'df2d0d2db7f2cb419964cdadf78d364598958dcf1912d2811eeadcc4e7767f22');
const version = page => page.match(/name="application-version" content="([^"]+)"/)[1];
assert.ok(main.includes('// Pages entry · ' + version(game)));
function shell(page) {
  const css = page.indexOf('AYN Shell Kit');
  const key = page.indexOf('const KEY = "ayn:"');
  const js = page.lastIndexOf('(function', key);
  const end = page.indexOf('global.AynShell={create};', js);
  assert.ok(css >= 0 && js > css && key > js && end > key);
  assert.ok(page.includes('AynShell.create({'));
  return [sha(page.slice(css, page.indexOf('</style>', css))), sha(page.slice(js, end + 25))];
}
assert.deepEqual(shell(game), shell(reference));
const start = main.indexOf('// Pages entry');
const end = main.indexOf('if(!androidHost&&', start);
assert.ok(start > 0 && end > start);
const archivedNavigation = legacy
  .replace("link.href=location.pathname+(pack?'?classic=1':'');",
    "link.href=pack?location.pathname+'?classic=1':new URL('./b23.html',location.href).pathname;")
  .replace('class="modeButton" href="../">Try again', 'class="modeButton" href="../b23.html">Try again');
assert.equal(main.slice(0, start) + main.slice(end), archivedNavigation,
  'Only web routing and links to archived Shuffle may differ from B23');
const router = main.slice(main.lastIndexOf('const androidHost=', start), end) + '{ legacyStart(); }';
const base = 'https://ayn-2024.github.io/WIB/';
function check(start, expected) {
  const location = new URL(start);
  const destinations = [];
  location.replace = url => destinations.push(url);
  runInNewContext(router, { URL, URLSearchParams, location, legacyStart: () => destinations.push(null) }, {timeout: 1000});
  assert.deepEqual(destinations, [expected]);
}
for (const suffix of ['', '?v=119#seed=116', '#seed=1', '?review=0', '?next=//example.org']) {
  check(base + suffix, base + 'play/' + suffix);
}
for (const suffix of ['?classic=1', '?shuffle=0', '?demo=pool', '?review=1', '?stats=1', '?review=1&stats=1#test']) {
  check(base + suffix, null);
}
const linkCode = main.match(/link\.href=pack\?[^;]+;/)[0];
for (const pack of [true, false]) {
  const link = {};
  runInNewContext(linkCode, { link, location: new URL(base + '?classic=1'), URL, pack });
  assert.equal(link.href, pack ? '/WIB/?classic=1' : '/WIB/b23.html');
}
const host = 'https://appassets.androidplatform.net/';
check(host + 'index.html', null);
console.log('PASS', version(game), '• three file digests, AYN shell, 12 entry routes and both legacy links');
