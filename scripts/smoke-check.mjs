import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const html = readFileSync('index.html', 'utf8');
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const sw = readFileSync('sw.js', 'utf8');
const css = readFileSync('nexora-modern.css', 'utf8');

assert.match(html, /<html\b/i, 'HTML root missing');
assert.match(html, /<head\b[\s\S]*<\/head>/i, 'HTML head missing');
assert.match(html, /<body\b[\s\S]*<\/body>/i, 'HTML body missing');
assert.match(html.trimEnd(), /<\/body>\s*<\/html>$/i, 'HTML must end with body/html close tags');
assert.ok(html.includes('nexora-modern.css'), 'Modern stylesheet is not linked');
assert.ok(html.indexOf('nx-instagram-finish') < html.indexOf('</head>'), 'Late style blocks must be inside head');
assert.equal(manifest.start_url, '/', 'PWA start_url must remain root');
assert.equal(manifest.scope, '/', 'PWA scope must remain root');
assert.ok(manifest.icons?.some(icon => icon.sizes === '192x192'), 'PWA 192px icon missing');

const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
let checked = 0;
for (const [, attrs, source] of scripts) {
  if (/\bsrc\s*=/.test(attrs) || !source.trim()) continue;
  try { new Function(source); }
  catch (error) { throw new Error('Inline script syntax error #' + (checked + 1) + ': ' + error.message); }
  checked++;
}
assert.ok(checked > 0, 'No inline scripts were checked');
new Function(sw);
let depth = 0;
for (const char of css) { if (char === '{') depth++; else if (char === '}') depth--; assert.ok(depth >= 0, 'CSS has an unexpected closing brace'); }
assert.equal(depth, 0, 'CSS braces are unbalanced');
assert.ok(sw.includes('NX_CACHE'), 'Service worker cache version missing');
assert.ok(sw.includes("url.pathname.startsWith('/auth/')"), 'Service worker must not cache auth endpoints');
console.log('NEXORA smoke checks passed: HTML structure, PWA manifest, ' + checked + ' inline scripts, service worker syntax and CSS braces.');
