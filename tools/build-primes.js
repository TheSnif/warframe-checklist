// Builds data/primes.json for the Prime Collection tab: every Prime item released so far, its parts,
// the relics each part comes from, its category and the update that introduced it.
// Sources: wiki.warframe.com Module:Void/data (all relics, vaulted ones too), Module:Warframes/data,
// Module:Companions/data, Module:Weapons/data/*; part quantities from data/prices.json (warframe.market sets).
// Usage: node tools/build-primes.js [--cache <dir>]
'use strict';
const fs = require('fs');
const path = require('path');
const { parseLuaTable } = require('./lua-table.js');

const API = 'https://wiki.warframe.com/api.php';
const OUT = path.join(__dirname, '..', 'data', 'primes.json');
const cacheArg = process.argv.indexOf('--cache');
const CACHE = cacheArg > 0 ? process.argv[cacheArg + 1] : null;

async function getPage(t) {
  const f = CACHE && path.join(CACHE, t.replace(/[\\/:*?"<>|]/g, '_') + '.txt');
  if (f && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  const url = `${API}?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&titles=${encodeURIComponent(t)}`;
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'CheckFrame-primes-builder/1.0 (GitHub Actions)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const p = (await r.json()).query.pages[0];
      if (!p.revisions) throw new Error('missing page ' + t);
      const c = p.revisions[0].slots.main.content;
      if (CACHE) { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(f, c); }
      return c;
    } catch (e) { if (attempt >= 3) throw e; await new Promise(res => setTimeout(res, 3000 * (attempt + 1))); }
  }
}
const lua = async t => parseLuaTable(await getPage(t));

// Founders items never came from relics and can no longer be obtained
const FOUNDERS = { 'Excalibur Prime': ['Warframe', '7.0'], 'Lato Prime': ['Secondary', '7.0'], 'Skana Prime': ['Melee', '7.0'] };
const SLOT_CAT = { Primary: 'Primary', Secondary: 'Secondary', Melee: 'Melee', 'Arch-Gun': 'Arch-gun', Archgun: 'Arch-gun', 'Archgun (Atmosphere)': 'Arch-gun',
  'Arch-Melee': 'Arch-melee', Archmelee: 'Arch-melee', Robotic: 'Companion weapon', Hound: 'Companion weapon' };

async function main() {
  // relics: RelicData sits between "RelicData = {" and the helper functions
  const src = await getPage('Module:Void/data');
  const a = src.indexOf('\nRelicData = {'), b = src.indexOf('local function', a);
  if (a < 0 || b < 0) throw new Error('Module:Void/data layout changed');
  const relics = parseLuaTable('return ' + src.slice(a + '\nRelicData ='.length, b));
  const nRel = Object.keys(relics).length;
  if (nRel < 500) throw new Error(`Only ${nRel} relics parsed`);

  const items = {};
  for (const [rn, r] of Object.entries(relics)) {
    for (const d of r.Drops || []) {
      if (!d || !d.Item || !/ Prime\b/.test(d.Item)) continue;   // Requiem relics and Forma are not Prime items
      const it = items[d.Item] ||= { parts: {} };
      const part = /^(Chassis|Neuroptics|Systems)$/.test(d.Part) ? d.Part + ' Blueprint' : d.Part;   // a few wiki rows drop "Blueprint"
      (it.parts[part] ||= []).push([rn, ['Common', 'Uncommon', 'Rare'].indexOf(d.Rarity)]);
    }
  }

  // categories and release updates
  const meta = {};
  const wf = (await lua('Module:Warframes/data')) || {};
  for (const group of Object.values(wf)) if (group && typeof group === 'object') for (const [n, x] of Object.entries(group)) {
    if (!x || typeof x !== 'object' || !/ Prime$/.test(n)) continue;
    meta[n] = { c: x.Type === 'Archwing' ? 'Archwing' : 'Warframe', i: x.Introduced, src: 'wf' };
  }
  const comp = (await lua('Module:Companions/data')) || {};
  for (const group of Object.values(comp)) if (group && typeof group === 'object') for (const [n, x] of Object.entries(group)) {
    if (!x || typeof x !== 'object' || !/ Prime/.test(n)) continue;
    meta[n] = { c: 'Companion', i: x.Introduced, src: 'comp' };
  }
  for (const m of ['primary', 'secondary', 'melee', 'companion', 'archwing', 'misc']) {
    const t = (await lua('Module:Weapons/data/' + m)) || {};
    for (const [n, x] of Object.entries(t)) {
      if (!x || typeof x !== 'object' || !/ Prime$/.test(n)) continue;
      const c = SLOT_CAT[x.Slot] || (m === 'companion' ? 'Companion weapon' : null);
      if (c && !meta[n]) meta[n] = { c, i: x.Introduced, src: x.Class === 'Exalted Weapon' ? 'misc' : m };
    }
  }

  // how many of each part a set needs (e.g. 2 blades), from warframe.market's set list
  const qty = {};
  try {
    const P = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'prices.json'), 'utf8'));
    for (const [set, parts] of Object.entries(P.sets || {})) for (const [pn, q] of parts) qty[pn] = q;
  } catch {}

  const out = {};
  const guess = n => /Collar|^Kavasa/.test(n) ? 'Companion' : null;
  for (const [n, it] of Object.entries(items)) {
    const m = meta[n] || {};
    const c = m.c || guess(n) || 'Other';
    const parts = Object.entries(it.parts).sort((x, y) => (x[0] === 'Blueprint' ? -1 : y[0] === 'Blueprint' ? 1 : x[0].localeCompare(y[0])))
      .map(([pn, rel]) => {
        const full = `${n} ${pn}`;
        return [pn, qty[full] || 1, rel.sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true }))];
      });
    out[n] = { c, i: m.i || null, p: parts };
  }
  for (const [n, [c, i]] of Object.entries(FOUNDERS)) out[n] = { c, i, p: [], f: 1 };

  // Prime items that never came from relics: sentinel weapons, companions given with a Warframe, special rewards.
  // Exalted weapons (Module:Weapons/data/misc) belong to their Warframe and are left out.
  const SKIP = new Set(['Excalibur Umbra Prime']), WITH = { 'Venari Prime': 'Comes with Khora Prime' };
  const extra = [];
  for (const [n, m] of Object.entries(meta)) {
    if (out[n] || SKIP.has(n) || m.src === 'misc') continue;
    out[n] = { c: m.c, i: m.i || null, p: [], x: WITH[n] || (m.c === 'Companion weapon' ? 'Comes with its Prime Sentinel' : 'Not from relics – see the wiki for how to get it') };
    extra.push(n);
  }
  if (extra.length) console.log('Added without relics:', extra.join(', '));
  const relOut = {};
  for (const [rn, r] of Object.entries(relics)) relOut[rn] = r.Vaulted ? 1 : 0;
  const unknown = Object.entries(out).filter(([, x]) => x.c === 'Other').map(([n]) => n);
  if (unknown.length) console.log('No category for:', unknown.join(', '));

  // release update as a plain version number ("The Silver Grove 3" was Update 19.4; Kullervo Prime came with Update 45)
  const NAMED = { 'The Silver Grove 3': '19.4' }, FIX = { 'Kullervo Prime': '45' };
  for (const [n, x] of Object.entries(out)) {
    const v = String(FIX[n] || x.i || '').replace(/^Hotfix:\s*/, '');
    x.i = NAMED[v] || (v.match(/^\d+(\.\d+)*/) || [null])[0];
  }
  const sorted = Object.fromEntries(Object.entries(out).sort((x, y) => x[0].localeCompare(y[0])));
  const data = { v: 1, date: new Date().toISOString().slice(0, 10), items: sorted, relics: relOut };
  let old = null; try { old = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
  if (old && JSON.stringify({ ...old, date: 0 }) === JSON.stringify({ ...data, date: 0 })) { console.log('primes.json unchanged'); return; }
  fs.writeFileSync(OUT, JSON.stringify(data));
  const byCat = {};
  for (const x of Object.values(sorted)) byCat[x.c] = (byCat[x.c] || 0) + 1;
  console.log(`primes.json: ${Object.keys(sorted).length} items, ${nRel} relics,`, JSON.stringify(byCat), Math.round(fs.statSync(OUT).size / 1024) + ' KB');
}
main().catch(e => { console.error(e); process.exit(1); });
