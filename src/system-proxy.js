'use strict';
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const exec = promisify(execFile);
const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
function parseProxyState(stdout) {
  const result = {};
  for (const [, name, type, value] of stdout.matchAll(
    /^\s*(ProxyEnable|ProxyServer|ProxyOverride)\s+(REG_\w+)[ \t]*(.*)$/gim
  )) {
    result[name] = { type, value: value.trim() };
  }
  return result;
}
async function query() {
  const { stdout } = await exec('reg.exe', ['query', key], { windowsHide: true });
  return parseProxyState(stdout);
}
async function write(name, entry) {
  const args = entry
    ? ['add', key, '/v', name, '/t', entry.type, '/d', entry.value, '/f']
    : ['delete', key, '/v', name, '/f'];
  await exec('reg.exe', args, { windowsHide: true });
}

class SystemProxy {
  constructor(read = query, set = write) {
    this.read = read;
    this.set = set;
    this.owned = new Map();
  }
  async enable(port, lang) {
    const before = await this.read();
    if (Number(before.ProxyEnable?.value)) {
      throw Error(
        lang === 'en'
          ? 'Another Windows proxy is active. Disconnect it first.'
          : 'Уже работает системный прокси. Сначала отключите его.'
      );
    }
    const patch = { ProxyServer: '127.0.0.1:' + port, ProxyOverride: '<local>', ProxyEnable: '1' };
    try {
      for (const [k, value] of Object.entries(patch)) {
        await this.set(k, { type: k === 'ProxyEnable' ? 'REG_DWORD' : 'REG_SZ', value });
        this.owned.set(k, { before: before[k], value });
      }
    } catch (e) {
      await this.restore();
      throw e;
    }
  }
  async restore() {
    if (!this.owned.size) return;
    const current = await this.read();
    const ours = this.owned.get('ProxyServer')?.value;
    if (ours && current.ProxyServer?.value !== ours) {
      this.owned.clear();
      return;
    }
    for (const [k, { value, before }] of [...this.owned].reverse()) {
      if (k === 'ProxyEnable' ? Number(current[k]?.value) === 1 : current[k]?.value === value) {
        await this.set(k, before);
      }
      this.owned.delete(k);
    }
  }
}
module.exports = { SystemProxy, parseProxyState };
