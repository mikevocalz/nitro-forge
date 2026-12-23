const fs = require('node:fs');
const path = require('node:path');

exports.preparePrism = function preparePrism(destination) {
  const root = path.join(__dirname, '../vendor/prism');
  fs.mkdirSync(destination, { recursive: true });
  for (const file of fs.readdirSync(root)) {
    if (/\.wasm$|license|notice/i.test(file)) fs.copyFileSync(path.join(root, file), path.join(destination, file));
  }
};
