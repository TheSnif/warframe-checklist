# CheckFrame

A daily / weekly checklist for Warframe that resets itself at the right time, with live world state (Sortie, Archon Hunt, Arbitrations, alerts, Nightwave, Baro Ki'Teer, Varzia, Teshin, cycles, invasions, fissures), all 9 weekly Kuva vendors sorted by Kuva per week and highlight rules, a searchable index of the official drop tables and warframe.market prices for relic rewards.

**Open the app:** https://thesnif.github.io/warframe-checklist/

## PC and phone versions
From v1.16 only the PC version (`index.html`) gets new features. Phones are sent to `mobile.html`, which stays at v1.15.0. Add `?pc` to the address to open the PC version on a phone anyway.

## Install
- **Windows app – any browser, Firefox too:** download **[CheckFrame-Setup.exe](https://github.com/TheSnif/warframe-checklist/releases/latest/download/CheckFrame-Setup.exe)** and run it. You can choose the install folder (default `%LOCALAPPDATA%\Programs\CheckFrame`); it creates *CheckFrame* shortcuts on the desktop and in the Start menu. If Windows shows “Windows protected your PC”, click **More info → Run anyway** (the app is not code-signed).
- **Chrome / Edge on PC:** open the link and click **⬇ Install** at the top.
- **Android:** Chrome → menu ⋮ → **Install app** · Firefox → menu ⋮ → **Add app to Home screen**.
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**.

Works offline once installed. Your checkmarks are saved only on your own device; use Settings → Backup to move them.

## Updating
The app checks for a new version each time it opens: when one is available a green **⟳ Update** button appears at the top. You can also go to **Settings → App version → Check for updates**. The Windows app loads the online version, so it gets the same updates.

## Origin System / Tau System
The two buttons at the top of the menu switch the whole app between the **Origin System** and the **Tau System**:
- **Checklist and Favorites** show only the tasks of that system. Tau has the Fornax Alliance / Cleaving Glaive standing and its vendors: Garvon (Portau Cards), Catulast (weekly Aya, arcanes and relics), Takkatamma, Vyathan, the Elder Rustgarden vendor, Chief Neressh and Natahgasa. Personal tasks go to the system you add them from.
- **Missions** shows the fissures of that system (Tau: Fornax and Perita nodes).
- **Tau resets** (Tau Checklist and World): live countdown to the next Fornax bounty set (from the world-state), Garvon's daily Portau Cards, Catulast's weekly Aya and Natahgasa's weekly wares (the former Praghasa shop: 100,000 Kuva and other evergreen items), each tickable.
- **World** in Tau is a guide to the hubs: who gives bounties and who sells what.
- **Kuva** includes Natahgasa's weekly 100,000 Kuva.
- Vendor stock in Tau is not in any public API (the world-state only has the Fornax bounty rotation): limits and wares come from the WARFRAME Wiki.
- The number on each button counts the tasks still to do there. Every other tab is the same in both.

## Favorites and weapons
- **☆ on any task** pins it to the **Favorites** tab (ticks are shared with the Checklist).
- **Lich Weapons**: Kuva, Tenet and Coda weapons – tick the ones you own and set the bonus element and % (25–60%).
- **Adversary Ephemera**: checklist of the Kuva Lich (Vengeful), Sisters of Parvos and Technocyte Coda Ephemera, with the element and progenitor Warframes to hunt for the ones you miss.
- **Ephemera**: every Ephemera you can get without platinum, grouped by how you get it (Baro, Steel Path, Arbitrations, boss drops, vendors, Varzia Aya, Nightwave, seasonal events).
- **Weapon vendors** (first screen and Lich Weapons tab): what Eleanor (Coda, Batch A/B every 4 days) and Ergo Glast (Tenet, new bonuses every 4 days) are selling now, with the bonus element and % reported by players on the [WARFRAME Wiki](https://wiki.warframe.com/w/Tenet_Weapons) and a note when an offer beats the copy you own.
- **Incarnon**: every Incarnon Genesis adapter and built-in Incarnon weapon, with ownership ticks. This week's Steel Path Circuit choices (live) are also shown at the top of the Checklist.
- Weapon lists come from the [WFCD warframe-items](https://github.com/WFCD/warframe-items) data and are updated with new app versions.

## Prime Collection
Collections → **Prime Collection** lists every Prime item released so far (Warframes, weapons, companions and their weapons, arch-guns, Archwing), grouped by category:
- Click the status to mark an item **Missing → Owned → Mastered**, or click its parts as you collect them (e.g. Blade 1/2).
- Each item shows whether it is **Farmable now** (one of its relics drops in a mission today), **Vaulted**, sold by **Varzia** in the current Prime Resurgence, not from relics, or Founders only.
- Under **Relics** every part lists the relics it comes from: gold relics drop right now, grey ones are vaulted. Click a relic to open it in Index.
- Filter by category, status and availability, search a Prime, part or relic, sort by name or newest first.
The list comes from the official Warframe wiki and is refreshed once a day. Exalted weapons come with their Warframe and are not listed.

## Index (drop tables)
The **Index** tab lets you search every drop in DE's [official PC drop tables](https://warframe-web-assets.nyc3.cdn.digitaloceanspaces.com/uploads/cms/hnfvc0o3jnfvc873njb03enrf56.html): where an item drops, or what a mission / enemy / relic / bounty drops, with filters and tracked items.

The data lives in `data/drops.json`, built by `tools/build-drops.js` (no dependencies). The GitHub Action *Update drop tables* (`.github/workflows/drops.yml`) runs it twice a day (06:00 and 18:00 UTC) and commits the file only when DE's tables changed. To refresh by hand: Actions → *Update drop tables* → **Run workflow**, or locally `node tools/build-drops.js`. If DE changes the page format the script stops without touching the data, and GitHub emails the repo owner about the failed run.

## Market (warframe.market prices)
The **Market** tab shows the platinum price of every Prime part and set from [warframe.market](https://warframe.market/) (PC): the 48-hour median of real trades, the best online sell / buy offers, trading volume and ducats. It also shows the average platinum each relic gives per opening (Intact → Radiant, solo or squad), sets vs. their parts, and a **Which is worth more?** helper that compares the rewards you can choose from and says whether to sell them or keep them for Baro.

warframe.market can't be called directly from a web page, so the GitHub Action *Update market prices* (`.github/workflows/prices.yml`) checks every hour and runs `tools/build-prices.js` when the prices are more than 3.5 hours old (staying under the site's limit of 3 requests per second) and publishes `prices.json` on the `market-data` branch, which keeps only the latest copy. To refresh by hand: Actions → *Update market prices* → **Run workflow**, or locally `node tools/build-prices.js` (writes `data/prices.json`, which the app uses when the branch is unreachable).

## Plat Farming
Data → **Plat Farming** shows which relics are worth farming and opening to sell the rewards on warframe.market:
- **Best places to farm**: mission nodes ranked by platinum per hour, adding up every relic the node drops (farming time + time to open them).
- **Best relics to farm / to open**: each relic with its average platinum per opening, its 3 most valuable rewards, the best node to farm it and how much Radiant adds. Filter by tier, farmable / vaulted, or search a part.
- **My relics**: add the relics you own (with how many) to see which to open first and what they are worth in all.
- **Open them now**: live Void Fissures per tier, short missions first.
- Settings: refinement, solo or radshare (best of 4), minutes to open one relic, the minimum number of trades a part needs to count, and the price basis. Farming times are estimates for a normal squad; Void Traces are not counted.

## Damage Calc
Data → **Damage Calc** works out how fast a loadout kills a chosen enemy:
- **Weapon or ability**: primary, secondary, melee (combo, heavy attacks), arch-gun, companion weapons and claws, or a Warframe ability with its Ability Strength. Kuva / Tenet / Coda weapons use the progenitor element saved in Lich Weapons.
- **Mods**: 8 slots + Exilus + Arcane, with search and rank. Drag the slots: elements combine in slot order. A Riven can be added as a mod with up to 4 stats.
- **Conditions**: on-kill, on-crit and galvanized stacks, arcanes like Merciless or Avenger.
- **Warframe arcanes, Archon Shards (Tauforged too) and buffs** like Roar, Eclipse, Vex Armor, Shooting Gallery, Metronome, Warcry, Nourish, Xata's Whisper, Electric Shield and Molecular Prime.
- **Enemy**: any enemy from the wiki at any level, Steel Path and Eximus, plus what the team already applied (armor strip, Viral, Corrosive, Magnetic, Cold, Heat).
- **Result**: time and shots to kill, burst and sustained DPS, the share coming from status, a table per damage type and a step-by-step "How we got there".
Stats come from the official Warframe wiki and are refreshed once a day. Values are averages; Overguard and Sentient adaptation are not included.

## Build Optimizer
Data → **Build Optimizer** finds the mods that kill fastest with the selected weapon, using the Damage Calc engine:
- **Target**: one enemy (level, Steel Path, Eximus, body or head) or an all-rounder against a faction (Grineer, Corpus, Infested, Orokin, The Murmur, Scaldra, Techrot or all of them).
- **Rules**: allow or skip Primed, Galvanized and Amalgam / Sacrificial / Umbral mods; stacking effects fully stacked or off; keep any slot of your Damage Calc build (your Riven, for example); also pick the Exilus mod and the weapon Arcane.
- **Search**: tries every element mix, fills the slots and swaps mods until nothing gets faster, then checks the finalists with the full fight simulation. Usually under a second.
- **Result**: the three best builds with different elements, already in the right slot order, the kill time against your current build, how much slower the kill gets without each mod, and **Apply to Damage Calc**.
- **Riven suggestion**: the best three stats for a Riven on that weapon (average roll, its disposition), in place of the weakest mod.
Warframe buffs, arcanes, shards and enemy debuffs set in Damage Calc are counted. Utility (punch through, ammo, range) and mod capacity / Forma are not.

## Abilities
Data → **Abilities** describes every Warframe ability (and the Helminth's own) from the official wiki:
- Energy cost, Strength / Duration / Range numbers per rank and which Warframe mods change them.
- **How it works**, **Interactions** (with mods, companions, weapons and other abilities), **Synergies**, **Helminth** notes, **Augments** and **Tips**.
- Every mod, weapon, companion and arcane name is a link that lists all abilities mentioning it; ability names jump to that ability.
- An illustrative top-down **hitbox** (sphere, cone, line, target area, wall or self buff) with its size at max rank.
- Pick a Warframe, show all Helminth abilities, or search anything. Refreshed daily from the wiki (text CC BY-SA).

## Look and order (Custom)
- The menu is a sidebar on desktop, grouped as Tasks, Live, Collections, Data and Settings. On a phone it becomes a bottom bar with the five groups, plus a row with the tabs of the current group.
- **Settings → Custom** has six themes (Orokin, Lotus, Void, Grineer, Corpus, Day), four color pickers (accent, background, cards, text) and an **Advanced** section for font, text size, density, corner radius and icons (shown, menu only or hidden). Fonts other than System come from Google Fonts the first time and are then kept for offline use.
- Each page is a board: cards sit in columns with no gaps under short cards. Drag a card by its handle into any column, or into the empty space at the bottom of a column. The layout is kept separately for each column count, so a wide and a narrow window each keep their own.
- Drag the ⋮⋮ handle to reorder the menu, the cards on each page, Checklist tasks, Favorites, Kuva vendors, highlight rules and the Lich weapon / Incarnon / Ephemera lists. Ctrl+Z undoes a move, and **Reset all orders** puts everything back.

## Building the Windows app
```
cd desktop
npm install
node node_modules/electron/install.js   # downloads the Electron runtime (needed for "npm start")
npm start                               # run it
npm run dist                            # build desktop/dist/CheckFrame-Setup.exe
```

---
Fan-made tool, not affiliated with or endorsed by Digital Extremes. Warframe is a trademark of Digital Extremes Ltd. Live data from [warframestat.us](https://docs.warframestat.us/), prices from [warframe.market](https://warframe.market/), Arbitration schedule from [browse.wf](https://browse.wf/arbys).
