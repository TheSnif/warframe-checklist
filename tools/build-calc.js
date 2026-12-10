// Builds data/calc.json for the Damage Calc tab from wiki.warframe.com data modules:
// weapons (primary, secondary, melee, companion, misc), mods, arcanes, enemies and ability numbers.
// Usage: node tools/build-calc.js [--cache <dir>]   (--cache keeps the raw wiki pages for offline re-runs)
'use strict';
const fs = require('fs');
const path = require('path');
const { parseLuaTable } = require('./lua-table.js');

const API = 'https://wiki.warframe.com/api.php';
const OUT = path.join(__dirname, '..', 'data', 'calc.json');
const cacheArg = process.argv.indexOf('--cache');
const CACHE = cacheArg > 0 ? process.argv[cacheArg + 1] : null;

async function getPages(titles) {
  const out = {};
  const todo = [];
  for (const t of titles) {
    const f = CACHE && path.join(CACHE, t.replace(/[\\/:*?"<>|]/g, '_') + '.txt');
    if (f && fs.existsSync(f)) out[t] = fs.readFileSync(f, 'utf8'); else todo.push(t);
  }
  for (let k = 0; k < todo.length; k += 50) {
    const batch = todo.slice(k, k + 50);
    const url = `${API}?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&redirects=1&titles=${encodeURIComponent(batch.join('|'))}`;
    let j;
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await fetch(url, { headers: { 'User-Agent': 'CheckFrame-calc-builder/1.0 (GitHub Actions)' } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        j = await r.json(); break;
      } catch (e) { if (attempt >= 3) throw e; await new Promise(res => setTimeout(res, 3000 * (attempt + 1))); }
    }
    const alias = {};
    for (const n of j.query.normalized || []) alias[n.to] = n.from;
    for (const n of j.query.redirects || []) alias[n.to] = alias[n.from] || n.from;
    for (const p of j.query.pages) {
      if (!p.revisions) continue;
      const c = p.revisions[0].slots.main.content;
      const asked = batch.includes(p.title) ? p.title : alias[p.title] || p.title;
      out[asked] = c;
      if (CACHE) { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(path.join(CACHE, asked.replace(/[\\/:*?"<>|]/g, '_') + '.txt'), c); }
    }
  }
  return out;
}
const lua = async t => parseLuaTable((await getPages([t]))[t]);
const r4 = x => Math.round(x * 1e4) / 1e4;
const SKIP_SLOTS = /^(Emplacement|Gear|Nech-Melee|Vehicle|Archgun)$/;   // "Archgun (Atmosphere)" is the ground version and is kept

/* ---------- weapons ---------- */
const DTYPES = ['Impact', 'Puncture', 'Slash', 'Cold', 'Electricity', 'Heat', 'Toxin', 'Blast', 'Corrosive', 'Gas', 'Magnetic', 'Radiation', 'Viral', 'Void', 'Tau', 'True'];
function weapon(w, slotOverride) {
  const atk = [];
  for (const a of Object.values(w.Attacks || {})) {
    if (!a || !a.Damage) continue;
    const d = {};
    for (const [k, v] of Object.entries(a.Damage)) if (DTYPES.includes(k) && v > 0) d[k] = r4(v);
    if (!Object.keys(d).length) continue;
    const o = { n: a.AttackName || 'Attack', d, cc: a.CritChance ?? 0, cd: a.CritMultiplier ?? 1, sc: a.StatusChance ?? 0, fr: a.FireRate ?? w.FireRate ?? 1, ms: a.Multishot ?? 1 };
    if (a.ChargeTime) o.ct = a.ChargeTime;
    if (a.BurstCount) { o.bc = a.BurstCount; if (a.BurstFireRate) o.bfr = a.BurstFireRate; }
    if (a.ShotType) o.st = a.ShotType;
    if (a.AmmoCost != null && a.AmmoCost !== 1) o.ac = a.AmmoCost;
    if (a.ForcedProcs) o.fp = Object.values(a.ForcedProcs).filter(x => DTYPES.includes(x));
    if (a.Falloff) o.fo = { s: a.Falloff.StartRange, e: a.Falloff.EndRange, r: a.Falloff.Reduction };
    if (a.Trigger || w.Trigger) o.tr = a.Trigger || w.Trigger;
    if (a.IncarnonCharges) o.inc = 1;
    if (o.fp && !o.fp.length) delete o.fp;
    atk.push(o);
  }
  if (!atk.length) return null;
  const o = { s: slotOverride || w.Slot, c: w.Class || '', atk };
  if (w.Magazine) o.mag = w.Magazine;
  if (w.Reload) o.rl = w.Reload;
  if (w.Disposition) o.dp = w.Disposition;
  if (w.Family) o.fam = w.Family;
  if (w.HeavyAttack) o.ha = w.HeavyAttack;
  if (w.WindUp) o.wu = w.WindUp;
  if (w.Traits) o.tt = Object.values(w.Traits).filter(t => /Prime|Kuva|Tenet|Coda|Incarnon|Vandal|Wraith|Prisma|Dex|Mk1/.test(t));
  if (o.tt && !o.tt.length) delete o.tt;
  return o;
}

/* ---------- mod / arcane effects parsed from the in-game description (max rank) ---------- */
const DT_COLOR = { FIRE: 'Heat', FREEZE: 'Cold', ELECTRICITY: 'Electricity', POISON: 'Toxin', IMPACT: 'Impact', PUNCTURE: 'Puncture', SLASH: 'Slash', EXPLOSION: 'Blast', CORROSIVE: 'Corrosive', GAS: 'Gas', MAGNETIC: 'Magnetic', RADIATION: 'Radiation', VIRAL: 'Viral', SENTIENT: 'Tau', RADIANT: 'Void' };
const TYPES_RX = DTYPES.join('|');
const FACT_RX = 'Grineer|Corpus|Infested|Orokin|Murmur|The Murmur|Sentients?|Corrupted';
const cleanDesc = d => (d || '').replace(/<DT_(\w+?)_COLOR>\s*/g, '').replace(/<LINE_SEPARATOR>/g, '\n').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
function parseEffects(raw) {
  const desc = (raw || '').replace(/<DT_(\w+?)_COLOR>\s*/g, (_, c) => (DT_COLOR[c] ? '' : '')).replace(/\r/g, '');
  const fx = [];
  let cond = null;
  for (let line of desc.split('\n').map(s => s.trim()).filter(Boolean)) {
    // "On Kill:" alone on a line opens a conditional block; "On Kill: +30% ..." on the same line is conditional too
    const head = /^((?:On|While|When|If|At|After|With|During)\b[^:]{0,60}):\s*(.*)$/i.exec(line);
    if (head) { cond = head[1]; line = head[2]; if (!line) continue; }
    line = line.replace(/^\d+% chance for /i, '').replace(/^Gain /i, '').replace(/^Deals? /i, '');
    const lineCond = cond;
    if (/ for \d+(?:\.\d+)?s\b|Stacks up to/i.test(line)) cond = null;   // the conditional block ends with its duration / stack line
    const stkX = /Stacks up to (\d+)x/i.exec(line) || /up to (\d+)x/i.exec(line);
    const stkPct = /Stacks up to (\d+)%/i.exec(line);
    let stacks = stkX ? +stkX[1] : 0;
    const special = /(\d+)% chance to apply (?:Slash)? ?on Critical/i.exec(line.replace(/<DT_SLASH_COLOR>\s*/, 'Slash '));
    if (special) { fx.push(Object.assign({ s: 'slashOnCrit', v: +special[1] / 100 }, lineCond ? { c: lineCond } : null)); continue; }
    const bleed = /Impact Status Effects have (\d+)% chance to apply a (?:<DT_SLASH_COLOR>)?\s*Slash/i.exec(line);
    if (bleed) { fx.push({ s: 'impactSlash', v: +bleed[1] / 100 }); continue; }
    const per = /per Status Type/i.test(line);
    const add = (s, v, extra) => {
      const k = stacks || (stkPct ? Math.round(+stkPct[1] / 100 / v) : 0);
      fx.push(Object.assign({ s, v: r4(v) }, lineCond ? { c: lineCond } : null, k > 1 ? { k } : null, / when Aiming/i.test(line) ? { aim: 1 } : null, extra || null));
    };
    let m;
    const pct = '([+-]?\\d+(?:\\.\\d+)?)%';
    const body = line.replace(/\.?\s*Stacks up to [^.]*\.?\s*$/i, '').replace(/\.\s*$/, '');
    for (const part of body.split(/ and (?=[+-]?\d)/)) {
      if ((m = new RegExp('^' + pct + ' (?:Melee |Direct |Primary Weapon |Primary |Secondary )?Damage(?: to (?:Primary Weapons|Pistols|Melee Weapons|Primary and Secondary weapons)| on Secondary Weapon)?(?: on your next shot)?(?: for \\d+s)?(?:\\.|$| per Status Type| On Heavy Attack| for \\d+s\\.)', 'i').exec(part))) {
        const v = +m[1] / 100;
        if (per) add('dmgStatus', v); else if (/On Heavy Attack/i.test(part)) add('dmgHeavy', v); else add('dmg', v);
      } else if ((m = new RegExp('^' + pct + ' (' + TYPES_RX + ')(?: Damage)?(?: on Melee strikes)?(?: for \\d+s)?\\.?$', 'i').exec(part))) add('el', +m[1] / 100, { t: m[2][0].toUpperCase() + m[2].slice(1).toLowerCase() });
      else if ((m = new RegExp('^(\\d+(?:\\.\\d+)?)% of Damage converted into (Impact|Puncture|Slash)', 'i').exec(part))) add('conv', +m[1] / 100, { t: m[2] });
      else if ((m = new RegExp('^' + pct + ' Multishot', 'i').exec(part))) add('ms', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' Critical Chance(.*)$', 'i').exec(part))) {
        const rest = m[2];
        if (/Slide Attack/i.test(rest)) continue;
        if (/stacks with Combo/i.test(rest)) add('ccCombo', +m[1] / 100);
        else if (/Weak Point/i.test(rest)) add('ccWeak', +m[1] / 100);
        else if (/next Heavy Attack/i.test(rest)) add('ccHeavy', +m[1] / 100);
        else add('cc', +m[1] / 100, /x2 for Heavy/i.test(rest) ? { h2: 1 } : null);
      }
      else if ((m = /^Gain (\d+)% Critical Chance on your next Heavy Attack/i.exec(part))) add('ccHeavy', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' Critical Damage', 'i').exec(part))) add('cd', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' Status Chance(.*)$', 'i').exec(part))) {
        if (/per Combo/i.test(m[2])) add('scCombo', +m[1] / 100); else if (/Tennokai|Lifted/i.test(m[2])) continue; else add('sc', +m[1] / 100);
      }
      else if ((m = new RegExp('^' + pct + ' Status Duration', 'i').exec(part))) add('sdur', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' Status Damage', 'i').exec(part))) add('sdmg', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' (?:Fire Rate|Attack Speed)(.*)$', 'i').exec(part))) add('fr', +m[1] / 100, /x2 for Bows/i.test(m[2]) ? { b2: 1 } : null);
      else if ((m = new RegExp('^' + pct + ' Magazine Capacity', 'i').exec(part))) add('mag', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' Reload Speed', 'i').exec(part))) add('rl', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' Weak Point Damage', 'i').exec(part))) add('wp', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' Weak Point Critical Chance', 'i').exec(part))) add('ccWeak', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' to Headshot Multiplier', 'i').exec(part))) add('hs', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' Heavy Attack Efficiency', 'i').exec(part))) add('hae', +m[1] / 100);
      else if ((m = new RegExp('^' + pct + ' Heavy Attack Wind Up Speed', 'i').exec(part))) add('wu', +m[1] / 100);
      else if ((m = /^\+(\d+) Initial Combo/i.exec(part))) add('ic', +m[1]);
      else if ((m = new RegExp('^x(\\d+(?:\\.\\d+)?) Damage to (' + FACT_RX + ')', 'i').exec(part))) add('fac', +m[1] - 1, { f: /Murmur/i.test(m[2]) ? 'The Murmur' : /Sentient/i.test(m[2]) ? 'Sentient' : m[2] });
      else if ((m = /^x(\d+(?:\.\d+)?) Melee Damage against (\w+)/i.exec(part))) add('dmgVs', +m[1] - 1, { t: m[2] });
      else if ((m = new RegExp('^' + pct + ' (?:Slam Attack Damage|Finisher Damage)', 'i').exec(part))) continue;
    }
  }
  return fx;
}

