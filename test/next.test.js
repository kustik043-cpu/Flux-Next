'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { once } = require('node:events');
const { setTimeout: pause } = require('node:timers/promises');
const { Store, DEFAULTS } = require('../src/store');
const { parseUri } = require('../src/uri');
const { pingGroup } = require('../src/ping');
const { validate } = require('../src/preferences');
const { SystemProxy, parseProxyState } = require('../src/system-proxy');
const { fetchSubscription } = require('../src/subscription');
const { SingBoxManager, resolveCorePath } = require('../src/singbox');

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flux-next-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  return dir;
}
const sample = (n) =>
  parseUri('vless://11111111-2222-3333-4444-555555555555@127.0.0.1:' + (53100 + n) + '#Test' + n);
async function local(t, callback) {
  const s = http.createServer(callback);
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  t.after(() => {
    s.closeAllConnections();
    s.close();
  });
  return s;
}
test('Refresh keeps selection and favourite even if the order changes', (t) => {
  const dir = temp(t);
  const a = new Store(dir);
  const { subscription } = a.addSubscription('https://example.test/', 'Test', [sample(1), sample(2)]);
  const id = a.servers[1].id;
  a.selectServer(id);
  a.toggleFavorite(id);
  a.refreshSubscription(subscription.id, [sample(2), sample(1), sample(1)]);
  const b = new Store(dir);
  assert.equal(b.servers.length, 2);
  assert.equal(b.selected.id, id);
  assert.equal(b.selected.favorite, true);
  b.removeSubscription(subscription.id);
  assert.equal(b.selectedId, null);
});
test('Malformed profiles are left intact', (t) => {
  const dir = temp(t);
  const file = path.join(dir, 'flux.json');
  fs.writeFileSync(file, '{');
  assert.throws(() => new Store(dir));
  assert.equal(fs.readFileSync(file, 'utf8'), '{');
});
test('Legacy profiles import once, without startup actions or an external binary', (t) => {
  const old = new Store(temp(t)),
    copy = new Store(temp(t));
  old.addServers([sample(0)]);
  old.updateSettings({ autoConnect: true, launchAtLogin: true, listenPort: 5080, corePath: 'invalid' });
  const data = fs.readFileSync(old.file);
  copy.importLegacy(old.file);
  assert.equal(copy.settings.hwid, old.settings.hwid);
  assert.equal(copy.settings.listenPort, 5080);
  assert.equal(copy.settings.autoConnect, false);
  assert.equal(copy.settings.launchAtLogin, false);
  assert.equal(copy.settings.corePath, '');
  assert.throws(() => copy.importLegacy(old.file));
  assert.deepEqual(fs.readFileSync(old.file), data);
});
test('Bad input, conflicting ports and active network changes are rejected', () => {
  const check = (patch, connected) => validate(patch, DEFAULTS.settings, DEFAULTS.settings, connected);
  for (const p of [
    { listenPort: 9090 },
    { clashPort: 65536 },
    { pingInterval: 0 },
    { language: 'zzz' },
    { listenPort: 4000.1 },
    { userAgent: 'test\nmore' }
  ]) {
    assert.throws(() => check(p));
  }
  assert.throws(() => check({ listenPort: 8000 }, true));
  assert.deepEqual(check({ corePath: 'invalid' }), {});
  assert.equal(check({ ipv6: true }).dnsStrategy, 'prefer_ipv6');
});
test('System proxy is restored exactly with a fake registry', async () => {
  const source = parseProxyState(
    'HKEY_CURRENT_USER\\Test\r\n    ProxyEnable    REG_DWORD    0x0\r\n    ProxyServer    REG_SZ    127.0.0.1:8123\r\n'
  );
  assert.equal(source.ProxyServer.value, '127.0.0.1:8123');
  const registry = structuredClone(source);
  const manager = new SystemProxy(
    async () => structuredClone(registry),
    async (k, v) => {
      if (v) registry[k] = v;
      else delete registry[k];
    }
  );
  await manager.enable(6300, 'en');
  assert.equal(registry.ProxyServer.value, '127.0.0.1:6300');
  await manager.restore();
  assert.deepEqual(registry, source);
  await manager.enable(6300, 'en');
  registry.ProxyServer.value = 'other';
  await manager.restore();
  assert.equal(registry.ProxyServer.value, 'other');
  await assert.rejects(manager.enable(6300, 'en'), /active/);
});
test('Failed proxy change rolls back the values already written', async () => {
  const registry = {};
  const manager = new SystemProxy(
    async () => structuredClone(registry),
    async (k, v) => {
      if (k === 'ProxyEnable') throw Error('mock');
      if (v) registry[k] = v;
      else delete registry[k];
    }
  );
  await assert.rejects(manager.enable(6300, 'en'), /mock/);
  assert.deepEqual(registry, {});
});
test('Concurrent ping jobs are bounded and every result is returned', async () => {
  let active = 0,
    peak = 0;
  const results = await pingGroup(
    Array.from({ length: 50 }, (_, i) => sample(i)),
    async () => {
      peak = Math.max(peak, ++active);
      await pause(4);
      active--;
      return 32;
    }
  );
  assert.equal(peak, 12);
  assert.equal(Object.keys(results).length, 50);
});
test('Subscription timer includes stalled response bodies', async (t) => {
  const s = await local(t, (_, res) => {
    res.writeHead(200);
    res.write('incomplete');
  });
  await assert.rejects(
    fetchSubscription('http://127.0.0.1:' + s.address().port, { timeout: 150, lang: 'en' }),
    /timed out/
  );
});
test('Local core respects occupied ports and transfers a local HTTP response', async (t) => {
  const workDir = temp(t);
  const payload = 'local traffic '.repeat(8192);
  const web = await local(t, (_, res) => res.end(payload));
  const engine = new SingBoxManager({ binPath: resolveCorePath(path.resolve(__dirname, '..')), workDir });
  t.after(() => engine.stop());
  const holder = await local(t, () => {}),
    api = await local(t, () => {});
  const options = { listenPort: holder.address().port, clashPort: api.address().port, lang: 'en' };
  await assert.rejects(engine.start(sample(1), options), /busy/);
  assert.equal(engine.running, false);
  await Promise.all([holder, api].map((s) => new Promise((resolve) => s.close(resolve))));
  let received = 0;
  engine.on('traffic', (data) => (received += data.down));
  await engine.start(sample(1), options);
  try {
    assert(engine.running);
    // Send the fixture only after the statistics stream has delivered its first frame.
    await new Promise((ok, fail) => {
      const timeout = setTimeout(() => fail(Error('No initial traffic frame')), 7000);
      engine.once('traffic', () => {clearTimeout(timeout); ok();});
    });
    const result = await new Promise((ok, fail) => {
      const req = http.get(
        {
          host: '127.0.0.1',
          port: options.listenPort,
          path: 'http://127.0.0.1:' + web.address().port + '/',
          headers: { Host: '127.0.0.1:' + web.address().port },
          agent: false,
          timeout: 3500
        },
        (res) => {
          let body = '';
          res.on('data', (d) => (body += d));
          res.on('end', () => ok(body));
          res.on('error', fail);
        }
      );
      req.on('timeout', () => req.destroy(Error('timeout')));
      req.on('error', fail);
    });
    assert.equal(result, payload);
    for (let i = 0; i < 30 && !received; i++) await pause(100);
    assert(received > 0, 'Traffic statistics were not received');
  } finally {
    await engine.stop();
  }
  assert(!engine.running);
  assert.equal(engine.trafficTimer, null);
});
