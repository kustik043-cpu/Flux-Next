'use strict';

const net = require('node:net');

function tcpPing(host, port, timeout = 4000) {
  return new Promise((resolve) => {
    const started = process.hrtime.bigint();
    const socket = new net.Socket();
    let done = false;

    const finish = (result) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(timeout);
    socket.once('connect', () => {
      const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
      finish(Math.round(elapsed));
    });
    socket.once('timeout', () => finish(null));
    socket.once('error', () => finish(null));

    try {
      socket.connect(port, host);
    } catch {
      finish(null);
    }
  });
}

module.exports = { tcpPing };

async function pingGroup(servers, ping = tcpPing) {
  const results = {};
  let i = 0;
  async function worker() {
    while (i < servers.length) {
      const item = servers[i++];
      results[item.id] = await ping(item.server, item.port);
    }
  }
  await Promise.all(Array.from({ length: Math.min(12, servers.length) }, worker));
  return results;
}
module.exports.pingGroup = pingGroup;
