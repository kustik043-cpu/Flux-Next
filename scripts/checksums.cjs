'use strict';
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { version } = require('../package.json');
async function main() {
  const lines = [];
  for (const kind of ['Setup', 'Portable']) {
    const file = 'Flux-Next-' + kind + '-' + version + '-x64.exe';
    const sha = createHash('sha256');
    for await (const data of fs.createReadStream('dist/' + file)) sha.update(data);
    lines.push(sha.digest('hex') + '  ' + file);
  }
  fs.writeFileSync('dist/SHA256SUMS.txt', lines.join('\n') + '\n');
  console.log(lines.join('\n'));
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
