/*
 * Post-build: renders each wiki page into dist/ so crawlers that don't run JS (GPTBot, ClaudeBot, PerplexityBot,
 * OAI-SearchBot) see its text. Browsers never show it: index.html hides it and the app replaces it on mount.
 * dist/<page>/index.html: the vhost serves it for /<page> without mod_dir's trailing-slash redirect.
 * dist/index.html is also the fallback for /stats, /wheel and unknown paths, so home gets no canonical.
 */

import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const SITE = 'https://forceitembattle.net';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
// Not under node_modules/: Node 20 treats .js there as CommonJS whatever package.json says.
const ssrOut = join(root, 'dist-ssr');

const PAGES = {
    home: ['Force Item Battle for Minecraft - the McPlayHD.net edition',
        'The McPlayHD.net edition of Force Item Battle, the Minecraft gamemode where players race to collect randomly assigned items. Play on McPlayHD.net or host it yourself.'],
    'how-to-play': ['How to Play - ForceItemBattle',
        'Play Force Item Battle on McPlayHD.net, or host it yourself with the plugin, resource pack and datapack.'],
    gameplay: ['Gameplay - ForceItemBattle',
        'How a ForceItemBattle round runs, from the first item you are handed to the result screen: the loop, the four modes, the pool stages and strategy.'],
    pools: ['Item Pools - ForceItemBattle',
        'Every item ForceItemBattle can hand you, by stage and tag.'],
    structures: ['Custom Content - ForceItemBattle',
        'The custom structures and items that bring the harder parts of Minecraft, like the End, within reach of a ForceItemBattle round.'],
    commands: ['Commands - ForceItemBattle',
        'Every command in ForceItemBattle, who can use it, and when the game lets you.'],
    settings: ['Game Settings - ForceItemBattle',
        'Every ForceItemBattle round setting an operator can change in /settings, what it does, and how the standard round has it.'],
    rules: ['Rules - ForceItemBattle',
        'The rules for playing ForceItemBattle on McPlayHD.net, including which client mods are not allowed.'],
    changelog: ['Changelog - ForceItemBattle',
        'Every release of the ForceItemBattle plugin, newest first.'],
    imprint: ['Imprint - ForceItemBattle',
        'ForceItemBattle is operated by McPlayHD.net. Imprint and contact information.'],
};

// Client-only apps: listed for discovery, never pre-rendered.
const APPS = ['stats', 'wheel'];

const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const urlOf = (page) => (page === 'home' ? `${SITE}/` : `${SITE}/${page}`);

process.env.NODE_ENV ??= 'production';
await build({
    root,
    logLevel: 'warn',
    build: { ssr: 'src/prerender.jsx', outDir: ssrOut, emptyOutDir: true, copyPublicDir: false },
    // Its deep icon imports are ESM in a package without "type": "module", which Node 20 loads as CommonJS.
    ssr: { noExternal: ['lucide-react'] },
});
const { render } = await import(pathToFileURL(join(ssrOut, 'prerender.js')).href);

const template = await readFile(join(dist, 'index.html'), 'utf8');
if (!template.includes('<title>ForceItemBattle</title>') || !template.includes('<div id="root"></div>')) {
    throw new Error('dist/index.html lost the <title> or empty #root that prerender.mjs fills in.');
}

for (const [page, [title, description]] of Object.entries(PAGES)) {
    const head = [
        `<title>${attr(title)}</title>`,
        `<meta name="description" content="${attr(description)}" />`,
        `<meta property="og:title" content="${attr(title)}" />`,
        `<meta property="og:description" content="${attr(description)}" />`,
        ...(page === 'home' ? [] : [`<link rel="canonical" href="${urlOf(page)}" />`]),
    ].join('\n  ');
    const body = await render(page);
    const html = template
        .replace('<title>ForceItemBattle</title>', () => head)
        .replace('<div id="root"></div>', () => `<div id="root"><div data-prerendered>${body}</div></div>`);
    const dir = page === 'home' ? dist : join(dist, page);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'index.html'), html);
    console.log(`prerendered /${page === 'home' ? '' : page} (${Math.round(body.length / 1024)} KB)`);
}

const urls = [...Object.keys(PAGES), ...APPS].map(urlOf);
await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}
</urlset>
`);

await rm(ssrOut, { recursive: true, force: true });
