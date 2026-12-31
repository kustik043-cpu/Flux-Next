'use strict';
const path = require('node:path');
const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const execute = require('node:util').promisify(require('node:child_process').execFile);

const version = '1.14.6';
const folder = 'sing-box-' + version + '-windows-amd64';
const url = 'https://github.com/SagerNet/sing-box/releases/download/v' + version + '/' + folder + '.zip';
const archiveHash = 'c298c9c295d320ac838aa284a36121cd6f1450feb6768b56fa4ed59f0d24517b';
const exeHash = 'fc8ccbf26ea9d351ec3d7484e6420427513aca2b3d9520b5d68f23efa2f7d419';
function verify(bytes, digest) {
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('Core checksum mismatch');
}
async function install(dir, request = fetch) {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Windows x64 required');
  const target = path.join(dir, 'sing-box.exe');
  try {
    verify(await fs.readFile(target), exeHash);
    return target;
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  await fs.mkdir(dir, { recursive: true });
  const tmp = await fs.mkdtemp(path.join(dir, '.download-'));
  try {
    const response = await request(url, { signal: AbortSignal.timeout(120000), credentials: 'omit' });
    if (!response.ok) throw Error('GitHub HTTP ' + response.status);
    const parts = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > 64 * 1024 * 1024) throw Error('Unexpected download size');
      parts.push(chunk);
    }
    const bytes = Buffer.concat(parts);
    verify(bytes, archiveHash);
    await fs.writeFile(path.join(tmp, 'download.zip'), bytes);
    await execute(
      path.join(process.env.SystemRoot, 'System32', 'tar.exe'),
      ['-xf', 'download.zip', folder + '/sing-box.exe'],
      { cwd: tmp, windowsHide: true, timeout: 45000 }
    );
    const exe = path.join(tmp, folder, 'sing-box.exe');
    verify(await fs.readFile(exe), exeHash);
    await fs.link(exe, target);
    return target;
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}
module.exports = { install, version };
if (require.main === module) {
  install(path.join(__dirname, '..', 'core'))
    .then(() => console.log('Verified sing-box ' + version))
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });
}
