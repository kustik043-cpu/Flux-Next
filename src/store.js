'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = {
  servers: [],
  subscriptions: [],
  selectedId: null,
  settings: {
    accent: '#9580FF',
    theme: 'dark',
    wallpaper: 'tokyo',
    language: 'ru',
    listenPort: 2080,
    clashPort: 9090,
    systemProxy: false,
    logLevel: 'info',
    corePath: '',
    hwidEnabled: false,
    hwid: '',
    snowEnabled: false,
    snowIntensity: 1,
    animations: true,
    compact: false,
    showStats: true,
    launchAtLogin: false,
    startMinimized: false,
    closeToTray: false,
    autoConnect: false,
    autoPing: true,
    pingInterval: 60,
    proxyMode: 'rule',
    bypassLan: true,
    allowLan: false,
    ipv6: false,
    dnsRemote: '1.1.1.1',
    dnsStrategy: 'prefer_ipv4',
    autoReconnect: true,
    subscriptionAutoUpdate: false,
    subscriptionUpdateInterval: 12,
    subscriptionUpdateOnLaunch: false,
    userAgent: 'Flux-Next/0.5',
    subscriptionTimeout: 15
  }
};

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'flux.json');
    const legacy = path.join(dir, 'aegis-vpn.json');
    if (!fs.existsSync(this.file) && fs.existsSync(legacy)) {
      fs.copyFileSync(legacy, this.file);
    }
    this.data = this.load();
    if (!this.selected) this.data.selectedId = this.servers[0]?.id || null;
    if (!this.data.settings.hwid) {
      this.data.settings.hwid = crypto.randomUUID();
      this.save();
    }
  }

  load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        servers: Array.isArray(parsed.servers) ? parsed.servers : [],
        subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
        imported: !!parsed.imported,
        selectedId: parsed.selectedId || null,
        settings: { ...DEFAULTS.settings, ...(parsed.settings || {}) }
      };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return JSON.parse(JSON.stringify(DEFAULTS));
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  get servers() {
    return this.data.servers;
  }

  get subscriptions() {
    return this.data.subscriptions;
  }

  get settings() {
    return this.data.settings;
  }

  get selectedId() {
    return this.data.selectedId;
  }

  get selected() {
    return this.data.servers.find((server) => server.id === this.data.selectedId) || null;
  }

  importLegacy(file) {
    if (this.servers.length || this.subscriptions.length || this.data.imported)
      throw Error('Profile in use');
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(old.servers) || !Array.isArray(old.subscriptions)) throw Error('Invalid profile');
    const { validate } = require('./preferences');
    const settings = validate(old.settings, this.settings, DEFAULTS.settings, false, true);
    for (const k of [
      'launchAtLogin',
      'startMinimized',
      'autoConnect',
      'corePath',
      'accent',
      'theme',
      'wallpaper',
      'animations',
      'snowEnabled',
      'compact',
      'showStats',
      'snowIntensity'
    ])
      delete settings[k];
    const valid = old.servers.every(
      (s) =>
        typeof s.id === 'string' &&
        typeof s.name === 'string' &&
        typeof s.server === 'string' &&
        typeof s.raw === 'string' &&
        ['vmess', 'vless'].includes(s.protocol)
    );
    if (!valid || !old.subscriptions.every((s) => typeof s.url === 'string' && typeof s.id === 'string'))
      throw Error('Invalid data');
    this.data = {
      servers: old.servers,
      subscriptions: old.subscriptions,
      selectedId: old.selectedId,
      settings: { ...this.settings, ...settings, autoConnect: false },
      imported: true
    };
    if (!this.selected) this.data.selectedId = this.servers[0]?.id || null;
    this.save();
  }

  toggleFavorite(id) {
    const server = this.servers.find((s) => s.id === id);
    if (!server) return false;
    server.favorite = !server.favorite;
    this.save();
    return server.favorite;
  }

  addServers(servers) {
    const existing = new Set(this.data.servers.map((server) => server.raw));
    const added = [];
    for (const server of servers) {
      if (existing.has(server.raw)) continue;
      existing.add(server.raw);
      this.data.servers.push(server);
      added.push(server);
    }
    if (added.length && !this.data.selectedId) this.data.selectedId = added[0].id;
    if (added.length) this.save();
    return added;
  }

  replaceSubscriptionServers(subscriptionId, servers) {
    const previous = new Map(
      this.servers.filter((s) => s.subscriptionId === subscriptionId).map((s) => [s.raw, s])
    );
    const keep = this.data.servers.filter((server) => server.subscriptionId !== subscriptionId);
    const existing = new Set(keep.map((server) => server.raw));
    const added = [];
    for (const server of servers) {
      if (existing.has(server.raw)) continue;
      existing.add(server.raw);
      const prior = previous.get(server.raw);
      if (prior) {
        server.id = prior.id;
        server.favorite = Boolean(prior.favorite);
      }
      server.subscriptionId = subscriptionId;
      keep.push(server);
      added.push(server);
    }
    this.data.servers = keep;
    if (!this.data.servers.some((server) => server.id === this.data.selectedId)) {
      this.data.selectedId = this.data.servers[0]?.id || null;
    }
    return added;
  }

  addSubscription(url, name, servers) {
    let subscription = this.data.subscriptions.find((item) => item.url === url);
    if (!subscription) {
      subscription = {
        id: crypto.randomUUID(),
        url,
        name: name || new URL(url).hostname,
        updatedAt: 0
      };
      this.data.subscriptions.push(subscription);
    } else if (name) {
      subscription.name = name;
    }
    subscription.updatedAt = Date.now();
    const added = this.replaceSubscriptionServers(subscription.id, servers);
    if (!this.data.selectedId && added.length) this.data.selectedId = added[0].id;
    this.save();
    return { subscription, added };
  }

  refreshSubscription(id, servers) {
    const subscription = this.data.subscriptions.find((item) => item.id === id);
    if (!subscription) return null;
    subscription.updatedAt = Date.now();
    const added = this.replaceSubscriptionServers(id, servers);
    this.save();
    return { subscription, added };
  }

  removeSubscription(id) {
    this.data.subscriptions = this.data.subscriptions.filter((item) => item.id !== id);
    this.data.servers = this.data.servers.filter((server) => server.subscriptionId !== id);
    if (!this.data.servers.some((server) => server.id === this.data.selectedId)) {
      this.data.selectedId = this.data.servers[0]?.id || null;
    }
    this.save();
  }

  removeServer(id) {
    this.data.servers = this.data.servers.filter((server) => server.id !== id);
    if (this.data.selectedId === id) {
      this.data.selectedId = this.data.servers[0]?.id || null;
    }
    this.save();
  }

  selectServer(id) {
    if (!this.data.servers.some((server) => server.id === id)) return false;
    this.data.selectedId = id;
    this.save();
    return true;
  }

  updateSettings(patch) {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
    return this.data.settings;
  }
}

module.exports = { Store, DEFAULTS };
