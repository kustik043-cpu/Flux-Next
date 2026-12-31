'use strict';

const crypto = require('node:crypto');
const { tr } = require('./i18n');

const SUPPORTED_SCHEMES = ['vless', 'vmess'];

function newId() {
  return crypto.randomUUID();
}

function decodeBase64(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function splitList(value) {
  if (!value) return [];
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function toBool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function toPort(value, lang) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(tr(lang, 'err.invalidPort'));
  }
  return port;
}

function parseVless(uri, lang) {
  const url = new URL(uri);
  const uuid = decodeURIComponent(url.username);
  if (!uuid) throw new Error(tr(lang, 'err.vlessUuid'));

  const q = url.searchParams;
  const security = (q.get('security') || 'none').toLowerCase();
  const network = (q.get('type') || 'tcp').toLowerCase();
  const host = q.get('host') || '';
  const sni = q.get('sni') || q.get('serverName') || (security !== 'none' ? host : '');

  return {
    id: newId(),
    name: decodeURIComponent(url.hash.replace(/^#/, '')) || `${url.hostname}:${url.port || 443}`,
    protocol: 'vless',
    server: url.hostname,
    port: toPort(url.port || 443, lang),
    uuid,
    flow: q.get('flow') || '',
    security,
    sni,
    fingerprint: q.get('fp') || 'chrome',
    alpn: splitList(q.get('alpn')),
    allowInsecure: toBool(q.get('insecure') || q.get('allowInsecure')),
    realityPublicKey: q.get('pbk') || '',
    realityShortId: q.get('sid') || '',
    network,
    wsPath: q.get('path') || '/',
    wsHost: host,
    grpcServiceName: q.get('serviceName') || '',
    headerType: q.get('headerType') || 'none',
    raw: uri
  };
}

function parseVmess(uri, lang) {
  const payload = uri.slice('vmess://'.length).trim();
  let json;
  try {
    json = JSON.parse(decodeBase64(payload));
  } catch {
    throw new Error(tr(lang, 'err.vmessParse'));
  }

  if (!json || !json.add || !json.id) {
    throw new Error(tr(lang, 'err.vmessAddr'));
  }

  const tls = String(json.tls || '').toLowerCase();
  const network = String(json.net || 'tcp').toLowerCase();
  const host = json.host || '';

  return {
    id: newId(),
    name: json.ps || `${json.add}:${json.port}`,
    protocol: 'vmess',
    server: json.add,
    port: toPort(json.port || 443, lang),
    uuid: json.id,
    alterId: Number(json.aid || 0),
    vmessSecurity: json.scy || 'auto',
    flow: '',
    security: tls === 'tls' || tls === 'reality' ? tls : 'none',
    sni: json.sni || host || json.add,
    fingerprint: json.fp || 'chrome',
    alpn: splitList(json.alpn),
    allowInsecure: false,
    realityPublicKey: '',
    realityShortId: '',
    network,
    wsPath: json.path || '/',
    wsHost: host,
    grpcServiceName: json.path || '',
    headerType: json.type || 'none',
    raw: uri
  };
}

function parseUri(uri, lang = 'ru') {
  if (typeof uri !== 'string') throw new Error(tr(lang, 'err.uriNotString'));
  const trimmed = uri.trim();
  if (!trimmed.includes('://')) throw new Error(tr(lang, 'err.unsupportedScheme', { scheme: '?' }));
  const scheme = trimmed.slice(0, trimmed.indexOf('://')).toLowerCase();

  if (!SUPPORTED_SCHEMES.includes(scheme)) {
    throw new Error(tr(lang, 'err.unsupportedScheme', { scheme: scheme || '?' }));
  }

  return scheme === 'vless' ? parseVless(trimmed, lang) : parseVmess(trimmed, lang);
}

function parseMany(text, lang = 'ru') {
  const parsed = [];
  const failed = [];
  const lines = String(text || '')
    .split(/[\r\n\s]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    try {
      parsed.push(parseUri(line, lang));
    } catch (error) {
      failed.push({ uri: line, error: error.message });
    }
  }

  return { parsed, failed };
}

module.exports = { parseUri, parseMany, decodeBase64 };
