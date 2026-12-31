'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { install } = require('../src/core-install');
const { DEFAULTS } = require('../src/store');
const { fetchSubscription } = require('../src/subscription');

test('Profile and engine stay outside release resources', () => {
  const pkg = require('../package.json');
  assert.equal(pkg.version, require('../package-lock.json').packages[''].version);
  assert.deepEqual(pkg.build.extraResources, ['LICENSE', 'THIRD_PARTY.md', 'PRIVACY.md']);
  assert.equal(DEFAULTS.settings.hwidEnabled, false);
});
test('Reject mismatched downloads before extraction and leave existing files alone', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flux-check-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const fake = async () => new Response('invalid');
  await assert.rejects(install(dir, fake), /checksum/);
  assert.deepEqual(fs.readdirSync(dir), []);
  const exe = path.join(dir, 'sing-box.exe');
  fs.writeFileSync(exe, 'original');
  await assert.rejects(install(dir, fake), /checksum/);
  assert.equal(fs.readFileSync(exe, 'utf8'), 'original');
});
async function serve(t, handler) {
  const server = http.createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return 'http://127.0.0.1:' + server.address().port;
}
test('Subscription redirects to a different origin omit device headers', async (t) => {
  let seen;
  const dest = await serve(t, (req, res) => {
    seen = req.headers;
    res.end('vless://11111111-2222-3333-4444-555555555555@127.0.0.1:443#test');
  });
  const start = await serve(t, (req, res) => {
    res.writeHead(302, { Location: dest });
    res.end();
  });
  await fetchSubscription(start, { hwid: 'sample', userAgent: 'private-agent' });
  assert.equal(seen['x-hwid'], undefined);
  assert.equal(seen['x-device-os'], undefined);
  assert.notEqual(seen['user-agent'], 'private-agent');
});
test('Server error bodies are excluded from messages', async (t) => {
  const url = await serve(t, (_, res) => {
    res.writeHead(403);
    res.end('private-value');
  });
  await assert.rejects(
    fetchSubscription(url),
    (e) => /403/.test(e.message) && !/private-value/.test(e.message)
  );
});
