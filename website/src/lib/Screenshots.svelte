<script lang="ts">
  import { onMount, tick } from 'svelte';
  import List from '@lucide/svelte/icons/list';
  import Grid from '@lucide/svelte/icons/layout-grid';
  import FileCode from '@lucide/svelte/icons/file-code-2';
  import ArrowDownUp from '@lucide/svelte/icons/arrow-down-up';
  import Maximize from '@lucide/svelte/icons/maximize-2';
  import X from '@lucide/svelte/icons/x';
  import type { SvedocsThemeContext } from 'svedocs/theme/types';

  let { context }: { context: SvedocsThemeContext } = $props();
  const t = $derived(context.t);
  const views = [['list', List], ['grid', Grid], ['preview', FileCode], ['tasks', ArrowDownUp]] as const;
  let current = $state(0);
  let dark = $state(false);
  let dialog: HTMLDialogElement;
  let scrollArea: HTMLDivElement;
  const view = $derived(views[current][0]);
  const source = $derived('/screens/' + context.localeCode + '-' + (dark ? 'dark' : 'light') + '-' + view + '.png');
  const caption = $derived(t('screen.' + view + 'Alt'));

  onMount(() => {
    const sync = () => { dark = document.documentElement.dataset.theme === 'dark'; };
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    sync();
    return () => observer.disconnect();
  });

  async function show(index: number) {
    current = (index + views.length) % views.length;
    await tick();
    if (dialog.open) {
      scrollArea.scrollTop = 0;
      scrollArea.scrollLeft = view === 'tasks' ? scrollArea.scrollWidth : 0;
    }
  }

  function move(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    void show(current + (event.key === 'ArrowRight' ? 1 : -1));
  }
</script>

{#snippet controls()}
  <div class="views" role="group" aria-label={t('screen.title')}>
    {#each views as [name, Icon], index}
      <button type="button" aria-pressed={index === current} onclick={() => show(index)}>
        <Icon size={15} />{t('screen.' + name)}
      </button>
    {/each}
  </div>
{/snippet}

<figure>
  <button class="screen" aria-haspopup="dialog" aria-label={t('screen.expand')}
    onclick={() => { dialog.showModal(); void show(current); }}>
    <img src={source} alt={caption} width="1040" height="656" fetchpriority="high" />
    <span><Maximize size={17}/></span>
  </button>
  <figcaption>
    {@render controls()}
    <span class="sd-visually-hidden" aria-live="polite">{caption}</span>
  </figcaption>
</figure>

<dialog closedby="any" bind:this={dialog} aria-label={t('screen.title')} onkeydown={move}>
  <header>
    {@render controls()}
    <button class="close" aria-label={t('screen.close')} onclick={() => dialog.close()}><X size={20}/></button>
  </header>
  <div class="scroll" bind:this={scrollArea}>
    <img src={source} alt={caption} width="1040" height="656"/>
  </div>
  <p aria-live="polite">{caption}</p>
</dialog>

<style>
  figure { min-width:0; margin:0; position:relative }
  .screen {
    display:block; position:relative; width:100%; border-radius:12px; overflow:hidden;
    background:var(--sd-panel); cursor:zoom-in; border:1px solid var(--frame-line);
    box-shadow:var(--window-shadow); transition:transform .24s ease, box-shadow .24s ease;
  }
  .screen img { width:100%; height:auto; display:block }
  .screen span {
    position:absolute; right:14px; bottom:14px; padding:9px; color:var(--sd-ink);
    border-radius:9px; background:var(--sd-panel); box-shadow:var(--lift); border:1px solid var(--sd-line);
    opacity:0; transition:opacity .18s;
  }
  @media (hover:none) { .screen span { opacity:1; bottom:6px; right:6px; padding:6px } }
  @media (hover:hover) {
    .screen:hover { transform:translateY(-3px) }
  }
  .screen:is(:hover,:focus-visible) span { opacity:1 }
  figcaption, header, .views, button { display:flex; align-items:center; justify-content:center }
  figcaption { margin:23px 0 0 }
  .views { gap:3px }
  .views button, .close {
    border:1px solid transparent; border-radius:9px; gap:7px; font:550 14px/1.2 var(--font-sans);
    height:37px; padding:0 12px; color:var(--sd-muted); cursor:pointer;
    transition:background .18s, color .18s, box-shadow .18s;
  }
  .views button:hover, .close:hover { background:var(--soft); color:var(--sd-ink) }
  .views button[aria-pressed=true] {
    background:var(--sd-panel); color:var(--sd-ink); border-color:var(--sd-line); box-shadow:var(--shadow);
  }
  dialog {
    position:fixed; width:min(1152px,95vw); max-width:none; max-height:94dvh; padding:0;
    margin:auto; background:var(--sd-panel); border-radius:18px; color:var(--sd-ink);
    border:1px solid var(--sd-line); box-shadow:var(--window-shadow); overflow:auto;
  }
  dialog::backdrop { background:rgb(9 9 11 / 54%); backdrop-filter:blur(8px) }
  header { justify-content:space-between; padding:11px 14px; border-bottom:1px solid var(--sd-line) }
  .close { padding:0; width:37px; flex:none }
  .scroll { overflow:auto; max-height:calc(94dvh - 132px); overscroll-behavior:contain }
  .scroll img { display:block; width:100%; min-width:865px; max-width:none; height:auto }
  p { padding:15px 18px; margin:0; border-top:1px solid var(--sd-line); font-size:14px; color:var(--sd-muted) }
  @media (max-width:600px) {
    .screen { border-radius:8px }
    .views button { font-size:13px; padding:0 8px; gap:5px; height:40px }
    figcaption { margin-top:13px }
    header { padding:7px }
    dialog .views :global(svg) { display:none }
    dialog .views button { padding:0 6px }
  }
  @media (max-width:380px) {
    .views :global(svg) { display:none }
    .views button { padding:0 7px }
    .close { width:29px }
  }
</style>
