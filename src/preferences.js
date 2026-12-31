'use strict';
const numeric = {
  listenPort: [1024, 65535],
  clashPort: [1024, 65535],
  pingInterval: [15, 3600],
  subscriptionTimeout: [5, 120],
  subscriptionUpdateInterval: [1, 168],
  snowIntensity: [0.2, 3]
};
const choices = {
  wallpaper: ['tokyo', 'london', 'newyork', 'shanghai', 'moscow', 'mountains'],
  theme: ['auto', 'dark', 'light', 'ocean', 'dusk'],
  language: ['ru', 'en'],
  proxyMode: ['global', 'direct', 'rule'],
  dnsStrategy: ['prefer_ipv6', 'prefer_ipv4', 'ipv6_only', 'ipv4_only'],
  logLevel: ['trace', 'debug', 'info', 'warn', 'error', 'fatal']
};
const networkKeys = new Set([
  'listenPort',
  'clashPort',
  'systemProxy',
  'allowLan',
  'proxyMode',
  'bypassLan',
  'ipv6',
  'dnsRemote',
  'dnsStrategy',
  'logLevel',
  'corePath'
]);
function validate(patch, current, defaults, locked = false, importing = false) {
  const clean = {};
  const ru = current.language !== 'en';
  for (const [k, v] of Object.entries(patch || {})) {
    if (!Object.hasOwn(defaults, k) || k === 'corePath') continue;
    if (locked && networkKeys.has(k)) throw Error(ru ? 'Сначала отключитесь' : 'Disconnect first');
    let valid = typeof v === typeof defaults[k];
    if (numeric[k]) {
      const [min, max] = numeric[k];
      valid &&= v >= min && v <= max && (k === 'snowIntensity' || Number.isInteger(v));
    }
    if (choices[k]) valid &&= choices[k].includes(v);
    if (k === 'accent') valid &&= /^#[a-f0-9]{6}$/i.test(v);
    if (typeof v === 'string') valid &&= !!v.trim() && v.length <= 512 && !/[\n\r\0]/.test(v);
    if (valid) clean[k] = v;
    else if (!importing) throw Error(ru ? 'Проверьте значение параметра' : 'Check the setting value');
  }
  if ('dnsStrategy' in clean) clean.ipv6 = ['prefer_ipv6', 'ipv6_only'].includes(clean.dnsStrategy);
  else if ('ipv6' in clean) clean.dnsStrategy = clean.ipv6 ? 'prefer_ipv6' : 'prefer_ipv4';
  const next = { ...current, ...clean };
  if (next.listenPort === next.clashPort) {
    if (importing) {
      clean.listenPort = defaults.listenPort;
      clean.clashPort = defaults.clashPort;
    } else throw Error(ru ? 'Для прокси и API нужны разные порты' : 'Proxy and API ports must differ');
  }
  return clean;
}
module.exports = { validate, networkKeys };
