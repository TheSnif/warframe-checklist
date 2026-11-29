// Copies the web app into desktop/app so the installer carries an offline fallback copy.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(__dirname, 'app');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'manifest.webmanifest', 'sw.js']) fs.copyFileSync(path.join(root, f), path.join(out, f));
for (const d of ['icons', 'data']) fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true });
console.log('Web app copied to', out);
