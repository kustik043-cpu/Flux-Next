'use strict';

const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const net = require('node:net');
const { tr } = require('./i18n');

const DEFAULT_LISTEN_PORT = 2080;
const DEFAULT_CLASH_PORT = 9090;

function buildOutbound(server) {
  const outbound = {
    type: server.protocol,
    tag: 'proxy',
    server: server.server,
    server_port: server.port,
    uuid: server.uuid
  };

  if (server.protocol === 'vless') {
    outbound.packet_encoding = 'xudp';
    if (server.flow) outbound.flow = server.flow;
  }

  if (server.protocol === 'vmess') {
    outbound.security = server.vmessSecurity || 'auto';
    outbound.alter_id = Number(server.alterId || 0);
  }

  if (server.security === 'tls' || server.security === 'reality') {
    outbound.tls = {
      enabled: true,
      server_name: server.sni || server.server,
      insecure: Boolean(server.allowInsecure),
      utls: {
        enabled: true,
        fingerprint: server.fingerprint || 'chrome'
      }
    };
    if (server.alpn && server.alpn.length) outbound.tls.alpn = server.alpn;
    if (server.security === 'reality') {
      outbound.tls.reality = {
        enabled: true,
        public_key: server.realityPublicKey,
        short_id: server.realityShortId || ''
      };
    }
  }

  const transport = buildTransport(server);
  if (transport) outbound.transport = transport;

  return outbound;
}

function buildTransport(server) {
  const network = (server.network || 'tcp').toLowerCase();
  const headers = server.wsHost ? { Host: server.wsHost } : {};

  if (network === 'ws' || network === 'websocket') {
    return { type: 'ws', path: server.wsPath || '/', headers };
  }
  if (network === 'grpc') {
    return { type: 'grpc', service_name: server.grpcServiceName || '' };
  }
  if (network === 'http' || network === 'h2') {
    return {
      type: 'http',
      host: server.wsHost ? [server.wsHost] : [],
      path: server.wsPath || '/'
    };
  }
  if (network === 'quic') {
    return { type: 'quic' };
  }
  return null;
}

function buildConfig(server, options = {}) {
  const listenPort = Number(options.listenPort || DEFAULT_LISTEN_PORT);
  const clashPort = Number(options.clashPort || DEFAULT_CLASH_PORT);
  const listenHost = options.allowLan ? '0.0.0.0' : '127.0.0.1';
  const proxyMode = ['rule', 'global', 'direct'].includes(options.proxyMode) ? options.proxyMode : 'rule';
  const dnsStrategy = options.dnsStrategy || (options.ipv6 ? 'prefer_ipv6' : 'prefer_ipv4');
  const dnsRemote = options.dnsRemote || '1.1.1.1';
  const bypassLan = options.bypassLan !== false;

  const rules = [{ protocol: 'dns', outbound: 'direct' }];
  if (bypassLan) rules.push({ ip_is_private: true, outbound: 'direct' });

  return {
    log: {
      level: options.logLevel || 'info',
      timestamp: true
    },
    dns: {
      servers: [
        {
          type: 'https',
          tag: 'dns-remote',
          server: dnsRemote,
          detour: proxyMode === 'direct' ? 'direct' : 'proxy'
        },
        { type: 'local', tag: 'dns-local' }
      ],
      final: 'dns-remote',
      strategy: dnsStrategy
    },
    inbounds: [
      {
        type: 'mixed',
        tag: 'mixed-in',
        listen: listenHost,
        listen_port: listenPort
      }
    ],
    outbounds: [buildOutbound(server), { type: 'direct', tag: 'direct' }, { type: 'block', tag: 'block' }],
    route: {
      rules,
      final: proxyMode === 'direct' ? 'direct' : 'proxy',
      default_domain_resolver: 'dns-local',
      auto_detect_interface: true
    },
    experimental: {
      clash_api: {
        external_controller: `127.0.0.1:${clashPort}`,
        default_mode: proxyMode
      },
      cache_file: { enabled: true }
    }
  };
}

class SingBoxManager extends EventEmitter {
  constructor({ binPath, workDir }) {
    super();
    this.binPath = binPath;
    this.workDir = workDir;
    this.configPath = path.join(workDir, 'sing-box.json');
    this.child = null;
    this.trafficTimer = null;
    this.trafficRequest = null;
    this.clashPort = DEFAULT_CLASH_PORT;
  }

  get running() {
    return Boolean(this.child && !this.child.killed && this.child.exitCode === null);
  }

