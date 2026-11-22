# Security policy

R2 Browser is in early development. The latest stable release receives fixes; beta releases are for testing. There is no support commitment for older versions and no independent security audit has been completed.

## Reporting a vulnerability

Use [GitHub private vulnerability reporting](https://github.com/backrunner/r2browser/security/advisories/new) when enabled. If it is unavailable, contact the maintainer through the contact method listed on [backrunner's profile](https://github.com/backrunner); a public issue may request a private contact channel but must not include exploit details or sensitive data.

Include the affected version/platform, reproduction steps with synthetic data, impact and any proposed fix. Never include real access keys, Cloudflare tokens, object names, local paths, encrypted stores, private keys or presigned URLs. Maintainers should enable private vulnerability reporting before making the repository public.

## What local encryption protects

Connection credentials are encrypted with AES-GCM; an RSA key pair protects the per-record AES key. Files are stored in the application's configuration directory. The RSA private key is available to the current OS account; this is not a password-locked vault or a defense against malware running as that account. Keep OS account, disk and backup access protected.

On supported platforms the app can use iCloud Drive when available, including by default when no preference has been saved. The configuration directory includes encrypted records and key material. This is file synchronization, not a separate end-to-end encrypted key escrow system. Review **Settings** and disable iCloud storage if you require configuration to remain local.

S3 endpoints are user-configurable, including HTTP for local compatible services. Use HTTPS for remote storage. Previews may fetch short-lived signed object URLs; treat those URLs as credentials. No claim is made that all remote files are safe to preview.

## Update trust and process boundaries

Updates are downloaded from the repository's GitHub Releases and verified with the Tauri public key embedded in the application. Keep the corresponding private key outside the repository. A missing key or signature mismatch stops publication. OS signing is separate: macOS releases require signing and notarization; Windows Authenticode is not currently configured.

Updater plugin commands are not exposed directly to webviews. Rust application commands mediate update operations, validate version/channel, and block installation while transfers are active in any window. The app has broad home-directory filesystem access for user-selected uploads/downloads. Content Security Policy is not yet enabled; hardening this boundary and testing all preview types remains a pre-stable task.

## Dependency review (2026-11-22)

The npm production audit found no known vulnerabilities. The Rust audit found no vulnerabilities after updating the TLS trust stores and verifier, URL parser, RSA and AWS SigV4a cryptography, and Windows updater. RSA 0.10.0 resolves [RUSTSEC-2023-0071](https://rustsec.org/advisories/RUSTSEC-2023-0071.html). The Windows updater now uses `zip` 9.8.1, which includes the fixes for the previous `zip` 4.6.1 findings. The legacy encrypted configuration format remains covered by a regression fixture.

Four warnings remain open: the Tauri Linux dependency tree retains [RUSTSEC-2024-0429](https://rustsec.org/advisories/RUSTSEC-2024-0429.html) for `glib::VariantStrIter`, and `chrono`, `pin-utils`, and `proc-macro-error` have maintenance advisories. Run `cargo audit` and `pnpm audit --prod` again before publishing.
