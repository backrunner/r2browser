import { expect, test } from '@playwright/test';
import { releasesUrl } from '../src/lib/releases';
import { artifactName, TARGETS } from '../../scripts/release-contract.mjs';

function release(version: string) {
  return {
    version, date: '2026-09-01T01:02:03Z',
    installers: Object.entries(TARGETS).flatMap(([target, config]) => config.installers.map(ext => ({
      platform: config.platform, format: ext.slice(1), size: 10000000,
      url: `${releasesUrl}/download/v${version}/${artifactName(version, target, ext)}`
    })))
  };
}

const beta = release('1.2.0-beta.2');
const stable = release('1.1.0');

test.beforeEach(async ({ page }) => {
  await page.route('**/api/releases', route => route.fulfill({ json: { stable, beta } }));
});

test('desktop screenshots match the active locale, theme and view', async ({ page }) => {
  for (const lang of ['en', 'zh']) {
    await page.goto(lang === 'en' ? '/' : '/zh/');
    await expect(page.locator('.packages a')).toHaveCount(6);
    const image = page.locator('.screen img');
    for (const theme of ['light', 'dark']) {
      if (await page.locator('html').getAttribute('data-theme') !== theme) {
        await page.locator('.sd-theme-toggle').click();
      }
      for (const [index, view] of ['list', 'grid', 'preview', 'tasks'].entries()) {
        const button = page.locator('figcaption button').nth(index);
        await button.click();
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        await expect(image).toHaveAttribute('src', ['/screens/' + lang, theme, view + '.png'].join('-'));
        await image.evaluate((el: HTMLImageElement) => el.decode());
        expect(await image.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([2080, 1312]);
      }
    }
    await page.locator('.screen').click();
    const modal = page.getByRole('dialog');
    await expect(modal.locator('img')).toHaveAttribute('src', /tasks.png$/);
    await page.keyboard.press('ArrowRight');
    await expect(modal.locator('img')).toHaveAttribute('src', /list.png$/);
    await page.keyboard.press('ArrowLeft');
    await expect(modal.locator('img')).toHaveAttribute('src', /tasks.png$/);
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expect(page.locator('.screen')).toBeFocused();
  }
});

test('mobile zoom allows scrolling to details and close stays in view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Enlarge app screenshot' }).click();
  const modal = page.getByRole('dialog');
  await modal.getByRole('button', { name: 'Transfers' }).click();
  await expect.poll(() => modal.locator('.scroll').evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  const close = modal.getByRole('button', { name: 'Close screenshot' });
  await expect(close).toBeInViewport();
  await close.click();
  await expect(modal).toBeHidden();
});

test('both the navigation bar and localised guide lead to downloads', async ({ page }) => {
  for (const path of ['/docs/updates/', '/docs/zh/updates/']) {
    for (const selector of ['.sd-topnav', '.sd-prose']) {
      await page.goto(path);
      await page.locator(selector + ' a[href*="#"]').filter({ hasText: /download|下载/i }).first().click();
      await expect(page.locator('.packages a').first()).toBeInViewport();
      await expect(page.locator('html')).toHaveAttribute('lang', path.includes('/zh/') ? 'zh-CN' : 'en');
    }
  }
});

test('default stable, optional beta, immutable direct links and checksums', async ({ page }) => {
  await page.goto('/');
  await page.locator('.actions .primary').click();
  await expect(page).toHaveURL(/#download$/);
  await expect(page.locator('.packages a').first()).toBeInViewport();
  for (const data of [stable, beta]) {
    if (data === beta) await page.getByRole('button', { name: 'Beta' }).click();
    await expect(page.locator('.description')).toContainText(data.version);
    await expect(page.getByRole('link', { name: 'Checksums' })).toHaveAttribute('href', `${releasesUrl}/download/v${data.version}/SHA256SUMS`);
    const urls = await page.locator('.packages a').evaluateAll(links => links.map(link => link.getAttribute('href')));
    expect(urls).toEqual(data.installers.map(pkg => pkg.url));
  }
});

test('failed request, retry, beta only, unpublished stable and cached data', async ({ page }) => {
  let offline = true;
  await page.route('**/api/releases', route => offline ? route.fulfill({ status: 503 }) :
    route.fulfill({ json: { stable: null, beta: { ...beta, cached: true } } }));
  await page.goto('/zh/');
  await expect(page.getByText('所有版本')).toHaveAttribute('href', releasesUrl);
  await expect(page.getByRole('button', { name: '重试' })).toBeVisible();
  offline = false;
  await page.getByRole('button', { name: '重试' }).click();
  await expect(page.locator('.description')).toContainText('缓存');
  await expect(page.locator('.primary')).toContainText('Beta');
  await page.getByRole('button', { name: '稳定版' }).click();
  await expect(page.getByText('此渠道尚未发布版本。')).toBeVisible();
  await expect(page.locator('.packages a')).toHaveCount(0);
});

test('localized guides, search, theme and privacy', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.packages a')).toHaveCount(6);
  await page.locator('.sd-scope-trigger').click();
  await page.getByRole('menuitemradio', { name: '简体中文' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await page.getByRole('link', { name: '快速上手' }).click();
  await expect(page).toHaveURL(/\/docs\/zh\/?$/);
  await page.reload();
  await expect(page.locator('main h1')).toContainText('连接第一个存储桶');
  await page.locator('.sd-theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('.sd-search-trigger').click();
  await page.locator('.sd-search-box input').fill('分片');
  await expect(page.locator('.sd-search-results')).toContainText('暂停');
  await page.keyboard.press('Escape');
  await page.locator('.sd-footer a').filter({ hasText: '数据与隐私' }).click();
  await expect(page).toHaveURL(/\/zh\/privacy\/?$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://r2browser.pwp.sh/zh/privacy/');
  await expect(page.locator('link[hreflang="en"]')).toHaveAttribute('href', 'https://r2browser.pwp.sh/privacy/');
});

test('mobile navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await page.goto('/zh/');
  await expect(page.locator('.packages a')).toHaveCount(6);
  await page.locator('.sd-menu-button').click();
  await page.locator('.sd-topbar-menu').getByText('版本更新', { exact: true }).first().click();
  await expect(page).toHaveURL(/\/docs\/zh\/updates\/?$/);
  await expect(page.locator('main h1')).toContainText('安装与更新');
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    for (const path of ['/', '/zh/', '/docs/updates/', '/docs/zh/browsing/', '/privacy/']) {
      await page.emulateMedia({ colorScheme: path.includes('zh') ? 'dark' : 'light' });
      await page.goto(path);
      await expect(page.locator('main')).toHaveCount(1);
      await expect(page.locator('.sd-footer a').first()).toBeVisible();
      await expect(page.locator('.sd-footer a').last()).toBeVisible();
      if (path === '/' || path === '/zh/') await expect(page.locator('.packages a')).toHaveCount(6);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
    }
  });
}

test('static endpoints and 404 recovery', async ({ request }) => {
  for (const path of ['/docs/zh/updates/index.md', '/website-notices.txt', '/llms.txt', '/llms-full.txt', '/robots.txt', '/sitemap.xml']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
  const missing = await request.get('/docs/zh/unknown/');
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain('未找到页面');
});