  async start(server, options = {}) {
    if (this.running) return Promise.resolve();
    if (!server) return Promise.reject(new Error('Сервер не выбран'));

    if (!this.binPath || !fs.existsSync(this.binPath)) {
      return Promise.reject(
        new Error(tr(options.lang, 'err.coreNotFound', { path: this.binPath || 'core' }))
      );
    }

    const config = buildConfig(server, options);
    this.clashPort = Number(options.clashPort || DEFAULT_CLASH_PORT);
    // Never use a listener that belongs to a different copy of Flux.
    for (const port of [config.inbounds[0].listen_port, this.clashPort]) {
      await new Promise((ok, fail) => {
        const test = net.createServer();
        test.once('error', () =>
          fail(
            Error(
              options.lang === 'en'
                ? 'Port ' + port + ' is busy. Disconnect the previous client first.'
                : 'Порт ' + port + ' занят. Сначала отключите прежний клиент.'
            )
          )
        );
        test.listen(port, '127.0.0.1', () => test.close(ok));
      });
    }
    fs.mkdirSync(this.workDir, { recursive: true });
    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2), 'utf8');

    return new Promise((resolve, reject) => {
      const child = spawn(this.binPath, ['run', '-c', this.configPath], {
        cwd: this.workDir,
        windowsHide: true
      });
      this.child = child;

      let settled = false;
      let lastError = '';
      let retry;
      const started = Date.now();
      const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(retry);
        if (error) reject(error);
        else {
          this.startTrafficPolling();
          resolve();
        }
      };
      const probe = () => {
        if (settled || this.child !== child) return;
        const socket = net.createConnection(config.inbounds[0].listen_port, '127.0.0.1');
        socket.once('connect', () => {
          socket.destroy();
          if (this.child === child && this.running) finish();
        });
        socket.setTimeout(500, () => socket.destroy(Error('timeout')));
        socket.once('error', () => {
          if (settled) return;
          if (Date.now() - started > 9000) {
            finish(
              Error(
                lastError || (options.lang === 'en' ? 'Core startup timed out' : 'Ядро не ответило вовремя')
              )
            );
            return;
          }
          retry = setTimeout(probe, 120);
        });
      };
      child.once('error', (err) => {
        if (!child.pid && this.child === child) {
          this.child = null;
          try {
            fs.unlinkSync(this.configPath);
          } catch {
            /* File may already be gone. */
          }
        }
        finish(err);
      });
      child.once('spawn', () => {
        retry = setTimeout(probe, 140);
      });
      const log = (chunk) => {
        const line = chunk
          .toString()
          .replace(/\x1b\[[0-9;]*m/g, '')
          .trimEnd();
        const isError = /\b(ERROR|FATAL|PANIC)\b/i.test(line);
        if (isError) lastError = line.split('\n').at(-1).slice(0, 320);
        this.emit('log', line, isError ? 'error' : 'info');
      };
      child.stdout.on('data', log);
      child.stderr.on('data', log);
      child.once('exit', (code, signal) => {
        if (this.child !== child) return;
        this.child = null;
        this.stopTrafficPolling();
        try {
          fs.unlinkSync(this.configPath);
        } catch {
          /* The file may already be gone. */
        }
        const ready = settled;
        finish(Error(lastError || tr(options.lang, 'log.coreExit', { code, signal })));
        if (ready) this.emit('exit', { code, signal });
      });
    });
  }

  async stop() {
    this.stopTrafficPolling();
    const child = this.child;
    if (!child) return;
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 3000);
      child.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
      if (process.platform === 'win32' && child.pid) {
        child.kill();
      } else {
        child.kill('SIGTERM');
      }
    });
  }

  startTrafficPolling() {
    this.stopTrafficPolling();
    const schedule = (req, wait) => {
      if (this.trafficRequest !== req || !this.running) return;
      this.trafficRequest = null;
      this.trafficTimer = setTimeout(poll, wait);
    };
    const poll = () => {
      if (!this.running) return;
      const req = http.get(
        { host: '127.0.0.1', port: this.clashPort, path: '/traffic', timeout: 5000 },
        (res) => {
          res.on('error', () => schedule(req, 2000));
          res.on('close', () => schedule(req, 1000));
          let buffer = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            if (this.trafficRequest !== req) return;
            buffer += chunk;
            let index;
            while ((index = buffer.indexOf('\n')) !== -1) {
              const line = buffer.slice(0, index).trim();
              buffer = buffer.slice(index + 1);
              if (!line) continue;
              try {
                const data = JSON.parse(line);
                this.emit('traffic', { up: data.up || 0, down: data.down || 0 });
              } catch {
                /* ignore malformed frame */
              }
            }
          });
          res.on('end', () => {
            schedule(req, 1000);
          });
        }
      );
      this.trafficRequest = req;
      req.on('timeout', () => req.destroy());
      req.on('error', () => {
        schedule(req, 2000);
      });
    };
    poll();
  }

  stopTrafficPolling() {
    if (this.trafficTimer) {
      clearTimeout(this.trafficTimer);
      this.trafficTimer = null;
    }
    if (this.trafficRequest) {
      this.trafficRequest.destroy();
      this.trafficRequest = null;
    }
  }
}

function resolveCorePath(baseDir) {
  const exe = process.platform === 'win32' ? 'sing-box.exe' : 'sing-box';
  const candidates = [path.join(baseDir, 'core', exe), path.join(baseDir, exe)];
  return candidates.find((candidate) => fs.existsSync(candidate)) || candidates[0];
}

module.exports = {
  buildConfig,
  buildOutbound,
  SingBoxManager,
  resolveCorePath,
  DEFAULT_LISTEN_PORT,
  DEFAULT_CLASH_PORT
};
