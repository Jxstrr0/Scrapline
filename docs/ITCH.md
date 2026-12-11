# Scrapline on itch.io

Added 9 December 2026 (Kelbo is listing the games on itch.io).

## What is different in the itch copy

itch plays an uploaded web game from `https://html-classic.itch.zone`, inside a frame on the game's itch page. The game spots that address (`ON_ITCH`) and:

- skips the Longlight Supporter check, the sign-in link and the why-support and Support Longlight links (no sign-in cookie reaches a frame on another site, and itch has its own Support button), and ignores a Supporter answer already in storage (0.1.76.3: the check never runs there, so only something else could have put it there);
- never registers the service worker (itch replaces the files on every upload);
- sends no play counts and hides the Play counts switch (0.1.77.0, `src/app/analytics.js`);
- says on the Saves page that its saves are kept apart from scrapline.longlight.games, and a backup code moves one across;
- keeps no cloud code (0.1.76.3, below).

## Shared storage, and why the itch copy keeps no cloud code

itch.io is not on the browsers' list of sites whose sub-addresses belong to different owners, and every uploaded game runs from the one address above. So every itch game shares one storage area: another developer's itch game can read, change or wipe what this one keeps there. A save holds nothing personal and every save read from storage goes through the save checks (`hydrate`), but a cloud code is a key. Another itch game could read it and fetch or overwrite the cloud copy, or plant a code of its own so this game sent the save to a copy it could read.

So in the itch copy (`CL_ITCH`, `src/app/cloud.js`; red-team round of 9 December 2026):

- the cloud key (`scr-cloud`) is never read and never written, and no copy is ever sent: no switch, no Back up now, no stored code;
- **Restore from cloud** stays: type the cloud code from scrapline.longlight.games, the copy is fetched (the saves Worker accepts itch's address, Kelbo.Website #517) and goes through the Restore sheet like a pasted code, and the code is then forgotten;
- to take a career from itch to scrapline.longlight.games, use a backup code or a backup file.

`node check-savecode.js` has a check for this.

## Making the zip

```
node build.js
node tools/itch-zip.js
```

It lands in `itch/` (ignored by git). itch's limits: 1,000 files, 500 MB unpacked, 200 MB a file. The script stops if the game passes one.

## Upload settings (the game's itch edit page)

- Kind of project: **HTML**. Upload the zip and tick **This file will be played in the browser**.
- Embed options: **Click to launch in fullscreen** off on desktop, viewport **960 × 640**; tick **Mobile friendly** (orientation: Default), **Automatically start on page load** off, **Fullscreen button** on.
- Uploading a new zip replaces the old one. Saves stay, because itch keeps the same address for the page.
