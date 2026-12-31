'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { parseUri } = require('../src/uri');
const dir = fs.mkdtempSync(path.resolve(__dirname, '../../qa-'));
console.log = console.error = (...args) =>
  fs.appendFileSync(path.join(dir, 'ui.log'), require('node:util').format(...args) + '\n');
process.on('uncaughtException', (e) => {
  console.error(e);
  app.exit(1);
});
console.log('QA profile', dir);
const legacy = path.join(dir, 'flux', 'flux.json');
fs.mkdirSync(path.dirname(legacy));
const servers = [
  'Хельсинки · Финляндия',
  'Стокгольм · Швеция',
  'Рига · Латвия',
  'Таллин · Эстония',
  'Варшава · Польша',
  'Осло · Норвегия'
].map((name, i) =>
  parseUri(
    'vless://11111111-2222-3333-4444-555555555555@127.0.0.1:' + (53100 + i) + '#' + encodeURIComponent(name)
  )
);
const sample = {
  servers,
  selectedId: servers[0].id,
  subscriptions: [],
  settings: {
    listenPort: 54363,
    clashPort: 54364,
    autoPing: false,
    autoConnect: true,
    systemProxy: false,
    launchAtLogin: true
  }
};
fs.writeFileSync(legacy, JSON.stringify(sample));
app.disableHardwareAcceleration();
process.argv.push('--test-offscreen');
app.setPath('appData', dir);
app.setVersion(require('../package.json').version);
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
BrowserWindow.prototype.show = function () {};
const wait = (n) => new Promise((resolve) => setTimeout(resolve, n));
const fails = [];
const timeout = setTimeout(
  () => {
    console.error('timeout', fails);
    app.exit(1);
  },
  process.env.FLUX_TEST_DOWNLOAD ? 185000 : 70000
);
app.on('browser-window-created', (_, win) => {
  const wc = win.webContents;
  wc.setBackgroundThrottling(false);
  wc.on('console-message', (meta) => {
    console.log('console', meta.lineNumber, meta.message);
    if (meta.level === 'error') fails.push(meta.message);
  });
  wc.on('preload-error', (_, p, error) => {
    console.error('preload', error);
    fails.push(p);
  });
  wc.once('did-finish-load', async () => {
    let code = 0;
    try {
      const js = (source) => wc.executeJavaScript(source);
      const click = async (selector) => {
        await js(`document.querySelector(${JSON.stringify(selector)}).click()`);
        await wait(120);
      };
      const screenshot = async (name) => {
        await wait(340);
        const img = await wc.capturePage();
        fs.writeFileSync(path.join(dir, name + '.png'), img.toPNG());
        const tooWide = await js(
          `[...document.querySelectorAll('main, .view.active, .hero, .settings-pane.active, .card, .nav-item, .charts, .box, .settings-tab, .actions, .seg, #power')].filter(e=>e.clientWidth && e.scrollWidth-e.clientWidth>2).map(e=>[e.id||e.className,e.clientWidth,e.scrollWidth])`
        );
        console.log(name, img.getSize(), tooWide);
        if (tooWide.length) fails.push(tooWide);
      };
      await wait(900);
      await screenshot('first');
      assert.equal(await js('app.legacy'), true);
      await click('#power');
      await screenshot('ask');
      await click('#yes');
      await wait(700);

      assert.equal(await js('app.servers.length'), 6);
      assert.equal(await js('app.settings.autoConnect||app.settings.launchAtLogin'), false);
      assert.equal(await js(`app.state.status`), 'disconnected');
      await js("document.querySelector('#toast').hidden=true");
      await screenshot('home');
      if (process.env.FLUX_TEST_DOWNLOAD === '1') {
        assert.equal(await js('app.core.found'), false);
        await click('#power');
        assert.equal(await js('tab'), 'advanced');
        await click('#btn-install');
        await click('#yes');
        for (let i = 0; i < 270 && !(await js('app.core.found')); i++) await wait(500);
        assert.ok(await js('app.core.found'));
        await click('[data-view="home"]');
      }
      assert.equal(await js('app.settings.wallpaper'), 'tokyo');
      const initial = await js('app.state.selectedId');
      for (const id of ['london', 'newyork', 'moscow', 'shanghai', 'mountains', 'tokyo']) {
        await click('#wall-btn');
        if (id === 'london') await screenshot('gallery');
        await click('#wall-select [data-wallpaper="' + id + '"]');
        await screenshot('city-' + id);
        assert.equal(await js('app.state.selectedId'), initial);
        assert.equal(await js('app.settings.wallpaper'), id);
        assert.equal(
          JSON.parse(fs.readFileSync(path.join(dir, 'Flux Next', 'flux.json'))).settings.wallpaper,
          id
        );
        if (id !== 'mountains')
          assert.ok(await js("document.querySelector('#city-photo').naturalWidth>=1024"));
      }
      await click('#btn-charts');
      await screenshot('charts');
      await click('#charts [data-dismiss]');
      await click('#choose');
      await click('#server-list .icon-btn');
      await click('#favorites');
      assert.equal(await js(`document.querySelectorAll('.server-card').length`), 1);
      await click('#favorites');
      await js(`document.querySelector('#server-search').value='таллин';servers()`);
      assert.equal(await js(`document.querySelectorAll('.server-card').length`), 1);
      await js('clearFilters();servers()');
      await screenshot('servers');
      await click('#btn-add');
      await js(`document.querySelector('#uri-input').value=app.servers[0].raw`);
      await click('#btn-import');
      assert.match(await js(`document.querySelector('#dialog-result').textContent`), /уже/);
      await click('#btn-cancel');
      await click('#btn-sub');
      await click('#btn-sub-cancel');
      await click('[data-view="settings"]');
      await click('[data-tab="general"]');
      await screenshot('general');
      await click('#pref-city');
      assert.equal(await js("document.querySelector('#wall-select').open"), true);
      await click('#wall-select [data-dismiss]');
      await js(
        "let q=document.querySelector('#pref-query');q.focus();q.value='dns';q.dispatchEvent(new Event('input'))"
      );
      await screenshot('search');
      await click('#pref-results button');
      assert.equal(await js('tab'), 'connection');
      assert.equal(await js("document.querySelector('#pref-query').value"), '');
      await click('[data-tab="general"]');
      await click('[data-tab="appearance"]');
      await screenshot('appearance');
      await click('[data-theme="light"].seg');
      await click('[data-view="home"]');
      await screenshot('light');
      await click('#mode');
      await screenshot('connection');
      await js(
        `document.querySelector('#listenPort').value=54364;document.querySelector('#listenPort').dispatchEvent(new Event('change'))`
      );
      await wait(190);
      assert.equal(await js(`app.settings.listenPort`), 54363);
      await click('[data-tab="appearance"]');
      await click('[data-theme="ocean"].seg');
      await click('#snowEnabled');
      await click('[data-view="home"]');
      await js("document.querySelector('#toast').hidden=true");
      await screenshot('ocean');
      await click('#power');
      await wait(1700);
      console.log('Connection', await js('app.state.status'), await js('app.state.error'));
      await screenshot('connected');
      await click('#wall-btn');
      await click('#wall-select [data-wallpaper="london"]');
      assert.equal(await js('app.state.status'), 'connected');
      await click('#btn-charts');
      await screenshot('charts2');
      await click('#charts [data-dismiss]');
      await click('[data-view="logs"]');
      await screenshot('logs');
      assert.ok(await js('samples.length > 0'));
      assert.equal(await js('app.state.status'), 'connected');
      await click('[data-view="home"]');
      await click('#power');
      await wait(450);
      assert.equal(await js('app.state.status'), 'disconnected');
      win.setSize(890, 640);
      await click('[data-view="settings"]');
      await click('[data-tab="appearance"]');
      await click('[data-theme="dusk"].seg');
      await screenshot('small_appearance');
      await click('[data-tab="subscriptions"]');
      await screenshot('small_subs');
      await click('[data-tab="advanced"]');
      await screenshot('small_advanced');
      await click('[data-view="home"]');
      await screenshot('small_home');
      await click('[data-view="servers"]');
      await screenshot('small_servers');
      await click('[data-view="settings"]');
      await click('[data-tab="general"]');
      await click('[data-language="en"]');
      await screenshot('small_en');
      await click('[data-view="home"]');
      await screenshot('small_en_home');
      assert.equal(await js(`document.documentElement.lang`), 'en');
      await click('[data-view="settings"]');
      await click('[data-tab="advanced"]');
      await click('#btn-reset-settings');
      await click('#yes');
      await wait(300);
      assert.equal(await js('app.settings.theme'), 'dark');
      assert.equal(await js('app.servers.length'), 6);
      assert.equal(fs.readFileSync(legacy, 'utf8'), JSON.stringify(sample));
      assert.deepEqual(fails, []);
      console.log('All UI checks passed');
    } catch (e) {
      console.error(e);
      code = 1;
    } finally {
      clearTimeout(timeout);
      app.on('will-quit', () => {
        fs.writeFileSync(path.join(dir, 'result.txt'), String(code));
        if (code) app.exit(code);
      });
      app.quit();
    }
  });
});
require('../main.js');
