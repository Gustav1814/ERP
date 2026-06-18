import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const portalHtml = path.join(root, 'public/build/portal.html');
const assetsDir = path.join(root, 'public/build/assets');

if (!fs.existsSync(portalHtml)) {
  console.error('Portal build verification failed: public/build/portal.html is missing.');
  console.error('Run npm run build from the repo root.');
  process.exit(1);
}

const html = fs.readFileSync(portalHtml, 'utf8');
const scriptMatch = html.match(/src="([^"]+portal\.[^"]+\.js)"/);
if (!scriptMatch) {
  console.error('Portal build verification failed: portal.html has no portal entry script.');
  process.exit(1);
}

const portalScriptPath = scriptMatch[1].replace(/^\//, '');
const portalScriptFile = path.join(root, 'public', portalScriptPath);
if (!fs.existsSync(portalScriptFile)) {
  console.error(`Portal build verification failed: missing ${portalScriptPath}`);
  process.exit(1);
}

const portalSource = fs.readFileSync(portalScriptFile, 'utf8');
const forbiddenChunks = ['page-misc.', 'order-detail.', 'page-orders.', 'page-companies.'];
const hit = forbiddenChunks.find((chunk) => portalSource.includes(chunk));
if (hit) {
  console.error(`Portal build verification failed: portal bundle still depends on ${hit.replace('.', '')} (ERP shell).`);
  process.exit(1);
}

const portalCss = fs.readdirSync(assetsDir).find((name) => name.startsWith('page-portal.') && name.endsWith('.css'));
if (!portalCss) {
  console.error('Portal build verification failed: page-portal CSS bundle is missing.');
  process.exit(1);
}

const cssSource = fs.readFileSync(path.join(assetsDir, portalCss), 'utf8');
if (!cssSource.includes('portal-member-access')) {
  console.error('Portal build verification failed: login styles (portal-member-*) missing from CSS bundle.');
  process.exit(1);
}

console.log('Portal build verified:', path.relative(root, portalHtml));
