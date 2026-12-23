<script lang="ts">
  import { DocsApp } from 'svedocs/theme';
  import themeComponents from 'virtual:svedocs/theme-components';
  import loadSearch from 'virtual:svedocs/search-loader';
  import type { Component, ComponentProps, Snippet } from 'svelte';
  import type { SvedocsThemeContext } from 'svedocs/theme/types';
  import Landing from './Landing.svelte';
  import type { PageData } from '../routes/$types';

  // Svedocs exposes landing as a legacy named slot. Declare its Svelte 5 snippet shape.
  const Shell: Component<ComponentProps<typeof DocsApp> & {
    landing: Snippet<[{ context: SvedocsThemeContext }]>
  }> = DocsApp;
  let { data }: { data: PageData } = $props();
</script>

<Shell {...data} {themeComponents} {loadSearch}>
  {#snippet landing({ context })}
    <Landing {context} />
  {/snippet}
</Shell>
