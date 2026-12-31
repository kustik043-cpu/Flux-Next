'use strict';

const assert = require('node:assert');
const { parseUri, parseMany } = require('../src/uri');
const { buildConfig } = require('../src/singbox');

function b64(value) {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64');
}

const vlessReality =
  'vless://11111111-2222-3333-4444-555555555555@example.com:443?encryption=none&security=reality&sni=example.com&fp=chrome&pbk=PUBKEY&sid=ab12&flow=xtls-rprx-vision&type=tcp#Reality%20Node';
const vless = parseUri(vlessReality);
assert.equal(vless.protocol, 'vless');
assert.equal(vless.server, 'example.com');
assert.equal(vless.port, 443);
assert.equal(vless.security, 'reality');
assert.equal(vless.realityPublicKey, 'PUBKEY');
assert.equal(vless.realityShortId, 'ab12');
assert.equal(vless.flow, 'xtls-rprx-vision');
assert.equal(vless.name, 'Reality Node');

const vmessJson = {
  v: '2',
  ps: 'VMess WS',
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
const vmess = parseUri('vmess://' + b64(vmessJson));
assert.equal(vmess.protocol, 'vmess');
assert.equal(vmess.port, 8443);
assert.equal(vmess.network, 'ws');
assert.equal(vmess.security, 'tls');
assert.equal(vmess.wsPath, '/ws');

const many = parseMany(`${vlessReality}\nnot-a-uri\nvmess://${b64(vmessJson)}`);
assert.equal(many.parsed.length, 2);
assert.equal(many.failed.length, 1);

const config = buildConfig(vless, { listenPort: 2080, clashPort: 9090 });
const outbound = config.outbounds.find((item) => item.tag === 'proxy');
assert.equal(outbound.type, 'vless');
assert.equal(outbound.tls.reality.public_key, 'PUBKEY');
assert.equal(outbound.tls.utls.fingerprint, 'chrome');
assert.equal(config.inbounds[0].listen_port, 2080);
assert.equal(config.experimental.clash_api.external_controller, '127.0.0.1:9090');

const wsConfig = buildConfig(vmess);
const wsOutbound = wsConfig.outbounds.find((item) => item.tag === 'proxy');
assert.equal(wsOutbound.transport.type, 'ws');
assert.equal(wsOutbound.transport.path, '/ws');
assert.equal(wsOutbound.transport.headers.Host, 'vm.example.com');

const directConfig = buildConfig(vless, {
  proxyMode: 'direct',
  bypassLan: false,
  allowLan: true,
  ipv6: true,
  dnsRemote: '9.9.9.9'
});
assert.equal(directConfig.route.final, 'direct');
assert.equal(directConfig.inbounds[0].listen, '0.0.0.0');
assert.equal(directConfig.dns.servers[0].server, '9.9.9.9');
assert.equal(directConfig.dns.strategy, 'prefer_ipv6');
assert.equal(
  directConfig.route.rules.some((rule) => rule.ip_is_private),
  false
);

console.log('ok: uri parser + config generator');
