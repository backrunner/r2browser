<script lang="ts">
  import { resolveLocalizedNavItem } from 'svedocs/theme/headless';
  import type { SvedocsFooterProps } from 'svedocs/theme/types';
  let { context }: SvedocsFooterProps = $props();
  const footer = $derived(context.config.theme.footer);
  const links = $derived(footer && footer.links.map(link => resolveLocalizedNavItem(link, context)));
</script>

{#if links}
  <footer class="sd-footer">
    <span>{context.t('footer.text', { site: context.config.site.name })}</span>
    <nav aria-label={context.t('nav.footer')}>
      {#each links as link}
        <a href={link.href} rel={link.external ? 'noreferrer' : undefined}>{link.label}</a>
      {/each}
      <a href="/website-notices.txt">{context.t('site.credits')}</a>
    </nav>
  </footer>
{/if}
