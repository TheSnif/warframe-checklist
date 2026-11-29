# CheckFrame

A daily / weekly checklist for Warframe that resets itself at the right time, with live world state (Sortie, Archon Hunt, Arbitrations, alerts, Nightwave, Baro Ki'Teer, Varzia, Teshin, cycles, invasions, fissures), all 9 weekly Kuva vendors sorted by Kuva per week, highlight rules and foundry timers.

**Open the app:** https://thesnif.github.io/warframe-checklist/

## Install
- **Windows app – any browser, Firefox too:** download **[CheckFrame-Setup.exe](https://github.com/TheSnif/warframe-checklist/releases/latest/download/CheckFrame-Setup.exe)** and run it. You can choose the install folder (default `%LOCALAPPDATA%\Programs\CheckFrame`); it creates *CheckFrame* shortcuts on the desktop and in the Start menu. If Windows shows “Windows protected your PC”, click **More info → Run anyway** (the app is not code-signed).
- **Chrome / Edge on PC:** open the link and click **⬇ Install** at the top.
- **Android:** Chrome → menu ⋮ → **Install app** · Firefox → menu ⋮ → **Add app to Home screen**.
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**.

Works offline once installed. Your checkmarks are saved only on your own device; use Settings → Backup to move them.

## Updating
The app checks for a new version each time it opens: when one is available a green **⟳ Update** button appears at the top. You can also go to **Settings → App version → Check for updates**. The Windows app loads the online version, so it gets the same updates.

## Building the Windows app
```
cd desktop
npm install
node node_modules/electron/install.js   # downloads the Electron runtime (needed for "npm start")
npm start                               # run it
npm run dist                            # build desktop/dist/CheckFrame-Setup.exe
```

---
Fan-made tool, not affiliated with or endorsed by Digital Extremes. Warframe is a trademark of Digital Extremes Ltd. Live data from [warframestat.us](https://docs.warframestat.us/), Arbitration schedule from [browse.wf](https://browse.wf/arbys).
