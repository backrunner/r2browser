import { defineConfig } from 'svedocs/config';
import { zh } from './src/lib/messages.ts';
import { repository } from './src/lib/releases.ts';

const sans = '"DM Sans Variable", -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

export default defineConfig({
  site: {
    name: 'R2 Browser', title: 'R2 Browser',
    description: 'A desktop file manager for Cloudflare R2 and S3-compatible storage.',
    url: 'https://r2browser.pwp.sh'
  },
  build: { mode: 'static' },
  seo: { ogImage: false },
  theme: {
    defaultMode: 'system', readingStyle: 'plain',
    palette: { neutral: 'zinc', accent: '#b34309' },
    fonts: { sans, display: sans, mono: 'ui-monospace, SFMono-Regular, Consolas, monospace' },
    radius: '12px',
    brand: { label: 'R2 Browser', logo: '/app-icon.png', mark: false, href: '/' },
    nav: [
      { label: 'Download', labelKey: 'site.download', href: '/#download' },
      { label: 'Guides', labelKey: 'site.guides', href: '/docs' },
      { label: 'Updates', labelKey: 'site.updates', href: '/docs/updates' }
    ],
    social: [{ label: 'GitHub', href: repository, external: true }],
    footer: {
      text: 'R2 Browser · Open source under Apache 2.0',
      links: [
        { label: 'Data & privacy', labelKey: 'site.privacy', href: '/privacy' },
        { label: 'Report an issue', labelKey: 'site.support', href: repository + '/issues', external: true },
        { label: 'License', labelKey: 'site.license', href: repository + '/blob/main/LICENSE', external: true }
      ]
    }
  },
  search: { provider: 'local', scope: 'current' },
  ai: false,
  agent: { enabled: true, markdown: true, llms: true, negotiation: false },
  checks: { assets: true, translations: true },
  i18n: {
    defaultLocale: 'en',
    locales: [
      { code: 'en', label: 'English', hreflang: 'en', ogLocale: 'en_US' },
      { code: 'zh', label: '简体中文', hreflang: 'zh-CN', ogLocale: 'zh_CN' }
    ],
    messages: {
      zh,
      en: {
        'site.download': 'Download', 'site.guides': 'Guides', 'site.updates': 'Updates',
        'site.credits': 'Website credits', 'site.privacy': 'Data & privacy', 'site.license': 'License', 'site.support': 'Report an issue',
        'site.summary': 'A desktop file manager for Cloudflare R2 and S3. Copy files between tabs, double-click to preview, and resume interrupted transfers.',
        'site.start': 'Get started',
        'site.platforms': 'For macOS, Windows and Linux',
        'screen.title': 'App screenshots',
        'screen.expand': 'Enlarge app screenshot',
        'screen.close': 'Close screenshot',
        'screen.list': 'List',
        'screen.grid': 'Grid',
        'screen.preview': 'Preview',
        'screen.tasks': 'Transfers',
        'screen.listAlt': 'The file list shows manifest.json selected. Switch buckets using the tabs at the top.',
        'screen.gridAlt': 'Grid view arranges folders and files by name. Use the list icon in the toolbar to switch back.',
        'screen.previewAlt': 'Double-click manifest.json to open a preview with syntax highlighting.',
        'screen.tasksAlt': 'Open Tasks in the top right to check upload progress or resume a paused download.',
        'dl.title': 'Download R2 Browser', 'dl.stable': 'Stable', 'dl.beta': 'Beta',
        'dl.pending': 'Checking releases…', 'dl.empty': 'No release has been published on this channel yet.',
        'dl.error': 'This channel is temporarily unavailable. See GitHub for published releases.',
        'dl.stale': 'Showing cached release information.', 'dl.retry': 'Retry',
        'dl.notes': 'Release notes', 'dl.history': 'All releases', 'dl.checksums': 'Checksums',
        'dl.betaNote': 'This is a prerelease. Try it with non-critical data first.',
        'dl.promoted': 'The beta channel currently points to a newer stable release.',
        'dl.help': 'Installation and updates', 'dl.intel': 'Intel', 'dl.apple': 'Apple silicon',
        'dl.automatic': 'In-app updates', 'dl.manual': 'Manual updates',
        'dl.action': 'Download {name}'
      }
    }
  }
});
