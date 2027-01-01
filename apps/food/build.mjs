// Builds the food page into one self-contained file. Run by the root build.mjs.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, cpSync } from 'node:fs';

const SRC = 'index.html';
const DIST = '../../dist/food';
const TMP_IN = '.tw-input.css';
const TMP_OUT = '.tw-output.css';

const fail = (msg) => { console.error('Build failed: ' + msg); process.exit(1); };
const readFirst = (paths, label) => {
  const p = paths.find(existsSync);
  if (!p) fail('missing ' + label + '. Run "npm install" first.');
  return readFileSync(p, 'utf8');
};
const inlineSafe = (js) => js.replace(/<\/script/gi, '<\\/script');

let html = readFileSync(SRC, 'utf8');

const tags = {
  tailwindCdn: /[ \t]*<script src="https:\/\/cdn\.tailwindcss\.com[^"]*"><\/script>[ \t]*\r?\n?/,
  tailwindCfg: /[ \t]*<script>(?:(?!<\/script>)[\s\S])*?tailwind\.config\s*=(?:(?!<\/script>)[\s\S])*?<\/script>[ \t]*\r?\n?/,
  chart: /[ \t]*<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js[^"]*"><\/script>/,
  qr: /[ \t]*<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/html5-qrcode[^"]*"><\/script>/
};
for (const [name, re] of Object.entries(tags)) if (!re.test(html)) fail('could not find ' + name + ' in ' + SRC);

const chartJs = readFirst(['../../node_modules/chart.js/dist/chart.umd.js'], 'chart.js');
const qrJs = readFirst(['../../node_modules/html5-qrcode/html5-qrcode.min.js'], 'html5-qrcode');


let css;
try {
  writeFileSync(TMP_IN, '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n');
  execFileSync(process.execPath, ['../../node_modules/tailwindcss/lib/cli.js', '-c', 'tailwind.config.cjs', '-i', TMP_IN, '-o', TMP_OUT, '--minify'], { stdio: 'inherit' });
  css = readFileSync(TMP_OUT, 'utf8');
} finally {
  rmSync(TMP_IN, { force: true });
  rmSync(TMP_OUT, { force: true });
}
if (css.length < 5000) fail('compiled CSS looks empty');

const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || 'App';

html = html
  .replace(tags.tailwindCdn, '').replace(tags.tailwindCfg, '')
  .replace(tags.chart, () => '<script>' + inlineSafe(chartJs) + '</script>')
  .replace(tags.qr, () => '<script>' + inlineSafe(qrJs) + '</script>')
  // Last in <head>, where the CDN used to inject its styles, so cascade order is unchanged.
  .replace('</head>', () => '<style id="tailwind-compiled">' + css + '</style>\n</head>');

const leftover = html.match(/<(?:script|link)\b[^>]*\b(?:src|href)="https?:[^"]*"/i);
if (leftover) fail('external dependency still present: ' + leftover[0].slice(0, 120));

mkdirSync(DIST, { recursive: true });
cpSync('foods-generic.json', DIST + '/foods-generic.json'); // generic foods, fetched lazily by the app (scripts/build-foods.mjs)
writeFileSync(DIST + '/index.html', html);
console.log('Built ' + DIST + '/ (index.html ' + Math.round(html.length / 1024) + ' KB)');
