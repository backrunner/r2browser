# R2 Browser website

Svedocs 0.5.0, SvelteKit and Cloudflare Workers static assets. English is served at `/` and `/docs/`, Simplified Chinese at `/zh/` and `/docs/zh/`. The screenshot gallery uses the desktop frontend with local sample data. No storage account is involved.

## Develop

Run in `website/` with Node 24 and pnpm 12.14.0. The site has its own lockfile. Keep `svedocs` and `svedocs-cli` on the same version.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

The Vite development server runs the same release lookup as the Worker. To test the production assets and edge cache locally, run `pnpm build` and `pnpm preview`. Open [the local site](http://localhost:48741/) and [its release catalogue](http://localhost:48741/api/releases).

## Refresh screenshots

The app icon source is `docs/assets/logo.svg` in the repository root. After editing it, run `pnpm run icons` from the root to regenerate the desktop bundles, settings icon and website icon. Then refresh the screenshots below to update the social images.

Install the root and site dependencies and run `pnpm exec playwright install --only-shell chromium` in this directory. After desktop changes run `pnpm run capture:app` here. It builds the actual React frontend from the parent directory and opens the Tauri frontend bundle in Chromium. The capture script supplies local IPC results, blocks external requests, opens two tabs, selects a file, changes view, double-clicks to preview JSON and opens the task panel. It captures the Linux layout in both languages and themes. Check the 16 screenshots and two social images in `static/screens/` before committing. Use a host with Chinese fonts. The site builds independently from these assets.

## Check and deploy

```sh
pnpm run deploy:check
pnpm exec playwright install --only-shell chromium
pnpm run test:browser
```

The first command runs Svelte and Worker type checks, strict translation and link checks, offline distribution tests, static build and Wrangler deployment dry run. Playwright starts the local Worker if needed. Download scenarios use fixtures so CI can exercise stable and beta even before both exist.

The production domain is `r2browser.pwp.sh`. Keep `wrangler.jsonc`, `svedocs.config.ts` and canonical URL tests in sync if changing it. For an authorized production deployment, verify the Cloudflare account and zone with `pnpm exec wrangler whoami` and run `pnpm run deploy`. This binds the custom domain and uploads the Worker and assets. CI only validates. The Worker needs no GitHub credentials.

Verify both languages, a direct guide URL, a missing URL, `/api/releases`, `/sitemap.xml`, `/llms.txt` and a download on the deployed domain. The generated share previews and the desktop About links also use this domain.

## Verify a live release

Install minisign and Playwright Chromium. Run `pnpm run verify:downloads` for production or `pnpm run verify:downloads http://localhost:48741` for a running preview. This network test follows the English and Chinese page links, compares published channel manifests with the immutable release manifest and downloads each distinct installer and update archive. It verifies SHA-256 checksums and updater signatures with the desktop public key and removes the temporary downloads. It does not execute installers. Allow the channel caches to expire after publishing.

## Distribution

The desktop updater and site use the same public GitHub Releases channel manifests. The Worker reads each pointer, checks its version and platform URLs against `../scripts/release-contract.mjs`, then checks the corresponding public versioned release for all six installers, checksums and update metadata. It returns only version, date, package formats, sizes and validated URLs. Downloads go directly to the release. No website rebuild is required for an app release.

Channel results are cached independently for five minutes at the edge and at most one minute in the browser. A missing pointer is shown as unpublished. Transient fetch failures get one retry. Responses with an unavailable channel bypass browser caching. An upstream failure can reuse the last successful result for up to one day with a visible notice. Otherwise the site offers a retry and GitHub Releases. See the [release guide](../docs/releases.md) for publication order, signature checks and channel promotion.
