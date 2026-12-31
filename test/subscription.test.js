'use strict';

const assert = require('node:assert');
const http = require('node:http');
const { fetchSubscription, decodeSubscription } = require('../src/subscription');

const vless =
  'vless://11111111-2222-3333-4444-555555555555@example.com:443?encryption=none&security=tls&sni=example.com&type=ws&path=%2Fws#Node%20A';
const vmessJson = {
  v: '2',
  ps: 'Node B',
  add: 'vm.example.com',
  port: '8443',
  id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  aid: '0',
  scy: 'auto',
  net: 'ws',
  type: 'none',
  host: 'vm.example.com',
  path: '/ws',
  tls: 'tls',
  sni: 'vm.example.com'
};
const vmess = 'vmess://' + Buffer.from(JSON.stringify(vmessJson)).toString('base64');
const links = `${vless}\n${vmess}`;
const encoded = Buffer.from(links).toString('base64');

assert.ok(decodeSubscription(links).includes('vless://'));
assert.ok(decodeSubscription(encoded).includes('vless://'));

let mode = 'base64';
let lastHeaders = {};
const server = http.createServer((req, res) => {
  lastHeaders = req.headers;
  if (req.url === '/bad') {
    res.writeHead(404);
    res.end('nope');
    return;
  }
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end(mode === 'base64' ? encoded : links);
});

(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const fromBase64 = await fetchSubscription(`${base}/sub`, {
    hwid: 'test-hwid-123',
    deviceOs: 'Windows',
    osVersion: '10.0.19045',
    deviceModel: 'Desktop'
  });
  assert.equal(fromBase64.servers.length, 2);
  assert.equal(fromBase64.servers[0].protocol, 'vless');
  assert.equal(fromBase64.servers[1].protocol, 'vmess');
  assert.equal(lastHeaders['x-hwid'], 'test-hwid-123');
  assert.equal(lastHeaders['x-device-os'], 'Windows');
  assert.equal(lastHeaders['x-ver-os'], '10.0.19045');

  mode = 'plain';
  const fromPlain = await fetchSubscription(`${base}/sub`);
  assert.equal(fromPlain.servers.length, 2);
  assert.equal(lastHeaders['x-hwid'], undefined);

  await assert.rejects(() => fetchSubscription(`${base}/bad`), /404/);
  await assert.rejects(() => fetchSubscription('ftp://example.com/sub'), /http/);
  await assert.rejects(() => fetchSubscription('not a url'), /Некорректная/);

  server.close();
  console.log('ok: subscription fetch + decode');
})().catch((error) => {
  server.close();
  console.error(error);
  process.exit(1);
});
