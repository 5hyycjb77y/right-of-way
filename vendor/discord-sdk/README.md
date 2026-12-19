# Discord Embedded App SDK 2.5.0

[Official npm tarball](https://registry.npmjs.org/@discord/embedded-app-sdk/-/embedded-app-sdk-2.5.0.tgz) · [Source](https://github.com/discord/embedded-app-sdk) · MIT, see LICENSE.md and THIRD-PARTY.txt.

Tarball integrity `sha512-FNoe5PbSkoKEbqPubaBmq6tlEMOftMjR3gu55YrdrrKmBfKKM4i9P/Z+Zxl0RZdJcKviBwVcTyYMMPM/aGex/w==`.
ES module SHA-256 `3cf2f0472f1182614420ddd88d29229738eaaaa9986921cf4e27a36d5b47e994`.

In scratch, install the exact version with npm --ignore-scripts. Write
`export { DiscordSDK } from "@discord/embedded-app-sdk";` to entry.mjs.
Bundle with esbuild 0.28.2 entry.mjs --bundle --format=esm --platform=browser --target=es2022 --minify --outfile=index.mjs.
The distribution includes its own runtime libraries in output/lib. No runtime CDN or npm install in the game.
The sibling type declaration describes only the commands used here.
