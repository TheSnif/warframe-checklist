#!/usr/bin/env node
// Builds prices.json with warframe.market prices for every Prime part and set.
// Usage: node tools/build-prices.js [out.json]   (default: data/prices.json)
// No dependencies. Stays under warframe.market's limit of 3 requests per second.
// Items that fail to download keep their previous price (if an old file exists);
// if too many fail the script stops without writing anything.
const fs = require('fs'), path = require('path');

const OUT = process.argv[2] || path.join(__dirname, '..', 'data', 'prices.json');
const API = 'https://api.warframe.market';
const HEADERS = {'User-Agent': 'CheckFrame price index (github.com/TheSnif/warframe-checklist)', Accept: 'application/json', Platform: 'pc', Language: 'en'};
const GAP = 350; // ms between requests (~2.9 per second)

const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0, requests = 0;
async function get(url){
  for (let attempt = 1; ; attempt++){
    const wait = last + GAP - Date.now(); if (wait > 0) await sleep(wait);
    last = Date.now(); requests++;
    try {
      const r = await fetch(url, {headers: HEADERS});
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
      if (attempt >= 4 || (r.status < 500 && r.status !== 429)) throw new Error('HTTP ' + r.status);
    } catch (e) { if (attempt >= 4) throw e; }
    await sleep(2000 * attempt); // 429 / 5xx / network: back off and retry
  }
}

// median of hourly medians, weighted by how many trades happened in that hour
function wMedian(rows, key){
  const list = rows.filter(r => r.volume > 0 && r[key] != null).map(r => [r[key], r.volume]).sort((a, b) => a[0] - b[0]);
  const tot = list.reduce((n, x) => n + x[1], 0); let acc = 0;
  for (const [v, w] of list){ acc += w; if (acc >= tot / 2) return Math.round(v * 10) / 10; }
  return null;
}

async function main(){
  const t0 = Date.now();
  const all = (await get(`${API}/v2/items`)).data;
  const prime = all.filter(i => i.tags.includes('prime') && !i.tags.includes('mod') && i.i18n?.en?.name);
  if (prime.length < 500) throw new Error(`Only ${prime.length} Prime items listed – API changed?`);
  let old = {}; try { old = JSON.parse(fs.readFileSync(OUT, 'utf8')).items || {}; } catch {}

  const items = {}, sets = {}; let failed = 0;
  for (const [n, it] of prime.entries()){
    const name = it.i18n.en.name;
    try {
      const top = (await get(`${API}/v2/orders/item/${it.slug}/top`))?.data || {sell: [], buy: []};
      const st = (await get(`${API}/v1/items/${it.slug}/statistics`))?.payload?.statistics_closed || {};
      const h48 = st['48hours'] || [], d7 = (st['90days'] || []).slice(-7);
      const sell = top.sell.length ? Math.min(...top.sell.map(o => o.platinum)) : null;
      const buy = top.buy.length ? Math.max(...top.buy.map(o => o.platinum)) : null;
      const vol = h48.reduce((s, r) => s + (r.volume || 0), 0), vol7 = d7.reduce((s, r) => s + (r.volume || 0), 0);
      // [slug, ducats, lowest online sell, highest online buy, 48h median, 48h trades, 7-day median, 7-day trades]
      items[name] = [it.slug, it.ducats ?? null, sell, buy, wMedian(h48, 'median'), vol, wMedian(d7, 'median'), vol7];
      if (it.tags.includes('set')){
        const parts = ((await get(`${API}/v2/item/${it.slug}/set`))?.data?.items || []).filter(p => !p.setRoot);
        sets[name] = parts.map(p => [p.i18n.en.name, p.quantityInSet || 1]);
      }
    } catch (e) {
      failed++; console.warn(`  ${name}: ${e.message}`);
      if (old[name]) items[name] = old[name];
    }
    if ((n + 1) % 100 === 0) console.log(`${n + 1}/${prime.length} items…`);
  }
  if (failed > prime.length * 0.1) throw new Error(`${failed} of ${prime.length} items failed – not writing`);
  const data = {v: 1, built: new Date().toISOString(), source: 'warframe.market', platform: 'pc',
    fields: ['slug', 'ducats', 'sell', 'buy', 'med48', 'vol48', 'med7', 'vol7'], items, sets};
  fs.mkdirSync(path.dirname(OUT), {recursive: true});
  fs.writeFileSync(OUT, JSON.stringify(data));
  console.log(`Wrote ${OUT}: ${Object.keys(items).length} items, ${Object.keys(sets).length} sets, ${failed} failed, ${requests} requests in ${Math.round((Date.now() - t0) / 1000)}s`);
}
main().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
