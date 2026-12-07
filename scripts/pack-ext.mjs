// Builds the extension and zips it for distribution: dist-ext/elevation-band-extension-v<version>.zip
// The zip contains manifest.json, content.js and icons/ at its top level (unzip, then "Load unpacked").
import { execSync } from 'node:child_process';
import { readFileSync, mkdirSync, readdirSync } from 'node:fs';
import AdmZip from 'adm-zip';

execSync('npm run build:ext', { stdio: 'inherit' });
const { version } = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
mkdirSync('dist-ext', { recursive: true });
const zip = new AdmZip();
zip.addLocalFile('extension/manifest.json');
zip.addLocalFile('extension/content.js');
for (const f of readdirSync('extension/icons')) zip.addLocalFile(`extension/icons/${f}`, 'icons');
const out = `dist-ext/elevation-band-extension-v${version}.zip`;
zip.writeZip(out);
console.log('wrote', out);
