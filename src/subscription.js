'use strict';

const { parseMany } = require('./uri');
const { tr } = require('./i18n');

const USER_AGENT = 'Flux-Next/0.5';

function decodeSubscription(body, lang = 'ru') {
  const text = String(body || '').trim();
  if (!text) throw new Error(tr(lang, 'err.subEmpty'));

  if (text.includes('://')) return text;

  const normalized = text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const decoded = Buffer.from(padded, 'base64').toString('utf8');
  if (decoded.includes('://')) return decoded;

  throw new Error(tr(lang, 'err.subFormat'));
}

async function fetchSubscription(url, options = {}) {
  const { timeout = 15000, hwid, deviceOs, osVersion, deviceModel, userAgent, lang = 'ru' } = options;

  let parsedUrl;
  try {
    parsedUrl = new URL(String(url || '').trim());
  } catch {
    throw new Error(tr(lang, 'err.subInvalidUrl'));
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error(tr(lang, 'err.subProtocol'));
  }

  const headers = { 'User-Agent': userAgent || USER_AGENT, Accept: '*/*' };
  if (hwid) {
    headers['x-hwid'] = hwid;
    headers['x-device-os'] = deviceOs || process.platform;
    headers['x-ver-os'] = osVersion || '';
    headers['x-device-model'] = deviceModel || 'Desktop';
    headers['x-app-version'] = require('../package.json').version;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let response, body;
  try {
    // Device metadata is scoped to the original subscription origin.
    let current = parsedUrl;
    for (let hops = 0; ; hops++) {
      response = await fetch(current, { headers, redirect: 'manual', signal: controller.signal });
      const location = response.headers.get('location');
      if (![301, 302, 303, 307, 308].includes(response.status) || !location) break;
      await response.body?.cancel();
      if (hops >= 5) throw Error('Redirect limit');
      const next = new URL(location, current);
      if (
        !['https:', 'http:'].includes(next.protocol) ||
        (current.protocol === 'https:' && next.protocol !== 'https:')
      )
        throw Error('Invalid redirect');
      if (current.origin !== next.origin) {
        for (const header of Object.keys(headers)) if (header.startsWith('x-')) delete headers[header];
        headers['User-Agent'] = USER_AGENT;
      }
      current = next;
    }
    const parts = [];
    let size = 0;
    for await (const part of response.body || []) {
      size += part.byteLength;
      if (size > 8 * 1024 * 1024) throw Error('8 MiB limit');
      parts.push(part);
    }
    body = Buffer.concat(parts).toString('utf8');
  } catch (error) {
    if (error.name === 'AbortError') throw new Error(tr(lang, 'err.subTimeout'));
    throw new Error(tr(lang, 'err.subFetch', { message: error.message }));
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) throw new Error(tr(lang, 'err.subStatus', { status: response.status, detail: '' }));

  const content = decodeSubscription(body, lang);
  const { parsed, failed } = parseMany(content, lang);
  if (!parsed.length) {
    throw new Error(tr(lang, 'err.subNoConfigs'));
  }

  return { servers: parsed, failed };
}

module.exports = { fetchSubscription, decodeSubscription };
