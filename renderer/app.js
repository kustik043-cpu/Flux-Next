'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const { t, setLanguage } = window.fluxI18n;
const bridge = window.api;
const icons = {
  picture:
    'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 3 3 5-6 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  check: 'M5 12l4 4 10-10',
  chevron: 'M6 9l6 6 6-6',
  home: 'M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z',
  servers:
    'M5 3h14q2 0 2 2v3q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM5 14h14q2 0 2 2v3q0 2-2 2H5q-2 0-2-2v-3q0-2 2-2ZM7 6.5h.3M7 17.5h.3',
  logs: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm2 5 3 3-3 3m6 0h4',
  settings:
    'M9.5 3 10 2h4l.8 2.5 2 .9 2.3-1 2.2 3.8-1.9 1.8v4l1.9 1.8-2.2 3.8-2.3-1-2 .9L14 22h-4l-.8-2.5-2-.9-2.3 1-2.2-3.8L4.6 14v-4L2.7 8.2l2.2-3.8 2.3 1 2-.9Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  cpu: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10Z',
  power: 'M12 3v9M6.3 5.7a9 9 0 1 0 11.4 0',
  min: 'M4 12h16',
  max: 'M5 5h14v14H5z',
  close: 'M5 5l14 14m0-14L5 19',
  shield: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2Q3 12 12 22 21 12 12 2',
  signal: 'M4 19v-3m5 3v-7m5 7V8m5 11V4',
  route: 'M8 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M8 6h9.5a3 3 0 0 1 0 6h-11a3 3 0 0 0 0 6H21m-3-3 3 3-3 3',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  right: 'M9 6l6 6-6 6',
  down: 'M12 4v16m-6-6 6 6 6-6',
  up: 'M12 20V4m-6 6 6-6 6 6',
  add: 'M5 12h14M12 5v14',
  link: 'M9 15l6-6M7.5 11l-3 3a4.25 4.25 0 0 0 6 6l3-3M10.5 7l3-3a4.25 4.25 0 0 1 6 6l-3 3',
  clip: 'M9 5H5v16h14V5h-4M9 3h6v4H9Z',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  star: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  trash: 'M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7',
  refresh: 'M20 11a8 8 0 1 0-2 7M20 5v6h-6'
};
const svg = (k) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
for (const e of $$('[data-icon]')) e.innerHTML = svg(e.dataset.icon);
function el(tag, cls = '', text = '') {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}
function iconButton(name, key, handler) {
  const button = el('button', 'icon-btn');
  button.innerHTML = svg(name);
  button.title = t(key);
  button.setAttribute('aria-label', button.title);
  button.onclick = handler;
  return button;
}
const scene = createScene($('#scene'), $('#snow'));
const dark = matchMedia('(prefers-color-scheme:dark)'),
  reduce = matchMedia('(prefers-reduced-motion: reduce)');
let app,
  view = 'home',
  tab = 'general',
  favorites = false,
  errorsOnly = false,
  toastTimer,
  subTimer,
  pingTimer;
const logs = [],
  latencies = new Map(),
  badges = new Map(),
  pending = new Set();
let samples = [],
  rate = { up: 0, down: 0 };
