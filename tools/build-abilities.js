// Builds data/abilities.json for the Abilities tab from wiki.warframe.com:
// every Warframe (and Helminth) ability with its stats, how it works, interactions, Helminth notes, augments, tips
// and a hitbox shape for the illustrative diagram.
// Text comes from the Warframe wiki (CC BY-SA); the app links every ability back to its wiki page.
// Usage: node tools/build-abilities.js [--cache <dir>]   (--cache keeps the raw wiki pages for offline re-runs)
'use strict';
const fs = require('fs');
const path = require('path');
const { parseLuaTable } = require('./lua-table.js');

const API = 'https://wiki.warframe.com/api.php';
const OUT = path.join(__dirname, '..', 'data', 'abilities.json');
const cacheArg = process.argv.indexOf('--cache');
const CACHE = cacheArg > 0 ? process.argv[cacheArg + 1] : null;

async function getPages(titles) {
  const out = {}, todo = [];
  const file = t => CACHE && path.join(CACHE, t.replace(/[\\/:*?"<>|]/g, '_') + '.txt');
  for (const t of titles) { const f = file(t); if (f && fs.existsSync(f)) out[t] = fs.readFileSync(f, 'utf8'); else todo.push(t); }
  for (let k = 0; k < todo.length; k += 50) {
    const batch = todo.slice(k, k + 50);
    const url = `${API}?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&redirects=1&titles=${encodeURIComponent(batch.join('|'))}`;
    let j;
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await fetch(url, { headers: { 'User-Agent': 'CheckFrame-abilities-builder/1.0 (GitHub Actions)' } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        j = await r.json(); break;
      } catch (e) { if (attempt >= 3) throw e; await new Promise(res => setTimeout(res, 3000 * (attempt + 1))); }
    }
    const alias = {};
    for (const n of j.query.normalized || []) alias[n.to] = n.from;
    for (const n of j.query.redirects || []) alias[n.to] = alias[n.from] || n.from;
    for (const p of j.query.pages) {
      if (!p.revisions) continue;
      const asked = batch.includes(p.title) ? p.title : alias[p.title] || p.title;
      out[asked] = p.revisions[0].slots.main.content;
      if (CACHE) { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(file(asked), out[asked]); }
    }
  }
  return out;
}
const lua = async t => parseLuaTable((await getPages([t]))[t]);

/* ---------- the ability infobox: split {{AbilityU10.3 | key = value | …}} at depth 1 ---------- */
function infobox(text) {
  // LaTeX in <math> uses braces and pipes: keep it out of the template scan
  const maths = [];
  text = text.replace(/<math[^>]*>[\s\S]*?<\/math>/gi, m => `\u0001${maths.push(m) - 1}\u0002`);
  const back = v => v.replace(/\u0001(\d+)\u0002/g, (x, i) => maths[+i]);
  const start = text.indexOf('{{AbilityU10.3');
  if (start < 0) return null;
  const fields = {};
  let depth = 0, link = 0, cur = '', i = start;
  const flush = () => { const m = /^\s*([A-Za-z_ ]+?)\s*=([\s\S]*)$/.exec(cur); if (m && !(m[1].toLowerCase() in fields)) fields[m[1].toLowerCase()] = m[2].trim(); cur = ''; };
  for (; i < text.length; i++) {
    const two = text.substr(i, 2);
    if (two === '{{') { depth++; if (depth > 1) cur += two; i++; continue; }
    if (two === '}}') { depth--; if (depth === 0) { flush(); break; } cur += two; i++; continue; }
    if (two === '[[') { link++; cur += two; i++; continue; }
    if (two === ']]') { link--; cur += two; i++; continue; }
    if (text[i] === '|' && depth === 1 && link === 0) { flush(); continue; }
    if (depth >= 1) cur += text[i];
  }
  for (const k in fields) fields[k] = back(fields[k]);
  return fields;
}

/* ---------- wikitext → plain text with markers the app turns into links ----------
   ⟦a:Ability⟧ ⟦m:Mod⟧ ⟦w:Weapon⟧ ⟦f:Warframe⟧ ⟦c:Companion⟧ ⟦r:Arcane⟧ ⟦d:DamageType⟧ ⟦s:Strength|Duration|Range|Efficiency⟧ and **bold** */
const STAT = { 'ability strength': 'Strength', 'ability duration': 'Duration', 'ability range': 'Range', 'ability efficiency': 'Efficiency', str: 'Strength', dur: 'Duration', rng: 'Range', eff: 'Efficiency' };
const MATH = { mul: '×', sub: '−', add: '+', div: '÷', eql: '=', 'Mul': '×', 'Eql': '=', min: '−' };
function inline(s) {
  s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?<\/ref>/gi, '');
  s = s.replace(/<math[^>]*>([\s\S]*?)<\/math>/gi, (x, m) => { m = m.replace(/\\(begin|end)\{\w+\}/g, ' ');
    for (let k = 0; k < 4; k++) m = m.replace(/\\(text|textbf|mathrm|mbox|operatorname)\{([^{}]*)\}/g, '$2').replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1) / ($2)').replace(/\\sqrt\{([^{}]*)\}/g, '√($1)');
    return m.replace(/\\(times|cdot)/g, '×').replace(/\\div/g, '÷').replace(/\\(le|leq)\b/g, '≤').replace(/\\(ge|geq)\b/g, '≥').replace(/\\lfloor|\\rfloor/g, '').replace(/\\left|\\right|\\[,;! ]/g, ' ')
      .replace(/\\%/g, '%').replace(/\\\\|&/g, ' ').replace(/\\[a-z]+/gi, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim(); });
  s = s.replace(/\{\|[\s\S]*?\n\|\}/g, '');                                        // wiki tables
  s = s.replace(/\{\{\{[^{}]*\}\}\}/g, '');                                        // template parameters
  for (let guard = 0; guard < 12 && /\{\{/.test(s); guard++) {
    s = s.replace(/\{\{([^{}]*)\}\}/g, (all, body) => {
      const parts = body.split('|').map(x => x.trim()), name = parts[0], low = name.toLowerCase();
      const pos = parts.slice(1).filter(x => !/^[a-z_]+\s*=/i.test(x));
      const arg = pos[0] || '';
      if (low in MATH || name in MATH) return ` ${MATH[low] || MATH[name]} `;
      if (low === 'd') return arg ? `⟦d:${arg}⟧` : '';
      if (low === 'stat' || low in STAT) { const k = STAT[(low === 'stat' ? arg : name).toLowerCase()];
        return /icon\s*=\s*only/i.test(body) || low in STAT ? (k ? `⟦s:${k}⟧` : '') : (k ? `${k === 'Efficiency' ? 'Ability Efficiency' : 'Ability ' + k}` : arg); }
      if (low === 'a') return arg ? `⟦a:${arg}⟧` : '';
      if (low === 'm') return arg ? `⟦m:${arg}⟧` : '';
      if (low === 'wf') return arg ? `⟦f:${arg}⟧` : '';
      if (low === 'weapon') return arg ? `⟦w:${arg}⟧` : '';
      if (low === 'companion') return arg ? `⟦c:${arg}⟧` : '';
      if (low === 'arcane') return arg ? `⟦r:${arg}⟧` : '';
      if (low === 'keybind') return arg ? `[${arg.replace(/^ABILITY_?/i, 'Ability ')}]` : '';
      if (low === 'math' || low === 'mathtext') return arg;
      if (/^(e|faction|resource|focus|focusnode|decree|text|tooltip|sc|key|gear|for)$/.test(low)) return pos[pos.length > 1 && low === 'tooltip' ? 0 : 0] || '';
      if (/^(clr|ver|main|navigation|updateme|cite|reflist|div|scrollbox\/article|autolocalizationtable|maximizationcalculator|modbox|droplocations|plexusnav|youtube|quote|community|operatornav|successor|infobox)/i.test(low) || low.startsWith('#')) return '';
      return pos.length === 1 ? arg : '';
    });
  }
  s = s.replace(/\[\[(?:File|Image|Category|[a-z]{2}):[^\]]*\]\]/gi, '');
  s = s.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2').replace(/\[\[:?([^\]]*)\]\]/g, (a, b) => b.replace(/#.*/, '') || b);
  s = s.replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1').replace(/\[https?:\/\/[^\]]+\]/g, '');
  s = s.replace(/'''''(.*?)'''''/g, '**$1**').replace(/'''(.*?)'''/g, '**$1**').replace(/''(.*?)''/g, '$1');
  s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(u|b|i|span|small|sup|sub|div|center|big|s|code|nowiki|onlyinclude|includeonly|noinclude|tabber|gallery)[^>]*>/gi, '');
  s = s.replace(/<hr\s*\/?>/gi, '\n').replace(/&infin;/g, '∞').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&times;/g, '×').replace(/&minus;/g, '−').replace(/&deg;/g, '°');
  s = s.replace(/&nbsp;/g, ' ').replace(/&#x2007;/g, ' ').replace(/__NOTOC__/g, '');
  s = s.replace(/\*\*\s*\*\*/g, '').replace(/[ \t]{2,}/g, ' ');
  return s;
}
// a section → [[depth, text], …] (bullets keep their level; depth 0 = paragraph)
function bullets(raw) {
  if (!raw) return [];
  const out = [];
  for (let line of inline(raw).split('\n')) {
    line = line.trim(); if (!line) continue;
    const m = /^([*#:]+)\s*/.exec(line), depth = m ? m[1].length : 0;
    const text = line.slice(m ? m[0].length : 0).trim();
    if (!text || /^[|!{}]/.test(text) || /^(=+).*\1$/.test(text)) continue;
    out.push(depth ? [depth, text] : text);
  }
  return out;
}
const flat = raw => inline(raw || '').split('\n').map(x => x.trim()).filter(Boolean);

/* ---------- stats lines: "8 / 10 / 12 / 15 m (ability radius)" ---------- */
function statLines(raw) {
  return flat(raw).map(l => {
    l = l.replace(/(\d)\s*(m|s|%)\s*\/\s*(?=[\d?])/g, '$1 / ');   // "5 m / 6 m" → "5 / 6 m"
    const m = /^([+−-]?[\d.,]+(?:\s*\/\s*[+−-]?[\d.,]+)*)\s*(%|m\/s|m|s|x|°)?\s*(?:\((.*)\))?\s*$/.exec(l.replace(/\*\*/g, ''));
    if (!m) { const last = [...l.replace(/⟦\w:([^⟧]*)⟧/g, '$1').matchAll(/([\d.]+)\s*(m\/s|m|s|%)?(?![\w\/])/g)].pop(), lab = /\(([^)]*)\)\s*$/.exec(l);
      return last && last[2] ? Object.assign({ t: l, v: parseFloat(last[1]), u: last[2] }, lab ? { l: lab[1].replace(/⟦\w:([^⟧]*)⟧/g, '$1') } : null) : { t: l }; }
    const vals = m[1].split('/').map(x => parseFloat(x.replace(/,/g, '').replace('−', '-')));
    return Object.assign({ t: l, v: vals[vals.length - 1] }, m[2] ? { u: m[2] } : null, m[3] ? { l: m[3].replace(/⟦\w:([^⟧]*)⟧/g, '$1') } : null);
  });
}

/* ---------- hitbox shape for the illustrative diagram ---------- */
function shape(a, f, st) {
  const R = st.range || [], M = st.misc || [], all = [...R, ...M];
  const txt = `${a.Description || ''} ${flat(f.info).slice(0, 3).join(' ')}`.toLowerCase();
  const isM = x => x.v != null && x.v > 0 && (x.u === 'm' || !x.u && /radius|range|length|width|distance/.test(x.l || ''));
  const find = re => all.find(x => isM(x) && re.test(x.l || ''));
  const meters = [...R.filter(x => x.v != null && x.v > 0 && (x.u === 'm' || !x.u)), ...M.filter(isM)];
  const first = meters[0];
  const first2 = first;
  const ang = (all.find(x => x.v > 0 && (x.u === '°' || /angle/.test(x.l || ''))) || {}).v;
  if (a.Weapon) return { k: 'weapon', r: first ? first.v : 0 };
  if (ang || /\bcone\b/.test(txt + R.map(x => x.l).join(' '))) {
    const len = find(/length|range|distance/) || first;
    return { k: 'cone', r: len ? len.v : 10, a: ang && ang <= 180 ? ang : 60 };
  }
  const width = find(/width/);
  const len = find(/length|distance|dash|wave range|travel|charge range|initial target range/);
  if (width || len && /dash|charge|wave|line|beam|slide|lunge|travel/.test(txt + (len.l || '')) || !len && /\b(dash(es)?|charges? forward|lunges?|slides? forward)\b/.test(txt))
    return { k: 'line', r: len ? len.v : 15, w: width ? width.v : find(/contact|impact|radius/) ? 2 * find(/contact|impact|radius/).v : 3 };
  if (/\bwall\b|barrier/.test(txt) && !/radius/.test(R.map(x => x.l).join(' '))) return { k: 'wall', r: first ? first.v : 10 };
  const cast = find(/cast range|targeting range|throw|seek range|max range|leap|teleport|projectile range|lock-on/);
  const aoe = find(/radius|area|explosion|impact|blast|aoe|spread|field|zone|bubble|sphere|pulse|aura/);
  if (cast && cast !== aoe) return { k: 'target', r: cast.v, z: aoe ? aoe.v : 0 };
  if (!meters.length) return /nearby|around (him|her|them|it)|surrounding|in range|area/.test(txt) ? { k: 'radius', r: 0 } : { k: 'self' };
  if (/\b(throws?|hurls?|launch(es)?|shoots?|fires? (an?|a burst|a volley)|projectiles?|cast at|at (a|the) target|targeted|aimed)\b/.test(txt) && !/around (him|her|them|it)|nearby|surround|radial|slam|in all directions|in range|wave of/.test(txt))
    return { k: 'target', r: meters.length > 1 ? Math.max(...meters.map(x => x.v)) : 30, z: meters.length > 1 ? Math.min(...meters.map(x => x.v)) : first.v };
  return { k: 'radius', r: (aoe || first).v };
}

const cleanDesc = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\\n|\r?\n/g, ' ').replace(/\s+/g, ' ').trim();

(async () => {
  const abData = await lua('Module:Ability/data');
  const frames = (await lua('Module:Warframes/data')).Warframes || {};
  const isFrame = n => n === 'Helminth' || (frames[n] && frames[n].Type === 'Warframe');
  const mods = (await lua('Module:Mods/data')).Mods || {};
  const list = Object.entries(abData.Ability || {}).filter(([, a]) => a && a.Powersuit && isFrame(a.Powersuit));
  const names = list.map(([k, a]) => a.Name || k);
  const pages = await getPages(names);
  const AB = {}, mentions = {};
  for (const [k, a] of list) {
    const name = a.Name || k, page = pages[name] || '', f = infobox(page) || {};
    const st = { strength: statLines(f.strength), duration: statLines(f.duration), range: statLines(f.range), misc: statLines(f.misc) };
    for (const key of Object.keys(st)) if (!st[key].length) delete st[key];
    const sec = {};
    for (const [key, field] of [['info', 'info'], ['inter', 'interactions'], ['syn', 'synergies'], ['helm', 'helminth'], ['tips', 'tips']]) {
      const b = bullets(f[field]); if (b.length) sec[key] = b;
    }
    const aug = (a.Augments || []).map(n => { const m = mods[n]; return m ? { n, d: cleanDesc(m.Description) } : { n }; });
    const o = { wf: a.Powersuit, key: a.Key || 0, d: cleanDesc(a.Description) };
    if (a.Cost != null) o.c = a.Cost; else if (f.energy) o.c = flat(f.energy)[0];
    if (a.CostType) o.ct = a.CostType;
    if (a.Subsumable) o.hm = 1;
    if (a.Weapon) o.w = a.Weapon;
    if (Object.keys(st).length) o.st = st;
    if (Object.keys(sec).length) o.sec = sec;
    if (aug.length) o.aug = aug;
    o.hb = shape(a, f, st);
    if (a.Introduced) o.v = a.Introduced;
    AB[name] = o;
    // reverse index: which abilities mention a mod / weapon / companion / arcane / ability
    const text = JSON.stringify(sec);
    for (const m of text.matchAll(/⟦([amwcrf]):([^⟧]+)⟧/g)) { const key = m[1] + ':' + m[2]; (mentions[key] || (mentions[key] = new Set())).add(name); }
  }
  const out = { date: new Date().toISOString().slice(0, 10), source: 'wiki.warframe.com', license: 'CC BY-SA', abilities: AB };
  const json = JSON.stringify(out);
  const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  if (old && JSON.stringify({ ...old, date: '' }) === JSON.stringify({ ...out, date: '' })) { console.log('abilities.json unchanged'); return; }
  fs.writeFileSync(OUT, json);
  const shapes = {}; for (const a of Object.values(AB)) shapes[a.hb.k] = (shapes[a.hb.k] || 0) + 1;
  console.log(`abilities.json: ${Object.keys(AB).length} abilities, ${new Set(Object.values(AB).map(a => a.wf)).size} Warframes, ${(json.length / 1024).toFixed(0)} KB, shapes ${JSON.stringify(shapes)}, ${Object.keys(mentions).length} linked names`);
})().catch(e => { console.error(e); process.exit(1); });
