// Minimal reader for the Lua data tables used by wiki.warframe.com modules (Module:Weapons/data, Module:Mods/data, ...).
// Understands table constructors, strings (incl. long brackets), numbers, booleans, nil, comments and simple arithmetic.
// Unknown identifiers (references to locals, function calls) become null instead of failing.

function parseLuaTable(src) {
  // Start at the first "return {" or "local name = {" – whichever comes first.
  const m = /(?:^|\n)\s*(?:return\s*|local\s+\w+\s*=\s*)\{/.exec(src);
  if (!m) throw new Error('no table found');
  let i = m.index + m[0].length - 1;

  const ws = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src.startsWith('--', i)) {
        i += 2;
        const lb = /^\[(=*)\[/.exec(src.slice(i, i + 20));
        if (lb) { const end = ']' + lb[1] + ']'; const j = src.indexOf(end, i); i = j < 0 ? src.length : j + end.length; }
        else { const j = src.indexOf('\n', i); i = j < 0 ? src.length : j + 1; }
        continue;
      }
      break;
    }
  };
  const err = msg => { throw new Error(msg + ' at ' + i + ': ' + JSON.stringify(src.slice(i, i + 60))); };

  function str() {
    const q = src[i++]; let out = '';
    while (i < src.length && src[i] !== q) {
      let c = src[i++];
      if (c === '\\') {
        c = src[i++];
        if (c === 'n') out += '\n'; else if (c === 'r') out += '\r'; else if (c === 't') out += '\t';
        else if (/\d/.test(c)) { let d = c; while (d.length < 3 && /\d/.test(src[i])) d += src[i++]; out += String.fromCharCode(+d); }
        else if (c === '\n') out += '\n';
        else out += c;
      } else out += c;
    }
    i++;
    return out;
  }
  function longStr() {
    const lb = /^\[(=*)\[/.exec(src.slice(i, i + 20)); const end = ']' + lb[1] + ']';
    const j = src.indexOf(end, i); const s = src.slice(i + lb[0].length, j); i = j + end.length;
    return s.replace(/^\r?\n/, '');
  }
  function primary() {
    ws();
    const c = src[i];
    if (c === '{') return table();
    if (c === '"' || c === "'") return str();
    if (c === '[' && /^\[=*\[/.test(src.slice(i, i + 20))) return longStr();
    if (c === '-' ) { i++; const v = primary(); return typeof v === 'number' ? -v : null; }
    if (c === '(') { i++; const v = expr(); ws(); if (src[i] === ')') i++; return v; }
    const num = /^(?:0x[0-9a-fA-F]+|\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)/.exec(src.slice(i, i + 40));
    if (num) { i += num[0].length; return Number(num[0]); }
    const id = /^[A-Za-z_][\w.]*/.exec(src.slice(i, i + 200));
    if (id) {
      i += id[0].length;
      if (id[0] === 'true') return true; if (id[0] === 'false') return false; if (id[0] === 'nil') return null;
      ws(); if (src[i] === '(') { let d = 0; do { if (src[i] === '(') d++; else if (src[i] === ')') d--; i++; } while (d && i < src.length); }
      return null;
    }
    err('unexpected value');
  }
  function expr() {
    let v = primary();
    for (;;) {
      ws();
      const op = src.startsWith('..', i) ? '..' : '*/+-%^'.includes(src[i]) && src[i] ? src[i] : null;
      if (!op) return v;
      i += op.length;
      const r = primary();
      if (op === '..') v = (v ?? '') + '' + (r ?? '');
      else if (typeof v === 'number' && typeof r === 'number')
        v = op === '*' ? v * r : op === '/' ? v / r : op === '+' ? v + r : op === '-' ? v - r : op === '%' ? v % r : Math.pow(v, r);
      else v = null;
    }
  }
  function table() {
    i++; // {
    const obj = {}; const arr = []; let keyed = false;
    for (;;) {
      ws();
      if (src[i] === '}') { i++; break; }
      let key;
      if (src[i] === '[' && !/^\[=*\[/.test(src.slice(i, i + 20))) {
        i++; key = expr(); ws(); if (src[i] !== ']') err('expected ]'); i++; ws();
        if (src[i] !== '=') err('expected ='); i++;
      } else {
        const id = /^([A-Za-z_]\w*)\s*=(?!=)/.exec(src.slice(i, i + 200));
        if (id) { key = id[1]; i += id[0].length; }
      }
      const v = expr();
      if (key === undefined) arr.push(v); else { keyed = true; obj[key] = v; }
      ws();
      if (src[i] === ',' || src[i] === ';') i++;
    }
    if (!keyed) return arr;
    arr.forEach((v, k) => { obj[k + 1] = v; });
    return obj;
  }
  return table();
}

module.exports = { parseLuaTable };