const blocked = () => app.state.status !== 'disconnected';
const selected = () => app.servers.find((s) => s.id === app.state.selectedId);
function toast(text) {
  const e = $('#toast');
  e.textContent = text;
  e.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (e.hidden = true), 4400);
}
function ask(title, desc, action) {
  const q = $('#confirm');
  $('#question').textContent = t(title);
  $('#details').textContent = desc;
  $('#yes').textContent = t(action);
  q.returnValue = '';
  q.showModal();
  $('#cancel').focus();
  return new Promise((resolve) => {
    q.onclose = () => resolve(q.returnValue === 'yes');
  });
}
function translate() {
  setLanguage(app.settings.language);
  $('#pref-query').setAttribute('aria-label', t('pref.search'));
  for (const b of $$('.nav-item')) b.title = t('nav.' + b.dataset.view);
  for (const [attr, prop] of [
    ['i18n', 'textContent'],
    ['i18nTitle', 'title'],
    ['i18nPlaceholder', 'placeholder'],
    ['i18nHtml', 'innerHTML']
  ]) {
    for (const e of $$('[data-i18n] ,[data-i18n-title],[data-i18n-placeholder],[data-i18n-html]')) {
      if (e.dataset[attr]) e[prop] = t(e.dataset[attr]);
    }
  }
  for (const b of $$('button[title]')) b.setAttribute('aria-label', b.title);
  if (!app.canLaunch) $('#launchAtLogin').parentElement.querySelector('small').textContent = t('new.install');
  for (const field of $$('.dialog-body input,textarea')) field.setAttribute('aria-label', field.placeholder);
}
const backgrounds = ['tokyo', 'london', 'newyork', 'shanghai', 'moscow', 'mountains'];
function applyWallpaper(s) {
  const key = backgrounds.includes(s.wallpaper) ? s.wallpaper : 'tokyo';
  const photo = $('#city-photo');
  photo.hidden = key === 'mountains';
  if (!photo.hidden && photo.dataset.city !== key) {
    photo.src = '../assets/cities/' + key + '.png';
    photo.dataset.city = key;
  }
  document.body.dataset.wallpaper = key;
  for (const button of $$('button[data-wallpaper]')) {
    button.setAttribute('aria-pressed', String(button.dataset.wallpaper === key));
  }
  $('#pref-city strong').textContent = t('wall.' + key);
  const preview = $('#pref-city img');
  preview.hidden = photo.hidden;
  if (!photo.hidden && preview.src !== photo.src) preview.src = photo.src;
  $('#wall-btn').title = t('wall.title') + ' · ' + t('wall.' + key);
}
function appearance() {
  const s = app.settings,
    theme = s.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : s.theme;
  const root = document.documentElement;
  root.dataset.theme = theme;
  applyWallpaper(s);
  root.style.setProperty(
    '--city-accent',
    s.accent === '#9580FF' ? '#ffb482' : 'color-mix(in srgb,' + s.accent + ',white 26%)'
  );
  const light = theme === 'light';
  const base = s.accent === '#9580FF' ? { ocean: '#40d2c4', dusk: '#ffa37e' }[theme] || s.accent : s.accent;
  root.style.setProperty('--accent', `color-mix(in srgb,${base},${light ? 'black 36%' : 'white 22%'})`);
  root.style.setProperty('--hot', `color-mix(in srgb,${base},${light ? 'black 32%' : 'white 9%'})`);
  root.style.setProperty('--ink', light ? '#fff' : '#100f1b');
  $('#theme-toggle i').innerHTML = svg(light ? 'moon' : 'sun');
  for (const key of ['accent', 'theme', 'language']) {
    for (const b of $$(`button[data-${key}]`)) {
      const on = b.dataset[key] === s[key];
      if (key === 'accent' && b.dataset.accent === '#9580FF') {
        b.style.setProperty('--swatch', { ocean: '#40d2c4', dusk: '#ffa37e' }[theme] || '#9580FF');
        b.title = t('new.default');
        b.setAttribute('aria-label', b.title);
      }
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }
  document.body.classList.toggle('compact', s.compact);
  document.body.classList.toggle('no-anim', !s.animations || reduce.matches);
  document.body.classList.toggle('hide-stats', !s.showStats);
  scene(
    theme,
    !!(s.snowEnabled && s.animations && !reduce.matches && !document.hidden && view === 'home'),
    s.snowIntensity
  );
}
function switchView(next, section) {
  view = next;
  document.body.dataset.page = next;
  for (const btn of $$('.nav-item')) btn.classList.toggle('active', btn.dataset.view === view);
  for (const e of $$('.view')) e.classList.toggle('active', e.id === 'view-' + view);
  $('#content').scrollTop = 0;
  if (section) switchTab(section);
  appearance();
  renderStatus();
  if (view === 'logs') renderLogs();
  if (view === 'servers') servers();
  else if (badges.size) {
    badges.clear();
    $('#server-list').replaceChildren();
  }
}
function switchTab(name) {
  tab = name;
  $('#lock-note').hidden = !blocked() || !['connection', 'advanced'].includes(tab);
  for (const e of $$('.settings-tab')) {
    e.setAttribute('aria-pressed', String(e.dataset.tab === tab));
    e.classList.toggle('active', e.dataset.tab === tab);
  }
  for (const e of $$('.settings-pane')) e.classList.toggle('active', e.dataset.pane === tab);
  $('#content').scrollTop = 0;
}
function bytes(n, perSecond = false) {
  const index = n >= 1073741824 && !perSecond ? 3 : n >= 1048576 || !perSecond ? 2 : 1;
  const unit = t(index === 3 ? 'units.gb' : perSecond ? (index === 2 ? 'speed.mb' : 'speed.kb') : 'units.mb');
  const value = n ? (n / 1024 ** index).toFixed(index === 3 ? 2 : 1) : '0';
  return { value, unit };
}
function stats(clockOnly = false) {
  if (view !== 'home' || document.hidden || !app.settings.showStats) return;
  const n = app.state.startedAt ? Math.max(0, Math.floor((Date.now() - app.state.startedAt) / 1000)) : 0;
  $('#uptime').textContent = [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((k) => String(k).padStart(2, '0'))
    .join(':');
  if (clockOnly) return;
  const max = Math.max(1024, ...samples.map((p) => Math.max(p.down, p.up)));
  for (const key of ['up', 'down']) {
    const total = bytes(app.state.totals?.[key] || 0),
      speed = bytes(rate[key], true);
    $('#total-' + key).textContent = total.value + ' ' + total.unit;
    const value = $('#speed-' + key);
    value.textContent = speed.value;
    value.nextElementSibling.textContent = speed.unit;
    $('#mini-' + key).textContent = speed.value + ' ' + speed.unit;
    if (!$('#charts').open) continue;
    const points = Array.from(
      { length: 60 },
      (_, i) =>
        `${((i * 400) / 59).toFixed(2)} ${(59 - (56 * (samples[i - 60 + samples.length]?.[key] || 0)) / max).toFixed(2)}`
    );
    const d = 'M' + points.join(' L');
    $('#area-' + key).setAttribute('d', d + ' V62 H0 Z');
    $('#line-' + key).setAttribute('d', d);
  }
}
function delay(id, node) {
  const value = latencies.get(id);
  const title =
    value == null
      ? latencies.has(id)
        ? t('new.noPing')
        : t('server.latencyNone')
      : t('server.latency', { value });
  node.textContent = title;
  const target = node.id === 'latency' ? node.parentElement : node;
  target.className =
    (target.id ? '' : 'latency ') + (value == null ? '' : value < 120 ? 'good' : value < 300 ? 'mid' : 'bad');
}
const canCopy = () => app.legacy && !app.servers.length && !app.subscriptions.length;
function renderStatus() {
  const s = app.settings,
    state = app.state.status,
    server = selected();
  document.body.dataset.status = state;
  $('#page-title').textContent = t(`view.${view}.title`);
  $('#status-pill').hidden = view === 'home';
  $('#status-pill span').textContent = t('status.' + state);
  const mode = s.proxyMode === 'direct' ? 'direct' : s.systemProxy ? 'system' : 'local';
  $('#mode-label').textContent = t('new.' + mode);
  $('#mode-name').textContent = t(
    'settings.mode' + { direct: 'Direct', global: 'Global', rule: 'Rule' }[s.proxyMode]
  );
  $('#hero-status').textContent = t('status.' + state);
  $('#hero-text').textContent = server
    ? t('new.' + mode + 'Hint', { port: s.listenPort })
    : t(canCopy() ? 'new.welcome' : 'new.first');
  $('#power-label').textContent = server
    ? t('power.' + state + '.label')
    : t(canCopy() ? 'new.import' : 'new.add');
  $('#power i').innerHTML = svg(server ? 'power' : canCopy() ? 'down' : 'add');
  if (server && !app.core.found && !blocked()) {
    $('#power-label').textContent = t('settings.core');
    $('#power i').innerHTML = svg('cpu');
    $('#hero-text').textContent = t('core.notFound');
  }
  $('#power').disabled = ['connecting', 'disconnecting'].includes(state);
  $('#selected-label').textContent = t(server ? 'new.select' : 'new.source');
  $('#hero-server').textContent = server?.name || t('new.open');
  $('#hero-server').title = server?.name || '';
  $('#server-delay').hidden = !server;
  if (server) {
    const segments = server.name.split(' · ');
    $('#selected-label').textContent =
      segments.length > 1 ? segments.slice(1).join(' · ') : server.protocol.toUpperCase();
    $('#hero-server').textContent = segments[0] || server.name;
  }
  $('#hero-text').hidden = Boolean(server && mode === 'system' && app.core.found);
  $('#choose').title = server ? server.name : t('new.open');
  if (server) delay(server.id, $('#latency'));
  $('#legacy').hidden = !canCopy();
  $('#nav-count').textContent = app.servers.length || '';
  $('#lock-note').hidden = !blocked() || view !== 'settings' || !['connection', 'advanced'].includes(tab);
  for (const field of $$(
    '[data-pane="connection"] input,[data-pane="connection"] select,#logLevel,#btn-core,#btn-reset-settings'
  )) {
    if (field.id !== 'autoReconnect') field.disabled = blocked();
  }
  stats();
}
function core() {
  const ok = app.core.found;
  $('#btn-install').hidden = ok;
  $('#core-path').textContent = app.core.path;
  $('#core-link').classList.toggle('bad', !ok);
  $('#core-badge').textContent = t(ok ? 'new.ready' : 'new.inactive');
  $('#core-status').textContent = t(ok ? 'core.found' : 'core.notFound');
  $('#core-status').classList.toggle('bad', !ok);
  $('#build').textContent = 'Flux Next  ·  v' + app.info.version;
  for (const k of ['app', 'core', 'electron'])
    $('#' + k + '-version').textContent = app.info[k === 'app' ? 'version' : k] || '—';
}
async function version() {
  app.info = await bridge.getInfo();
  core();
}
const fieldKey = (e) => ({ subTimeout: 'subscriptionTimeout', hwidInput: 'hwid' })[e.id] || e.id;
function settings() {
  const s = app.settings;
  for (const e of $$('#view-settings input,#view-settings select')) {
    const value = s[fieldKey(e)];
    if (e.type === 'checkbox') e.checked = value;
    else e.value = value;
  }
  $('#snowIntensityValue').textContent = s.snowIntensity.toFixed(1) + '×';
  $('#launchAtLogin').disabled = !app.canLaunch;
  $('#startMinimized').disabled = !app.canLaunch || !s.launchAtLogin;
  $('#snowEnabled').disabled = !s.animations;
  $('#snowIntensity').disabled = !s.animations || !s.snowEnabled;
  $('#subscriptionUpdateInterval').disabled = !s.subscriptionAutoUpdate;
  $('#pingInterval').disabled = !s.autoPing;
  appearance();
  renderStatus();
  core();
}
function render() {
  translate();
  settings();
  servers();
  subscriptions();
  renderLogs();
}
async function save(patch) {
  const result = await bridge.updateSettings(patch);
  if (result.error) {
    toast(result.error);
    settings();
    return;
  }
  app.settings = result;
  if ('language' in patch) render();
  else settings();
  if (
    ['autoPing', 'pingInterval', 'subscriptionAutoUpdate', 'subscriptionUpdateInterval'].some(
      (k) => k in patch
    )
  )
    timers();
}
function countText(count) {
  const n = count % 100,
    one = app.settings.language === 'en' ? count === 1 : n % 10 === 1 && n !== 11;
  return t(
    'servers.count.' + (one ? 'one' : n % 10 >= 2 && n % 10 <= 4 && (n < 12 || n > 14) ? 'few' : 'many'),
    { count }
  );
}
function serverRow(s) {
  const row = el('div', 'server-card' + (s.id === app.state.selectedId ? ' selected' : ''));
  row.dataset.id = s.id;
  const radio = el('div', 'radio');
  radio.append(el('span'));
  const info = el('button', 'server-main'),
    name = el('div', 'server-name');
  name.append(el('span', '', s.name), el('span', 'badge', s.protocol));
  info.append(
    name,
    el(
      'div',
      'server-meta',
      [s.server + ':' + s.port, s.network, s.security !== 'none' ? s.security : '']
        .filter(Boolean)
        .join(' · ')
    )
  );
  info.title = s.name;
  const side = el('div', 'server-side'),
    ms = el('span', 'latency');
  delay(s.id, ms);
  badges.set(s.id, ms);
  const fav = iconButton('star', 'new.favorite', async () => {
    s.favorite = await bridge.favorite(s.id);
    fav.setAttribute('aria-pressed', String(s.favorite));
    if (favorites) servers();
  });
  fav.setAttribute('aria-pressed', String(!!s.favorite));
  side.append(
    ms,
    fav,
    iconButton('trash', 'server.delete', async () => {
      if (blocked() && s.id === app.state.selectedId) {
        toast(t('new.locked'));
        return;
      }
      if (await ask('new.delServer', s.name, 'server.delete')) update(await bridge.removeServer(s.id));
    })
  );
  row.append(radio, info, side);
  row.onclick = async (e) => {
    if (e.target.closest('.server-side')) return;
    if (s.id !== app.state.selectedId) {
      if (blocked()) {
        toast(t('new.locked'));
        return;
      }
      const res = await bridge.selectServer(s.id);
      if (!res.ok) {
        toast(res.error || t('new.failed'));
        return;
      }
      app.state.selectedId = s.id;
      autoPing();
    }
    switchView('home');
  };
  return row;
}
function servers() {
  const list = $('#server-list'),
    order = $('#order').value;
  const query = $('#server-search').value.toLowerCase().trim();
  const matches = app.servers.filter(
    (s) =>
      (!favorites || s.favorite) &&
      (!query || [s.name, s.server, s.protocol, s.network].join(' ').toLowerCase().includes(query))
  );
  if (order === 'name') matches.sort((a, b) => a.name.localeCompare(b.name));
  if (order === 'ping')
    matches.sort((a, b) => (latencies.get(a.id) ?? Infinity) - (latencies.get(b.id) ?? Infinity));
  $('#servers-count').textContent = countText(matches.length);
  $('#favorites').setAttribute('aria-pressed', String(favorites));
  $('#servers-empty').classList.toggle('show', !matches.length);
  $('#servers-empty h3').textContent = t(app.servers.length ? 'new.empty' : 'servers.emptyTitle');
  $('#servers-empty p').hidden = !!app.servers.length;
  $('#btn-ping-all').disabled = !app.servers.length || pending.has('all');
  badges.clear();
  const fragment = document.createDocumentFragment();
  if (view === 'servers') for (const server of matches) fragment.append(serverRow(server));
  list.replaceChildren(fragment);
}
function subscriptions() {
  const counts = new Map();
  for (const s of app.servers) counts.set(s.subscriptionId, (counts.get(s.subscriptionId) || 0) + 1);
  $('#subscription-list').replaceChildren(
    ...app.subscriptions.map((sub) => {
      const row = el('div', 'sub-card'),
        symbol = el('div', 'sub-icon'),
        desc = el('div', 'sub-main'),
        actions = el('div', 'sub-actions');
      symbol.innerHTML = svg('link');
      let host = '';
      try {
        host = new URL(sub.url).hostname;
      } catch {}
      const date = sub.updatedAt
        ? new Date(sub.updatedAt).toLocaleString(app.settings.language, {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          })
        : '—';
      desc.append(
        el('div', 'sub-name', sub.name),
        el('div', 'sub-url', host),
        el('div', 'sub-meta', countText(counts.get(sub.id) || 0) + ' · ' + t('sub.updated', { date }))
      );
      actions.append(
        iconButton('pulse', 'sub.ping', () => ping(sub.id)),
        iconButton('refresh', 'sub.refresh', () => refresh(sub.id)),
        iconButton('trash', 'sub.delete', async () => {
          if (await ask('new.delSub', sub.name, 'server.delete'))
            update(await bridge.removeSubscription(sub.id));
        })
      );
      row.append(symbol, desc, actions);
      return row;
    })
  );
}
function update(result) {
  if (result.ok === false) {
    toast(result.error || t('new.failed'));
    return false;
  }
  for (const key of ['servers', 'subscriptions', 'state', 'settings'])
    if (result[key]) app[key] = result[key];
  const ids = new Set(app.servers.map((s) => s.id));
  for (const id of latencies.keys()) if (!ids.has(id)) latencies.delete(id);
  servers();
  subscriptions();
  renderStatus();
  return true;
}
async function ping(id = 'all') {
  if (pending.has(id)) return;
  pending.add(id);
  const btn = $('#btn-ping-all');
  if (id === 'all') {
    btn.disabled = true;
    btn.classList.add('busy');
  }
  try {
    const results = await (id === 'all' ? bridge.pingAll() : bridge.pingSubscription(id));
    for (const [key, value] of Object.entries(results)) {
      latencies.set(key, value);
      if (badges.has(key)) delay(key, badges.get(key));
    }
    if ($('#order').value === 'ping') servers();
    renderStatus();
    toast(t('new.pingDone', { count: Object.keys(results).length }));
  } finally {
    pending.delete(id);
    if (id === 'all') {
      btn.disabled = !app.servers.length;
      btn.classList.remove('busy');
    }
  }
}
async function autoPing() {
  const id = app.state.selectedId;
  if (!id || !app.settings.autoPing || pending.has(id) || document.hidden) return;
  pending.add(id);
  try {
    const value = await bridge.pingServer(id);
    latencies.set(id, value);
    if (badges.has(id)) delay(id, badges.get(id));
    if (id === app.state.selectedId) delay(id, $('#latency'));
  } finally {
    pending.delete(id);
  }
}
async function refresh(id, quiet = false) {
  if (pending.has('sub' + id)) return;
  pending.add('sub' + id);
  try {
    const res = await bridge.refreshSubscription(id);
    if (res.ok) update(res);
    const msg = res.ok
      ? t('messages.subUpdated', { name: res.subscription.name, count: res.added })
      : res.error;
    log(msg, res.ok ? 'info' : 'error');
    if (!quiet) toast(msg);
  } finally {
    pending.delete('sub' + id);
  }
}
async function refreshAll() {
  for (const s of [...app.subscriptions]) {
    if (blocked()) return;
    await refresh(s.id, true);
  }
}
function timers() {
  clearInterval(pingTimer);
  clearInterval(subTimer);
  if (app.settings.autoPing) pingTimer = setInterval(autoPing, app.settings.pingInterval * 1000);
  if (app.settings.subscriptionAutoUpdate)
    subTimer = setInterval(refreshAll, app.settings.subscriptionUpdateInterval * 3600000);
}
let logFrame;
function log(line, level = 'info') {
  logs.push({ line: line.trimEnd().slice(0, 4096), level });
  if (logs.length > 600) logs.splice(0, logs.length - 600);
  if (view === 'logs' && !document.hidden && !logFrame) logFrame = setTimeout(renderLogs, 160);
}
function renderLogs() {
  clearTimeout(logFrame);
  logFrame = null;
  if (view !== 'logs') return;
  const panel = $('#log-panel'),
    bottom = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 45;
  const entries = errorsOnly ? logs.filter((l) => l.level === 'error') : logs;
  $('#line-count').textContent = entries.length;
  panel.replaceChildren(...entries.map((l) => el('span', 'log-line ' + l.level, l.line)));
  if (!entries.length) panel.textContent = t(errorsOnly ? 'new.noLogs' : 'logs.hint');
  if (bottom) panel.scrollTop = panel.scrollHeight;
}
async function copyProfile() {
  if (!(await ask('new.importTitle', t('new.importDesc'), 'new.import'))) return;
  const res = await bridge.importLegacy();
  if (!res.ok) {
    toast(t('new.importFail'));
    return;
  }
  app.legacy = false;
  update(res);
  render();
  timers();
  switchView('home');
  toast(t('new.imported'));
}
function openAdd(text = '') {
  $('#uri-input').value = text;
  $('#dialog-result').textContent = '';
  $('#add-dialog').showModal();
  $('#uri-input').focus();
}
function clearFilters() {
  favorites = false;
  $('#server-search').value = '';
}
async function addServers() {
  const input = $('#uri-input'),
    msg = $('#dialog-result');
  if (!input.value.trim()) {
    msg.textContent = t('messages.enterLink');
    return;
  }
  const res = await bridge.addServers(input.value);
  clearFilters();
  update(res);
  if (res.added.length) autoPing();
  if (!res.failed.length && res.added.length) {
    $('#add-dialog').close();
    toast(t('messages.added', { count: res.added.length }));
    return;
  }
  if (res.added.length) input.value = res.failed.map((f) => f.uri).join('\n');
  msg.textContent =
    [
      res.added.length ? t('messages.added', { count: res.added.length }) : '',
      ...res.failed.slice(0, 3).map((f) => f.error)
    ]
      .filter(Boolean)
      .join(' · ') || t('new.dup');
}
async function addSubscription() {
  const msg = $('#sub-result'),
    url = $('#sub-url').value.trim();
  if (!url) {
    msg.textContent = t('messages.enterSubUrl');
    return;
  }
  const btn = $('#btn-sub-import');
  if (btn.disabled) return;
  btn.disabled = true;
  msg.textContent = t('messages.loading');
  try {
    const res = await bridge.addSubscription({ url, name: $('#sub-name').value.trim() });
    if (!res.ok) {
      msg.textContent = res.error;
      return;
    }
    clearFilters();
    update(res);
    $('#sub-dialog').close();
    $('#sub-url').value = $('#sub-name').value = '';
    toast(t('messages.subAdded', { name: res.subscription.name, count: res.added }));
    autoPing();
  } finally {
    btn.disabled = false;
  }
}
function toggle() {
  if (app.state.status === 'connected') return bridge.disconnect();
  if (blocked()) return;
  if (!selected()) return canCopy() ? copyProfile() : openAdd();
  if (!app.core.found) return switchView('settings', 'advanced');
  return bridge.connect();
}
function bind() {
  for (const b of $$('button[data-action]')) b.onclick = () => bridge.windowAction(b.dataset.action);
  for (const b of $$('.nav-item')) b.onclick = () => switchView(b.dataset.view);
  for (const b of $$('.settings-tab')) b.onclick = () => switchTab(b.dataset.tab);
  for (const key of ['accent', 'theme', 'language'])
    for (const b of $$('button[data-' + key + ']')) b.onclick = () => save({ [key]: b.dataset[key] });
  for (const e of $$('#view-settings input,#view-settings select'))
    e.onchange = () => {
      if (!e.validity.valid || (e.type === 'number' && !e.value)) {
        toast(t('new.wrong'));
        settings();
        return;
      }
      save({
        [fieldKey(e)]:
          e.type === 'checkbox'
            ? e.checked
            : ['number', 'range'].includes(e.type)
              ? Number(e.value)
              : e.value.trim()
      });
    };
  $('#snowIntensity').oninput = (e) =>
    ($('#snowIntensityValue').textContent = Number(e.target.value).toFixed(1) + '×');
  $('#yes').onclick = () => $('#confirm').close('yes');
  $('#cancel').onclick = () => $('#confirm').close();
  $('#power').onclick = toggle;
  $('#btn-charts').onclick = () => {
    $('#charts').showModal();
    stats();
  };
  $('#wall-btn').onclick = () => {
    $('#wall-select').showModal();
    $('#wall-select [aria-pressed="true"]')?.focus();
  };
  for (const b of $$('button[data-dismiss]')) b.onclick = () => b.closest('dialog').close();
  for (const d of $$('#wall-select,#charts'))
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close();
    });
  for (const button of $$('button[data-wallpaper]'))
    button.onclick = async () => {
      await save({ wallpaper: button.dataset.wallpaper });
      if ($('#wall-select').open) $('#wall-select').close();
    };
  $('#choose').onclick = () => {
    clearFilters();
    switchView('servers');
  };
  $('#mode').onclick = () => switchView('settings', 'connection');
  $('#core-link').onclick = () => switchView('settings', 'advanced');
  $('#theme-toggle').onclick = () =>
    save({ theme: document.documentElement.dataset.theme === 'light' ? 'dark' : 'light' });
  $('#legacy').onclick = copyProfile;
  $('#order').onchange = servers;
  $('#server-search').oninput = servers;
  $('#favorites').onclick = () => {
    favorites = !favorites;
    servers();
  };
  $('#btn-add').onclick = () => openAdd();
  $('#btn-clipboard').onclick = async () => openAdd(await bridge.readClipboard());
  $('#btn-sub').onclick = () => {
    $('#sub-result').textContent = '';
    $('#sub-dialog').showModal();
    $('#sub-url').focus();
  };
  $('#btn-sub-cancel').onclick = () => $('#sub-dialog').close();
  $('#btn-sub-import').onclick = addSubscription;
  $('#btn-cancel').onclick = () => $('#add-dialog').close();
  $('#btn-import').onclick = addServers;
  $('#btn-ping-all').onclick = () => ping();
  $('#errors').onclick = (e) => {
    errorsOnly = !errorsOnly;
    e.currentTarget.setAttribute('aria-pressed', String(errorsOnly));
    renderLogs();
  };
  $('#btn-clear-logs').onclick = () => {
    logs.length = 0;
    renderLogs();
  };
  $('#btn-hwid-copy').onclick = async () => {
    await bridge.writeClipboard(app.settings.hwid);
    toast(t('messages.hwidCopied'));
  };
  $('#btn-hwid-regen').onclick = async () => {
    if (!(await ask('new.newId', t('new.idWarn'), 'settings.hwidRegen'))) return;
    app.settings = await bridge.regenerateHwid();
    settings();
    toast(t('new.changed'));
  };
  $('#btn-open-data').onclick = () => bridge.openDataFolder();
  $('#btn-core').onclick = async () => {
    const result = await bridge.selectCore();
    if (result) {
      app.core = result;
      core();
      version();
    }
  };
  $('#btn-reset-settings').onclick = async () => {
    if (!(await ask('new.reset', t('confirm.reset'), 'settings.reset'))) return;
    const result = await bridge.resetSettings();
    if (result.error) {
      toast(result.error);
      return;
    }
    Object.assign(app, result);
    render();
    timers();
    version();
    toast(t('messages.settingsReset'));
  };
  window.addEventListener('keydown', (e) => {
    if ($('dialog[open]')) {
      if ($('#sub-dialog').open && e.key === 'Enter' && e.target.tagName === 'INPUT') {
        e.preventDefault();
        addSubscription();
      }
      return;
    }
    if (!e.ctrlKey || e.repeat) return;
    if (e.code === 'KeyK') {
      e.preventDefault();
      switchView('servers');
      $('#server-search').focus();
      $('#server-search').select();
    }
    if (e.code === 'Comma') {
      e.preventDefault();
      switchView('settings');
    }
    if (e.code === 'Enter') {
      e.preventDefault();
      toggle();
    }
  });
  document.addEventListener('visibilitychange', () => {
    appearance();
    stats();
    if (!document.hidden) {
      autoPing();
      renderLogs();
    }
  });
  for (const mq of [dark, reduce]) mq.addEventListener('change', appearance);
  bridge.onState((next) => {
    const prior = app.state;
    app.state = next;
    if (next.status === 'connected' && prior.startedAt !== next.startedAt) samples = [];
    if (next.status !== 'connected') {
      rate = { up: 0, down: 0 };
    }
    if (next.error && next.error !== prior.error) toast(next.error);
    renderStatus();
  });
  bridge.onTraffic((data) => {
    if (app.state.status !== 'connected') return;
    app.state.totals = data.totals;
    rate = data;
    samples.push(data);
    if (samples.length > 60) samples.shift();
    stats();
  });
  bridge.onLog((e) => log(e.line, e.level));
}
async function init() {
  app = await bridge.bootstrap();
  bind();
  bindPreferences();
  switchTab(tab);
  render();
  version();
  timers();
  log(t(app.core.found ? 'messages.coreFound' : 'messages.coreMissing'), app.core.found ? 'info' : 'error');
  setInterval(() => {
    if (app.state.startedAt && view === 'home' && !document.hidden) stats(true);
  }, 1000);
  if (app.settings.subscriptionUpdateOnLaunch) await refreshAll();
  autoPing();
  if (app.settings.autoConnect && selected() && !blocked() && app.core.found) await bridge.connect();
}
window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  toast(t('new.failed'));
});
init();
