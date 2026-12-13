import { existsSync, readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const html = readFileSync('index.html', 'utf8');
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const sw = readFileSync('sw.js', 'utf8');
const css = readFileSync('nexora-modern.css', 'utf8');
const pushFunction = readFileSync('supabase/functions/send-push/index.ts', 'utf8');
const androidActivity = readFileSync('android/app/src/main/java/pl/nexora/chat/MainActivity.kt', 'utf8');
const androidManifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');

assert.match(html, /<html\b/i, 'HTML root missing');
assert.match(html, /<head\b[\s\S]*<\/head>/i, 'HTML head missing');
assert.match(html, /<body\b[\s\S]*<\/body>/i, 'HTML body missing');
const imageTags = [...html.matchAll(/<img\b[^>]*>/gi)].map(match => match[0]);
assert.ok(imageTags.every(tag => /\balt\s*=/.test(tag)), 'Every image must have accessible alt text');
assert.match(html.trimEnd(), /<\/body>\s*<\/html>$/i, 'HTML must end with body/html close tags');
assert.ok(html.includes('nexora-modern.css'), 'Modern stylesheet is not linked');
assert.ok(html.indexOf('nx-instagram-finish') < html.indexOf('</head>'), 'Late style blocks must be inside head');
assert.equal(manifest.start_url, '/', 'PWA start_url must remain root');
assert.equal(manifest.scope, '/', 'PWA scope must remain root');
assert.ok(manifest.icons?.some(icon => icon.sizes === '192x192'), 'PWA 192px icon missing');

assert.ok(!/<nav\s+class=["']bottom["']/i.test(html), 'Duplicate bottom navigation must stay removed');
assert.match(html, /class=["']nx-drawer["']/i, 'Slide-out navigation drawer missing');
assert.match(html, /class=["']nx-xmas-greeting["']/i, 'Christmas greeting banner missing');
assert.equal(existsSync('send-push.ts'), false, 'Obsolete root push function source must not return');

const declarations = [...html.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(([, name]) => name);
const duplicates = [...new Set(declarations.filter((name, index) => declarations.indexOf(name) !== index))];
assert.deepEqual(duplicates, [], 'Duplicate global function declarations: ' + duplicates.join(', '));

for (const table of ['direct_messages', 'private_messages', 'messages', 'notifications']) {
  assert.ok(pushFunction.includes('"' + table + '"'), 'Push function is missing table support: ' + table);
}
assert.ok(pushFunction.includes('x-push-webhook-secret'), 'Push webhook authentication is missing');
assert.ok(pushFunction.includes('SUPABASE_SERVICE_ROLE_KEY'), 'Push function must use server-side service role credentials');
assert.ok(!/Bearer\s+eyJ[A-Za-z0-9._-]+/.test(pushFunction), 'A service-role JWT must never be hardcoded in source');
assert.ok(androidActivity.includes('onShowFileChooser'), 'Android WebView file chooser support is missing');
assert.ok(androidActivity.includes('onPermissionRequest'), 'Android WebView media permission handling is missing');
assert.ok(androidManifest.includes('android.permission.CAMERA'), 'Android camera permission is missing');
assert.ok(androidManifest.includes('android.permission.RECORD_AUDIO'), 'Android microphone permission is missing');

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
assert.ok(sw.includes("const NX_CACHE='nexora-shell-v6'"), 'Service worker cache must be versioned to v5 after the cache refresh');
assert.ok(sw.includes("fetch(request,{cache:'no-cache'})"), 'Static assets must be refreshed from the network when online');
assert.ok(sw.includes('return await network||cached'), 'Cached static assets must only be used as an offline fallback');
assert.ok(sw.includes("await cache.put('/',response.clone())"), 'Navigation cache writes must finish before the response is returned');
assert.ok(sw.includes('await cache.put(request,response.clone())'), 'Static asset cache writes must finish before the response is returned');
assert.ok(sw.includes("url.pathname.startsWith('/auth/')"), 'Service worker must not cache auth endpoints');

const visualFixStart = html.indexOf('<style id="nx-visual-audit-fix-v8">');
const visualFixEnd = html.indexOf('</style>', visualFixStart);
const visualFix = visualFixStart >= 0 && visualFixEnd > visualFixStart ? html.slice(visualFixStart, visualFixEnd) : '';
assert.ok(visualFix, 'Visual audit fix stylesheet missing');
assert.ok(visualFix.includes('body:after{z-index:0!important;opacity:.22!important}'), 'Snow must remain behind the app');
assert.ok(visualFix.includes('.nx-mobile-brand{display:none!important}'), 'Mobile brand must be hidden by default');
assert.ok(visualFix.includes('@media(max-width:760px){.main>.nx-mobile-brand{display:flex!important}}'), 'Mobile brand must only display on mobile');
assert.ok(visualFix.includes('#vc .portal-room:after'), 'Christmas decorations must target actual room cards');
assert.ok(visualFix.includes('.chat .ch:after{content:none!important;display:none!important}'), 'Chat header pseudo-element must not disrupt header layout');


const finalFixStart = html.indexOf('<style id="nx-final-visual-regression-guard-v9">');
const finalFixEnd = html.indexOf('</style>', finalFixStart);
const finalFix = finalFixStart >= 0 && finalFixEnd > finalFixStart ? html.slice(finalFixStart, finalFixEnd) : '';
assert.ok(finalFix, 'Final visual regression guard missing');
assert.ok(finalFixStart > html.indexOf('<style id="nx-christmas-characters-v7">'), 'Final visual guard must override legacy Christmas CSS');
assert.ok(finalFix.includes('body:after{z-index:0!important;opacity:.22!important;pointer-events:none!important}'), 'Snow layer must stay behind the interface');
assert.ok(finalFix.includes('.chat .ch:after{content:none!important;display:none!important}'), 'Chat header must not receive a layout-breaking pseudo-element');
assert.ok(finalFix.includes('.chat .hmenu button.ghost{'), 'Private chat overflow menu must have explicit readable button styling');
assert.ok(finalFix.includes('color:#fff4d8!important'), 'Private chat overflow menu text must have high contrast');
assert.ok(finalFix.includes('#vc .portal-room:after{'), 'Christmas room decorations must target actual portal room cards');
assert.ok(finalFix.includes('.nx-mobile-brand{display:none!important}'), 'Mobile brand must be hidden outside mobile breakpoint');
assert.ok(finalFixStart < html.lastIndexOf('</body>'), 'Final visual guard must load before document close');


const headCloseIndex = html.indexOf('</head>');
const bodyCloseIndex = html.lastIndexOf('</body>');
assert.ok(headCloseIndex > 0 && bodyCloseIndex > headCloseIndex, 'Document head/body boundaries are invalid');
const lateStyles = [...html.slice(headCloseIndex + 7, bodyCloseIndex).matchAll(/<style\\b/gi)];
assert.equal(lateStyles.length, 0, 'Late CSS must not remain in the body');
assert.ok(finalFixEnd < headCloseIndex, 'Final visual guard must load inside head before page content');

console.log('NEXORA smoke checks passed: HTML structure, PWA manifest, ' + checked + ' inline scripts, service worker syntax and CSS braces.');

assert.ok(html.includes('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'), 'Supabase JS must use the current v2 release channel');
assert.ok(!html.includes('supabase-js/2.39.3'), 'Obsolete Supabase CDN fallback must not remain');
assert.ok(html.includes('/nexora-modern.css?v=20261213'), 'Unified visual system cache version missing');
assert.ok(androidActivity.includes('https://nexora-czat.pl/'), 'Android app must use the canonical HTTPS domain');
assert.ok(!androidActivity.includes('nexora-chat-wous.onrender.com'), 'Android app must not use the legacy Render hostname');
assert.ok(androidManifest.includes('android.permission.INTERNET'), 'Android network permission missing');
console.log('NEXORA release checks: current Supabase v2 channel, canonical Android URL and v6 app shell.');
