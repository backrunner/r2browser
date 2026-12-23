<script lang="ts">
  import { onMount } from 'svelte';
  import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import { faApple } from '@fortawesome/free-brands-svg-icons/faApple';
  import { faWindows } from '@fortawesome/free-brands-svg-icons/faWindows';
  import { faLinux } from '@fortawesome/free-brands-svg-icons/faLinux';
  import type { SvedocsThemeContext } from 'svedocs/theme/types';
  import { resolveLocalizedHref } from 'svedocs/theme/headless';
  import { releasesUrl, type Catalog, type Channel } from './releases';
  import Screenshots from './Screenshots.svelte';

  let { context }: { context: SvedocsThemeContext } = $props();
  const t = $derived(context.t);
  const link = (path: string) => resolveLocalizedHref(path, context);
  const channels: Channel[] = ['stable', 'beta'];
  let catalog = $state<Catalog>();
  let choice = $state<Channel>();
  const active = $derived(choice ?? (catalog?.stable === null && catalog.beta ? 'beta' : 'stable'));
  const selected = $derived(catalog?.[active]);
  const release = $derived(typeof selected === 'object' ? selected : null);
  const packages = $derived(release?.installers.map(pkg => {
    const mac = pkg.platform.startsWith('darwin');
    const windows = pkg.platform.startsWith('windows');
    const os = mac ? 'macOS' : windows ? 'Windows' : 'Linux';
    const label = os + ' · ' + (mac ? t(pkg.platform === 'darwin-aarch64' ? 'dl.apple' : 'dl.intel') : 'x64');
    const [width, height, , , path] = (mac ? faApple : windows ? faWindows : faLinux).icon;
    return { ...pkg, label, width, height, path };
  }) ?? []);
  let controller: AbortController | undefined;

  async function refresh() {
    controller?.abort();
    const request = new AbortController();
    controller = request;
    catalog = undefined;
    try {
      const response = await fetch('/api/releases', { signal: AbortSignal.any([request.signal, AbortSignal.timeout(13000)]) });
      if (!response.ok) throw new Error();
      const data: Catalog = await response.json();
      if (!request.signal.aborted) catalog = data;
    } catch {
      if (!request.signal.aborted) catalog = { stable: 'unavailable', beta: 'unavailable' };
    }
  }
  onMount(() => { void refresh(); return () => controller?.abort(); });
</script>

