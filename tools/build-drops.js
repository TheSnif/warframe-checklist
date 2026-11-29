#!/usr/bin/env node
// Builds data/drops.json from Digital Extremes' official PC drop tables page.
// Usage: node tools/build-drops.js [input.html]   (no argument = download the page)
// No dependencies. Exits with an error (and writes nothing) if the page looks wrong,
// so a format change never replaces good data with broken data.
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const URL = 'https://warframe-web-assets.nyc3.cdn.digitaloceanspaces.com/uploads/cms/hnfvc0o3jnfvc873njb03enrf56.html';
const OUT = path.join(__dirname, '..', 'data', 'drops.json');

// Sections we keep. The "...ByDrop" sections are the same data inverted – the app builds that view itself.
const SECTIONS = [
  ['missionRewards', 'Missions'], ['relicRewards', 'Relics'], ['keyRewards', 'Keys'],
  ['transientRewards', 'Dynamic Locations'], ['sortieRewards', 'Sorties'],
  ['cetusRewards', 'Cetus Bounties'], ['solarisRewards', 'Orb Vallis Bounties'], ['deimosRewards', 'Cambion Drift Bounties'],
  ['zarimanRewards', 'Zariman Bounties'], ['entratiLabRewards', "Albrecht's Laboratories Bounties"], ['hexRewards', 'Hex Bounties'],
  ['modByAvatar', 'Mods by Enemy'], ['blueprintByAvatar', 'Blueprints/Items by Enemy'], ['resourceByAvatar', 'Resources by Enemy'],
  ['sigilByAvatar', 'Sigils by Enemy'], ['additionalItemByAvatar', 'Additional Items by Enemy'], ['relicByAvatar', 'Relics by Enemy'],
];
const RARITY = ['Very Common', 'Common', 'Uncommon', 'Rare', 'Ultra Rare', 'Legendary'];

const decode = s => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

function parse(html){
  const upd = html.match(/Last Update:<\/b>\s*([^<]+)/);
  if (!upd) throw new Error('"Last Update" not found – page format changed?');
  const date = upd[1].trim();
  const strings = [], strIdx = new Map();
  const str = s => { if (!strIdx.has(s)) { strIdx.set(s, strings.length); strings.push(s); } return strIdx.get(s); };
  const sources = [];
  const stats = {};

  SECTIONS.forEach(([id], si) => {
    const start = html.indexOf(`<h3 id="${id}">`);
    if (start < 0) throw new Error(`Section ${id} not found`);
    const end = html.indexOf('</table>', start);
    const table = html.slice(start, end);
    let src = null, rot = '', stage = '', n = 0;
    const rows = table.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || [];
    for (const row of rows){
      if (/class="blank-row"/.test(row)) { src = null; rot = stage = ''; continue; }
      const cells = [...row.matchAll(/<(th|td)([^>]*)>([\s\S]*?)<\/\1>/g)].map(m => ({th: m[1] === 'th', text: decode(m[3])}));
      const ths = cells.filter(c => c.th && c.text), tds = cells.filter(c => !c.th && c.text);
      if (ths.length && !tds.length){
        const t = ths[0].text;
        if (ths.length === 2 && /Drop Chance:/i.test(ths[1].text)) {          // "<enemy>" + "X Drop Chance: 3.00%"
          src = {s: si, n: t, c: parseFloat(ths[1].text.split(':')[1]), d: []}; sources.push(src); rot = stage = ''; continue;
        }
        if (/^Source$/i.test(t)) continue;                                      // column headers
        const leadingPad = !cells[0].th;                                        // bounty stage rows start with an empty cell
        if (src && /^Rotation [A-Z]$/i.test(t)) { rot = t; stage = ''; continue; }
        if (src && leadingPad) { stage = t; continue; }
        src = {s: si, n: t, d: []}; sources.push(src); rot = stage = ''; continue;
      }
      if (tds.length >= 2 && src){
        const item = tds[tds.length - 2].text, rc = tds[tds.length - 1].text;
        const m = rc.match(/^(.*?)\s*\(([\d.]+)%\)$/);
        if (!m) continue;
        let r = RARITY.indexOf(m[1]); if (r < 0) r = RARITY.indexOf('Rare');
        const sub = [rot, stage].filter(Boolean).join(' · ');
        src.d.push([sub ? str(sub) : -1, str(item), r, +m[2]]); n++;
      }
    }
    stats[id] = n;
  });

  // Relics: merge "Axi A1 Relic (Intact)" … into one source per relic with the refinement as the sub-label
  const relicSi = SECTIONS.findIndex(s => s[0] === 'relicRewards');
  const merged = new Map(), out = [];
  for (const s of sources){
    const m = s.s === relicSi && s.n.match(/^(.*) \((Intact|Exceptional|Flawless|Radiant)\)$/);
    if (!m) { if (s.d.length) out.push(s); continue; }
    let r = merged.get(m[1]); if (!r) { r = {s: relicSi, n: m[1], d: []}; merged.set(m[1], r); out.push(r); }
    const k = str(m[2]); s.d.forEach(x => r.d.push([k, x[1], x[2], x[3]]));
  }

  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  for (const [id] of SECTIONS) if (!stats[id]) throw new Error(`Section ${id} parsed 0 drops – format changed?`);
  if (total < 10000) throw new Error(`Only ${total} drops parsed – format changed?`);
  return {date, total, stats, data: {v: 1, date, sections: SECTIONS.map(s => s[1]), rarity: RARITY, strings, sources: out}};
}

async function main(){
  const file = process.argv[2];
  const html = file ? fs.readFileSync(file, 'utf8') : await (await fetch(URL)).text();
  const {date, total, stats, data} = parse(html);
  const body = JSON.stringify({...data, hash: ''});
  data.hash = crypto.createHash('sha1').update(body).digest('hex').slice(0, 12);
  let old = null; try { old = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
  if (old && old.hash === data.hash) { console.log(`No changes (data of ${date}).`); return; }
  data.built = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT), {recursive: true});
  fs.writeFileSync(OUT, JSON.stringify(data));
  console.log(`Wrote ${OUT}: ${total} drops from ${data.sources.length} sources, data of ${date}`);
  console.log(stats);
}
main().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