/* ---------- ability numbers from each ability page's "strength" field ---------- */
function abilityNumbers(text) {
  const out = [];
  for (const field of ['strength', 'misc']) {
  const f = new RegExp('\\|\\s*' + field + '\\s*=([^\\n]*(?:\\n(?!\\s*\\|)[^\\n]*)*)', 'i').exec(text || '');
  if (!f) continue;
  for (let part of f[1].split(/<br\s*\/?>|\n/i)) {
    const dt = (/\{\{D\|([A-Za-z]+)/.exec(part) || [])[1] || null;
    part = part.replace(/\{\{D\|([^}|]+)(?:\|[^}]*)?\}\}/g, '$1').replace(/\{\{[^}]*\}\}/g, '').replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/'''?/g, '').trim();
    part = part.replace(/^[*:\s]+/, '').replace(/\+(?=\d)/g, '');
    const m = /^\+?((?:\d[\d,.]*\s*%?\s*\/\s*)*\d[\d,.]*)\s*(%|m|s|x)?\s*(?:\(([^)]*)\)|([^(]*))?/.exec(part);
    if (!m) continue;
    const vals = m[1].split('/').map(s => parseFloat(s.replace(/,/g, '').replace('%', '')));
    const v = vals[vals.length - 1];
    if (!isFinite(v)) continue;
    const pc = m[2] === '%' || /%/.test(m[1]);
    const label = (m[3] || m[4] || '').trim().slice(0, 80);
    if (field === 'misc' && !/damage|critical|status|multishot|fire rate|attack speed|armor|vulnerab/i.test(label)) continue;
    out.push(Object.assign({ v, l: label }, pc ? { pc: 1 } : null, m[2] && m[2] !== '%' ? { u: m[2] } : null, dt && DTYPES.includes(dt) ? { t: dt } : null, field === 'misc' ? { fixed: 1 } : null));
  }
  }
  return out;
}

/* ---------- enemies ---------- */
function enemy(e) {
  const g = e.General || {}, s = e.Stats || {};
  if (!s.Health && !s.Shield) return null;
  const o = { f: g.Faction || 'Unaffiliated', h: s.Health || 0 };
  if (s.Shield) o.s = s.Shield;
  if (s.Armor) o.a = s.Armor;
  if (s.Overguard) o.og = s.Overguard;
  o.bl = s.BaseLevel || 1;
  const multis = Object.values(s.Multis || {}).join(', ');
  const hm = /Head:\s*([\d.]+)x/i.exec(multis);
  o.hd = hm ? +hm[1] : 1;
  if (g.Type) o.ty = g.Type;
  return o;
}

(async () => {
  const W = {};
  for (const [mod, slot] of [['primary'], ['secondary'], ['melee'], ['companion'], ['misc'], ['archwing']]) {
    let t;
    try { t = await lua('Module:Weapons/data/' + mod); } catch (e) { console.warn('skip weapons', mod, e.message); continue; }
    for (const [name, w] of Object.entries(t)) {
      if (!w || typeof w !== 'object' || !w.Attacks) continue;
      if (mod === 'archwing' && !/Arch-Gun|Archgun|Arch-Melee/i.test(w.Slot || '')) continue;
      if (mod === 'misc' && !/Exalted|Ability|Unique/i.test((w.Slot || '') + (w.Class || '') + (w.Traits ? Object.values(w.Traits).join() : ''))) continue;
      const o = weapon(w, slot);
      if (o && !SKIP_SLOTS.test(o.s)) W[w.Name || name] = o;
    }
  }

  const modsAll = (await lua('Module:Mods/data')).Mods;
  const SKIP_MOD = /^(Warframe|Aura|Stance|Archwing|Parazon|Necramech|K-Drive|Plexus|Railjack|Peculiar|Antique|Mod|Unique|Focus)/;
  const M = {};
  for (const [name, m] of Object.entries(modsAll)) {
    if (!m || !m.Type || SKIP_MOD.test(m.Type) || /Riven/.test(name)) continue;
    if (m.Class === 'Requiem' || /Requiem/.test(m.Type)) continue;
    const fx = parseEffects(m.Description);
    if (!fx.length && !/Companion|Beast|Robotic|Sentinel|Kavat|Kubrow|Hound/.test(m.Type)) continue;
    if (!fx.length) continue;
    M[m.Name || name] = Object.assign({ t: m.Type, r: m.MaxRank ?? 0, d: cleanDesc(m.Description), fx },
      m.Polarity ? { p: m.Polarity } : null, m.BaseDrain != null ? { dr: m.BaseDrain } : null, m.IsExilus ? { x: 1 } : null,
      m.Incompatible ? { inc: Object.values(m.Incompatible) } : null, m.Rarity ? { ra: m.Rarity } : null);
  }

  const arcAll = (await lua('Module:Arcane/data')).Arcanes;
  const A = {};
  for (const [name, a] of Object.entries(arcAll)) {
    if (!a || !/^(Primary|Secondary|Melee|Bow|Shotgun|Warframe|Kitgun|Zaw)$/.test(a.Type || '')) continue;
    const fx = parseEffects(a.Description);
    if (!fx.length) continue;
    const o = { t: a.Type, r: a.MaxRank ?? 5, d: cleanDesc(a.Description), fx };
    if (a.Type === 'Warframe') {   // which weapon the buff applies to, from "to Primary Weapons", "to Pistols", ...
      const d = a.Description || '';
      o.only = /Primary and Secondary/i.test(d) ? 'Gun' : /Primary/i.test(d) ? (/Shotgun/i.test(d) ? 'Primary' : 'Primary') : /Pistols|Secondary/i.test(d) ? 'Secondary' : /Melee/i.test(d) ? 'Melee' : /Shotguns/i.test(d) ? 'Shotgun' : /Sniper/i.test(d) ? 'Sniper' : 'All';
      if (/Shotguns/i.test(d) && !/Excludes Shotguns/i.test(d)) o.only = 'Shotgun';
      if (/Excludes Shotguns/i.test(d)) o.noShotgun = 1;
    }
    A[a.Name || name] = o;
  }

  const E = {};
  for (const f of ['grineer', 'corpus', 'infestation', 'orokin', 'sentient', 'narmer', 'themurmur', 'scaldra', 'techrot', 'anarchs', 'stalker', 'unaffiliated']) {
    let t;
    try { t = await lua('Module:Enemies/data/' + f); } catch (e) { console.warn('skip enemies', f, e.message); continue; }
    for (const [name, e] of Object.entries(t)) {
      if (!e || typeof e !== 'object' || !e.Stats) continue;
      const o = enemy(e);
      if (o) E[(e.General && e.General.Name) || name] = o;
    }
  }

  const abData = await lua('Module:Ability/data');
  const AB = {};
  const abl = Object.entries(abData.Ability || {}).filter(([, a]) => a && a.Powersuit && !/Necramech|Bonewidow|Voidrig|Operator|Drifter/.test(a.Powersuit));
  const pages = await getPages(abl.map(([k, a]) => a.Name || k));
  for (const [k, a] of abl) {
    const name = a.Name || k;
    const nums = abilityNumbers(pages[name]);
    AB[name] = Object.assign({ wf: a.Powersuit, key: a.Key || 0, d: cleanDesc(a.Description) }, nums.length ? { n: nums } : null, a.Weapon ? { w: a.Weapon } : null, a.Subsumable ? { hm: 1 } : null);
  }

  const out = { date: new Date().toISOString().slice(0, 10), source: 'wiki.warframe.com', weapons: W, mods: M, arcanes: A, enemies: E, abilities: AB };
  const json = JSON.stringify(out);
  // keep the previous file (and its date) when nothing changed, so the workflow only commits real updates
  if (fs.existsSync(OUT)) {
    try { const old = JSON.parse(fs.readFileSync(OUT, 'utf8')); if (JSON.stringify(Object.assign({}, old, { date: out.date })) === json) { console.log('calc.json unchanged'); return; } } catch (e) { /* rewrite */ }
  }
  fs.writeFileSync(OUT, json);
  console.log(`calc.json: ${Object.keys(W).length} weapons, ${Object.keys(M).length} mods, ${Object.keys(A).length} arcanes, ${Object.keys(E).length} enemies, ${Object.keys(AB).length} abilities, ${(json.length / 1024).toFixed(0)} KB`);
})().catch(e => { console.error(e); process.exit(1); });