<div class="landing not-prose">
  <div class="hero">
    <div class="intro">
      <img class="app-icon" src="/app-icon.png" alt="" width="88" height="88" />
      <h1>R2 Browser</h1>
      <p>{t('site.summary')}</p>
      <div class="actions">
        <a class="primary" href="#download"><ArrowDownToLine size={18}/>{t('site.download')}{release?.version.includes('-beta.') ? ' Beta' : ''}</a>
        <a href={link('/docs')}>{t('site.start')}<ArrowRight size={16}/></a>
      </div>
      <div class="availability">{t('site.platforms')}</div>
    </div>
    <Screenshots {context}/>
  </div>

  <section id="download" aria-labelledby="download-heading">
    <div class="download-header" id={context.localeCode === "zh" ? "下载" : undefined}>
      <h2 id="download-heading">{t('dl.title')}</h2>
      <div class="channels">
        {#each channels as channel}
          <button aria-pressed={channel === active} onclick={() => choice = channel}>{t('dl.' + channel)}</button>
        {/each}
      </div>
    </div>
    <div class="description" aria-live="polite">
      {#if !catalog}{t('dl.pending')}
      {:else if selected === 'unavailable'}
        {t('dl.error')} <button onclick={refresh}>{t('dl.retry')}</button>
      {:else if release}
        <strong>v{release.version}</strong> · <time datetime={release.date}>{release.date.slice(0, 10)}</time>
        {#if release.cached}<span>{t('dl.stale')}</span>{/if}
        {#if release.version.includes('-beta.')}<span>{t('dl.betaNote')}</span>
        {:else if active === 'beta'}<span>{t('dl.promoted')}</span>{/if}
      {:else}{t('dl.empty')}{/if}
    </div>
    {#if release}
      <div class="packages">
        {#each packages as pkg}
          <a href={pkg.url} aria-label={t('dl.action', { name: pkg.label + ' .' + pkg.format })}>
            <svg aria-hidden="true" width="21" height="21" viewBox={'0 0 ' + pkg.width + ' ' + pkg.height} fill="currentColor"><path d={String(pkg.path)}/></svg>
            <strong>{pkg.label}</strong><code>.{pkg.format}</code>
            <span>{t(['deb', 'rpm'].includes(pkg.format) ? 'dl.manual' : 'dl.automatic')}</span>
            <small>{(pkg.size / 1e6).toFixed(1)} MB</small><ArrowDownToLine size={17}/>
          </a>
        {/each}
      </div>
    {/if}
    <div class="resources">
      <a href={link('/docs/updates')}>{t('dl.help')} <ArrowRight size={15}/></a>
      {#if release}
        <a href={releasesUrl + '/download/v' + release.version + '/SHA256SUMS'}>{t('dl.checksums')} <ArrowDownToLine size={14}/></a>
        <a href={releasesUrl + '/tag/v' + release.version}>{t('dl.notes')} <ArrowUpRight size={15}/></a>
      {/if}
      <a href={releasesUrl}>{t('dl.history')} <ArrowUpRight size={15}/></a>
    </div>
  </section>
</div>

<style>
  .landing { width:min(1220px,92%); margin:auto; color:var(--sd-ink) }
  .hero {
    display:grid; grid-template-columns:minmax(0, .56fr) minmax(0,1fr); gap:5%;
    align-items:center; padding:clamp(68px,7vw,108px) 0 clamp(60px,6vw,92px);
  }
  .intro { padding-bottom:48px }
  .app-icon { display:block; filter:drop-shadow(0 2px 2px #09090b10); margin:0 0 18px -5px; width:clamp(68px,6.4vw,92px); height:auto }
  h1,h2 { margin:0; text-wrap:balance; font-family:var(--font-sans); line-height:1.08 }
  h1 { font-size:clamp(48px,5vw,68px); letter-spacing:-.05em; word-spacing:.025em; font-weight:660 }
  p { font-size:clamp(16px,1.36vw,19px); letter-spacing:-.014em; max-width:38ch; color:var(--sd-muted); margin:18px 0 28px; line-height:1.6 }
  :global(html[lang^="zh"]) p { line-height:1.8; letter-spacing:0; text-wrap:balance }
  .actions,.actions a,.download-header,.channels,.resources,.resources a { display:flex; align-items:center; gap:10px }
  .actions a {
    font-size:15px; height:47px; padding:0 19px; border-radius:11px; font-weight:600;
    background:var(--sd-panel); border:1px solid var(--sd-line); box-shadow:var(--shadow);
    transition:transform .18s, box-shadow .18s, border-color .18s;
  }
  .actions a.primary { color:var(--sd-bg); background:var(--sd-ink); border-color:transparent }
  .actions a:hover { transform:translateY(-2px); box-shadow:var(--lift); border-color:var(--frame-line) }
  .actions a:active { transform:translateY(0); box-shadow:none }
  .availability { margin-top:15px; color:var(--sd-muted); font-size:13px }
  #download { border-top:1px solid var(--sd-line); padding:56px 0 80px; scroll-margin-top:64px; min-height:510px }
  .download-header { scroll-margin-top:100px; justify-content:space-between; flex-wrap:wrap; gap:16px }
  h2 { font-size:clamp(27px,2.7vw,37px); font-weight:640; letter-spacing:-.047em }
  .channels { border-radius:11px; background:var(--soft); gap:2px; padding:4px }
  button { cursor:pointer; font:inherit }
  .channels button {
    font-size:14px; padding:7px 18px; border-radius:8px; color:var(--sd-muted); font-weight:550;
    transition:background .18s, color .18s, box-shadow .18s;
  }
  .channels button:hover { color:var(--sd-ink) }
  .channels button[aria-pressed=true] { background:var(--sd-panel); color:var(--sd-ink); box-shadow:var(--shadow) }
  .description { margin:14px 0 26px; color:var(--sd-muted); font-size:15px; line-height:1.6 }
  .description strong { color:var(--sd-ink); font-weight:600 }
  .description span { margin-inline-start:14px }
  .description button { text-decoration:underline; text-underline-offset:3px; color:var(--sd-accent) }
  .packages { border:1px solid var(--sd-line); border-radius:16px; background:var(--sd-panel); box-shadow:var(--shadow) }
  .packages a {
    display:grid; grid-template-columns:26px 1.3fr .65fr 1fr 85px 30px; align-items:center;
    gap:16px; padding:17px 24px; transition:background .18s;
  }
  .packages a:first-child { border-radius:15px 15px 0 0 }
  .packages a:last-child { border-radius:0 0 15px 15px }
  .packages a+a { border-top:1px solid var(--sd-line) }
  .packages a:hover { background:var(--soft) }
  .packages a :global(svg:last-child) { justify-self:end; transition:transform .18s }
  .packages a:hover :global(svg:last-child) { transform:translateY(2px); color:var(--sd-accent) }
  .packages strong { font-weight:580 }
  .packages code,.packages span,.packages small,.resources { color:var(--sd-muted); font-size:14px }
  .packages small { text-align:right; font-variant-numeric:tabular-nums }
  .resources { flex-wrap:wrap; gap:14px 28px; margin-top:24px }
  .resources a { gap:5px }
  .resources a:hover { color:var(--sd-accent) }
  @media (max-width:1100px) {
    .hero { gap:3%; grid-template-columns:minmax(0,.62fr) minmax(0,1fr) }
    .actions a { padding:0 15px; gap:8px }
    .intro { padding-bottom:20px }
  }
  @media (max-width:980px) {
    .hero { grid-template-columns:1fr; gap:40px; padding:56px 0 }
    .intro { padding:0; text-align:center }
    .app-icon { margin:0 auto 14px }
    .actions { justify-content:center }
    p { margin:15px auto 24px; max-width:48ch; text-wrap:balance }
    .packages a { grid-template-columns:22px 1.25fr .65fr 1fr 75px 18px; gap:12px; padding:17px }
  }
  @media (max-width:740px) {
    .packages a { grid-template-columns:23px 1fr auto 19px; padding:15px 14px; gap:5px 10px }
    .packages a > svg:first-child { grid-row:1/3 }
    .packages a :global(svg:last-child) { grid-row:1/3; grid-column:4 }
    .packages strong { font-size:14px }
    .packages span { grid-column:2 }
    .packages code,.packages span,.packages small { font-size:12px }
    .packages code { text-align:right }
    .description span { display:block; margin:5px 0 }
    #download { padding:40px 0 56px }
  }
  @media (max-width:550px) {
    .hero { padding:42px 0 36px; gap:33px }
    .app-icon { width:64px }
    p { padding-inline:7px; font-size:15px }
    .actions a { font-size:14px; height:45px }
    .availability { font-size:12px }
    .channels { margin-top:4px }
    .channels button { padding:7px 14px }
    .resources { gap:14px 18px; font-size:13px }
  }
  @media (max-width:370px) {
    .packages a { gap:4px 6px; padding:14px 9px }
    .actions a { padding:0 10px; gap:5px }
    .packages strong { font-size:13px }
    h1 { font-size:43px }
  }
</style>
