// Use the same frontend bundle that Tauri embeds. Nothing in this harness is shipped in the Worker.
import { chromium } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const project = new URL('../../', import.meta.url);
const output = new URL('website/static/screens/', project);
const origin = 'https://desktop.test';
const json = async path => JSON.parse(await readFile(new URL(path, project), 'utf8'));

function desktopFixture({ language, theme, version }) {
  localStorage.setItem('r2browser-language', language);
  localStorage.setItem('r2browser-theme', theme);
  const date = '2026-09-18T08:30:00Z';
  const sessions = ['Archive', 'Website'].map((name, i) => ({
    id: 'sample-' + i, name,
    config: { type: i ? 'r2' : 's3', bucket_name: i ? 'website-media' : 'project-archive', region: 'auto' },
    created_at: date, last_accessed: date, access_count: 3, is_favorite: false, tags: []
  }));
  const manifest = JSON.stringify({
    name: 'Website media',
    origin: '/assets/',
    images: [
      { file: 'cover.webp', width: 1920, height: 1080 },
      { file: 'icon.png', width: 256, height: 256 }
    ],
    formats: ['webp', 'png'],
    published: true
  }, null, 2);
  const objects = [
    ['Brand guidelines.pdf', 2513610, 'application/pdf'], ['cover.webp', 343099, 'image/webp'],
    ['Demo.mp4', 47280317, 'video/mp4'], ['favicon.ico', 13902, 'image/x-icon'],
    ['fonts.zip', 847200, 'application/zip'], ['icon.png', 4022, 'image/png'],
    ['manifest.json', manifest.length, 'application/json'], ['README.md', 1256, 'text/markdown'],
    ['robots.txt', 87, 'text/plain'], ['sitemap.xml', 4321, 'application/xml'],
    ['styles.css', 17486, 'text/css'], ['walkthrough.mp4', 156741739, 'video/mp4']
  ].map(([key, size, content_type], i) => ({
    key, size, content_type, last_modified: new Date(Date.parse(date) - i * 44560000).toISOString()
  }));
  const tasks = [
    ['Download', 'Backup.zip', 35, 'Paused'], ['Upload', 'walkthrough.mp4', 72, 'InProgress']
  ].map(([type, name, progress, status], i) => ({
    id: 'task-' + i, session_id: sessions[1].id, progress, status, created_at: date, updated_at: date,
    task_type: { [type]: { local_path: name, remote_key: name } }
  }));
  let callback = 0;
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
    transformCallback: () => ++callback, unregisterCallback() {},
    async invoke(command, args = {}) {
      switch (command) {
        case 'plugin:event|listen': return ++callback;
        case 'plugin:window|get_all_windows': return [{ label: 'main' }];
        case 'get_app_info': return { version, name: 'R2 Browser' };
        case 'get_all_session_data': return structuredClone(sessions);
        case 'get_profiles': return [];
        case 'get_session_stats': return { total_sessions: sessions.length, recent_sessions: [], favorite_sessions: [] };
        case 'record_session_access': return sessions.find(s => s.id === args.sessionId);
        case 'load_session': return sessions.find(s => s.id === args.sessionId)?.config;
        case 'list_objects': return { objects, common_prefixes: ['Assets/', 'Documents/', 'Images/', 'Videos/'], is_truncated: false };
        case 'initialize_session_tasks': return { requires_recovery_check: args.sessionId === sessions[1].id, unfinished_tasks: tasks };
        case 'generate_presigned_url': return { url: URL.createObjectURL(new Blob([manifest], { type: 'application/json' })) };
        default: return null;
      }
    }
  };
}

// A single localized share image per language keeps OG previews independent
// of the host font collection in CI.
async function shareImage(browser, language) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const copy = language === 'zh' ? 'Cloudflare R2 和 S3 的桌面文件管理器' :
    'A desktop file manager for Cloudflare R2 and S3';
  await page.setContent(`
    <!doctype html><html lang="${language}"><style>
      body { margin:0; padding:0 0 0 58px; display:flex; gap:36px; height:100vh; align-items:center;
        font:32px/1.45 system-ui,sans-serif; color:#52525b; background:#fafafa }
      section { width:420px; flex:none; text-wrap:balance }
      h1 { font:660 72px/1.08 DM; margin:18px 0; color:#18181b; letter-spacing:-3px }
      #app { width:112px; margin-left:-7px }
      #screen { width:785px; border:1px solid #18181b30; border-radius:13px;
        box-shadow:0 5px 10px #18181b0a,0 25px 60px -12px #18181b32 }
      small { display:block; margin-top:48px; font:520 25px DM; color:#71717a }
    </style>
    <section><img id="app"><h1>R2 Browser</h1>${copy}<small>r2browser.pwp.sh</small></section>
    <img id="screen"></html>`);
  const font = new URL('../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2', import.meta.url);
  const data = async url => (await readFile(url)).toString('base64');
  await page.evaluate(async ([icon, screen, font]) => {
    const face = new FontFace('DM', 'url(data:font/woff2;base64,' + font + ')', { weight: '100 900' });
    document.fonts.add(await face.load());
    document.getElementById('app').src = 'data:image/png;base64,' + icon;
    document.getElementById('screen').src = 'data:image/png;base64,' + screen;
    await Promise.all(Array.from(document.images, image => image.decode()));
    await document.fonts.ready;
  }, [await data(new URL('../app-icon.png', output)), await data(new URL(language + '-light-list.png', output)), await data(font)]);
  await page.screenshot({ path: fileURLToPath(new URL(language + '-share.png', output)) });
  await page.close();
}

const { version } = await json('package.json');
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  for (const language of ['en', 'zh']) {
    const t = await json('src/i18n/locales/' + language + '.json');
    for (const theme of ['light', 'dark']) {
      const page = await browser.newPage({
        viewport: { width: 1040, height: 656 }, deviceScaleFactor: 2,
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/146.0.0.0 Safari/537.36',
        colorScheme: theme, locale: language, timezoneId: 'UTC', reducedMotion: 'reduce'
      });
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on('pageerror', err => errors.push(err));
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        const path = url.pathname === '/' ? '/index.html' : url.pathname;
        return route.fulfill({ path: fileURLToPath(new URL('dist' + path, project)) });
      });
      await page.addInitScript(desktopFixture, { language, theme, version });
      const button = name => page.getByRole('button', { name, exact: true });
      const capture = async view => {
        await page.mouse.move(1, 1);
        await page.evaluate(() => document.fonts.ready);
        if (errors.length) throw errors[0];
        const name = [language, theme, view].join('-') + '.png';
        await page.screenshot({ path: fileURLToPath(new URL(name, output)), animations: 'disabled' });
        console.log(name);
      };
      await page.goto(origin);
      await page.getByRole('button', { name: /^Archive/ }).click();
      await button(t.tabs.newSession).click();
      await page.getByRole('button', { name: /^Website/ }).click();
      const file = page.locator('[data-file-item]').filter({ hasText: 'manifest.json' });
      await file.click();
      await capture('list');
      await button(t.fileManager.gridView).click();
      await file.waitFor();
      await capture('grid');
      await button(t.fileManager.listView).click();
      await file.dblclick();
      await page.getByRole('dialog').getByText(/Website media/).first().waitFor();
      await capture('preview');
      await page.keyboard.press('Escape');
      await button(t.fileManager.tasks).click();
      await page.getByText('Backup.zip', { exact: true }).waitFor();
      await capture('tasks');
      await page.close();
    }
    await shareImage(browser, language);
  }
} finally {
  await browser.close();
}
