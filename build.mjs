// Puts the home app and the two older apps into dist/, each with the shared bar and sync.
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { precache } from './precache.mjs';

rmSync('dist', { recursive: true, force: true });
cpSync('web', 'dist', { recursive: true });
cpSync('apps/habits', 'dist/habits', { recursive: true });
execFileSync('node', ['build.mjs'], { cwd: 'apps/food', stdio: 'inherit' });

const TABS = [['/', 'Today'], ['/#plan', 'Plan'], ['/#canvas', 'Canvas'], ['/food/', 'Food'], ['/habits/', 'Habits']];
const bar = on => `<div id="los" class="${on.replaceAll('/', '') || 'home'}" role="navigation" aria-label="LifeOS">${TABS.map(([href, name]) => `<a href="${href}"${href === on ? ' aria-current="page"' : ''}>${name}</a>`).join('')}<i role="status">Not saved yet</i></div>`;
// Sidebar for the home pages and Food on a wide screen (shell.css).
const ICON = { Today: '<circle cx="9" cy="9" r="6.5"/><path d="M9 5v4l2.5 2"/>', Plan: '<rect x="2.5" y="3.5" width="13" height="12" rx="2.5"/><path d="M2.5 7.5h13M6 2v3M12 2v3"/>', Canvas: '<path d="M2 7l7-3.5L16 7l-7 3.500zM5 9v4c2.500 1.500 5.500 1.500 8 0V9"/>', Food: '<path d="M5 2v5a2 2 0 0 0 4 0V2M7 9v7M13 16V2c-2 1-2.500 4-2.500 7H13"/>', Habits: '<path d="m3 9.500 4 4 8-9"/>' };
const link = ([href, name]) => `<a href="${href}"><svg viewBox="0 0 18 18" aria-hidden="true">${ICON[name]}</svg>${name}</a>`;
const side = on => `<nav id="side" aria-label="Pages">${[['/', 'Today'], ['/#plan', 'Plan'], ['/#canvas', 'Canvas']].map(link).join('')}<p>Tracking</p>${[['/food/', 'Food'], ['/habits/', 'Habits']].map(link).join('')}${on === '/' ? '<button data-do="keys" aria-haspopup="dialog">Keys</button>' : ''}</nav>`.replace(on === '/food/' ? 'href="/food/"' : /$^/, '$& aria-current="page"');
const ABOUT = 'Calendar, reminders, food, habits and diary in one private place, in the order the day happens.';
const share = `<meta name="description" content="${ABOUT}">`;
const COLOR = { '/': '#10100f', '/food/': '#10100f', '/habits/': '#10100f' };
const head = on => `<meta name="theme-color" content="${COLOR[on]}">${share}<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="apple-mobile-web-app-title" content="LifeOS"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/icon-192.png"><link rel="stylesheet" href="/shell.css">${on === '/food/' ? '<link rel="stylesheet" href="/food.css">' : ''}<script type="module" src="/shell.js"></script>`;
// Moving between the apps fades. First in the head and not in shell.css, because the browser decides before that file has arrived.
const FADE = '<style>@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}::view-transition-group(root),::view-transition-old(root),::view-transition-new(root){animation-duration:.18s}}</style>';
function dress(html, on) {
  for (const re of [/<head>/, /<\/head>/, /<body[^>]*>/]) if (html.match(new RegExp(re, 'g'))?.length !== 1) throw new Error(`${on}: expected exactly one ${re}`);
  return html.replace('<head>', `<head>${FADE}${on === '/food/' ? '<link rel="stylesheet" href="/base.css">' : ''}`).replace('</head>', () => `${head(on)}\n</head>`).replace(/<body[^>]*>/, m => `${m}\n${bar(on)}${on === '/' || on === '/food/' ? side(on) : ''}`);
}
for (const [dir, on] of [['', '/'], ['food/', '/food/'], ['habits/', '/habits/']]) writeFileSync(`dist/${dir}index.html`, dress(readFileSync(`dist/${dir}index.html`, 'utf8'), on));

const files = JSON.stringify(precache('dist')), hash = createHash('sha256').update(files).digest('hex').slice(0, 10);
const sw = readFileSync('web/sw.js', 'utf8');
if (!sw.includes('FILES = {}') || !sw.includes('BUILD')) throw new Error('sw.js: no place for the list of files');
writeFileSync('dist/sw.js', sw.replace('FILES = {}', () => `FILES = ${files}`).replace("lifeos-BUILD", `lifeos-${hash}`));
