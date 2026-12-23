<script lang="ts">
  import Site from '#lib/Site.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
</script>

<Site {data} />
