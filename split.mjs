// Cuts history/ into the small files the page loads, in site/data/. Nothing here is new information:
// delete site/data and run this again.
//
//   node split.mjs            write site/data
//   node split.mjs --check    also prove that the pieces give the same answers as the whole history
//
//   core.js                 releases, timeline counts, packages, and where everything else is
//   <build>/names.js        every name ever public, with its package and kind over time
//   <build>/s<n>.js         a run of names with their full history, about 350 KB each
//   <build>/u<n>.js         a run of names with every signature that mentions them, over time
//   <build>/r<a>-<b>.js     what changed after release a up to b, before and after
import {readFileSync, writeFileSync, mkdirSync, rmSync, statSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import './site/model.js';

const {push, tail, count, pieces, SPANS, pack, readPiece, readVersions, docs, trim} = bloodModel;
const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const tags = read('history/index.json'), R = tags.map(t => read(`history/${t}.json`)), last = tags.length - 1;

// ---- the whole history in memory ----
const H = new Map(), P = new Map(), B = new Map(), L = new Map(), N = new Map();
R.forEach((r, i) => {
  for (const n in r.symbols) push(H, n, [i, r.symbols[n]]);
  for (const n in r.packages) push(P, n, [i, r.packages[n]]);
  for (const n in r.bodies) push(B, n, [i, ...r.bodies[n]]);
  for (const n in r.lines) push(L, n, [i, r.lines[n]]);
  r.rules.forEach((x, k) => { for (const n of new Set([x.from, x.kind === 'Rename' ? x.to : x.from])) push(N, n, [i, x, k]); });
});
const at = (n, i) => { let r = 0; for (const [j, v] of H.get(n) || []) { if (j > i) break; r = v; } return r; };
const alive = (n, i) => typeof at(n, i) === 'object';
const prelude = new Map();
for (const [n, h] of H) for (const [, s] of h) if (typeof s === 'object' && /@prelude/.test(s.a || '')) prelude.set(tail(n), n);
const model = bloodModel(alive, prelude);

// Where a declaration is in release i: [file, line].
const place = (n, i) => {
  let f, l;
  const seen = [...H.get(n).filter(x => typeof x[1] === 'object').map(([j, s]) => [j, s.f, s.l]), ...(B.get(n) || []),
    ...(L.get(n) || []).map(([j, x]) => Array.isArray(x) ? [j, ...x] : [j, null, x])].sort((x, y) => x[0] - y[0]);
  for (const [j, x, y] of seen) { if (j > i) break; f = x || f; l = y; }
  return [f, l];
};
const stateAt = (n, i) => { const s = at(n, i); if (typeof s !== 'object') return s; const [f, l] = place(n, i); return {...s, f, l}; };

// ---- what changed between two releases ----
const touched = R.map(r => [...new Set([...Object.keys(r.symbols), ...Object.keys(r.bodies)])]);
const piece = (a, b) => {
  const e = {}, notes = {}, names = new Set();
  for (let i = a + 1; i <= b; i++) for (const n of touched[i]) names.add(n);
  for (const n of [...names].sort()) {
    let o = stateAt(n, a), s = stateAt(n, b);
    const body = (B.get(n) || []).some(x => x[0] > a && x[0] <= b);
    // Gone at both ends, but what happened in between still matters to a longer range.
    if (typeof o !== 'object' && typeof s !== 'object') { if (o !== s || body) e[n] = [o, s, ...(body ? [1] : [])]; continue; }
    const both = typeof o === 'object' && typeof s === 'object';
    const same = both && Object.keys(pack(o, s)).every(k => k === 'f' || k === 'l');
    if (same && !body) continue;
    // One release keeps its documentation at hand, except where only a body changed.
    if (same || b - a > 1) [o, s] = [o, s].map(x => typeof x === 'object' ? trim(x) : x);
    e[n] = [both ? pack(o, s) : o, s, ...(body ? [1] : [])];
    if (N.has(n)) notes[n] = N.get(n);
  }
  return {e, notes, rules: R.slice(a + 1, b + 1).flatMap((r, k) => r.rules.map(x => [a + 1 + k, x]))};
};

// ---- names: [name, then release, package, kind, namespace depth | release, -1 when it goes away] ----
const packages = [...P.keys()].sort(), pid = new Map(packages.map((p, i) => [p, i]));
const kinds = [...new Set([...H.values()].flatMap(h => h.map(x => x[1].k)).filter(Boolean))].sort();
const sorted = [...H.keys()].sort();
const names = sorted.map(n => {
  const row = [n];
  let was = '';
  for (const [i, s] of H.get(n)) {
    const now = typeof s === 'object' ? [pid.get(s.p), kinds.indexOf(s.k), s.ns ? s.ns.split('.').length : 0] : [-1];
    if (String(now) !== was) { row.push(i, ...now); was = String(now); }
  }
  return row;
});

// ---- used by, for every release: only names whose lookup could have changed are looked up again ----
const users = new Map(), open = new Map(), mentions = new Map();
const suffixes = n => { const p = n.split('.'); return p.map((_, k) => p.slice(k).join('.')); };
for (let i = 0; i <= last; i++) {
  const again = new Set(Object.keys(R[i].symbols));
  for (const n of Object.keys(R[i].symbols)) if (i === 0 || alive(n, i - 1) !== alive(n, i)) for (const w of suffixes(n)) for (const u of mentions.get(w) || []) again.add(u);
  for (const n of again) {
    if (n.includes('.impl ')) continue;
    const s = at(n, i), now = new Set();
    if (typeof s === 'object') for (const t of [s.s, ...(s.m || []).map(m => m[1])]) model.refs(t, s.ns, i, (w, r) => {
      if (/^[A-Za-z_]/.test(w)) { if (!mentions.has(w)) mentions.set(w, new Set()); mentions.get(w).add(n); }
      if (r && r !== n && !n.startsWith(r + '.')) now.add(r);
    });
    const was = open.get(n) || new Map(), next = new Map();
    for (const [t, row] of was) if (now.has(t)) next.set(t, row); else row.push(i);
    for (const t of now) if (!next.has(t)) { const row = [n, i]; push(users, t, row); next.set(t, row); }
    open.set(n, next);
  }
}
for (const [t, rows] of users) users.set(t, rows.filter(r => r[2] !== r[1]));

// ---- write ----
const out = new URL('site/data/', import.meta.url), build = createHash('sha256').update(R.map(r => r.commit).join()).update(readFileSync(new URL(import.meta.url))).update(readFileSync(new URL('site/model.js', import.meta.url))).digest('hex').slice(0, 10);
rmSync(out, {recursive: true, force: true});
mkdirSync(new URL(build + '/', out), {recursive: true});
const file = (name, v) => writeFileSync(new URL(name + '.js', out), `bloodData(${JSON.stringify(name)},${JSON.stringify(v)})\n`);
const shards = (letter, keys, value, size) => {
  const starts = [];
  let rows = {}, bytes = 0, first = null;
  const flush = () => { if (first === null) return; file(`${build}/${letter}${starts.length}`, rows); starts.push(first); rows = {}; bytes = 0; first = null; };
  for (const n of keys) {
    const v = value(n), b = JSON.stringify(v).length + n.length;
    if (bytes && bytes + b > size) flush();
    first ??= n; rows[n] = v; bytes += b;
  }
  flush();
  return starts;
};
file(`${build}/names`, {kinds, names});
const s = shards('s', sorted, n => ({h: versions(H.get(n)), ...(B.has(n) && {b: B.get(n)}), ...(L.has(n) && {l: L.get(n)}), ...(N.has(n) && {n: N.get(n)})}), 350_000);
const u = shards('u', [...users.keys()].sort(), n => users.get(n), 200_000);
const counts = [null];
for (let i = 1; i <= last; i++) {
  const p = piece(i - 1, i);
  file(`${build}/r${i - 1}-${i}`, p);
  counts.push(count(model.classify(i - 1, i, readPiece(p.e), p.rules).values()));
}
for (const w of SPANS) for (let a = 0; a + w <= last; a += w) file(`${build}/r${a}-${a + w}`, piece(a, a + w));
file('core', {generated: new Date().toISOString(), build, tags, dates: R.map(r => r.date), commits: R.map(r => r.commit), counts, names: packages, packages: Object.fromEntries(P), prelude: [...prelude], s, u});

function versions(h) { let was = {}; return h.map(([i, s]) => { if (typeof s !== 'object') return [i, s]; const d = pack(s, was); was = s; return [i, d]; }); }
const sizes = readdirSync(new URL(build + '/', out)).map(f => statSync(new URL(`${build}/${f}`, out)).size);
const total = sizes.reduce((a, b) => a + b, 0) / 1e6;
console.log(`site/data: ${sizes.length + 1} files, ${total.toFixed(1)} MB for ${tags.length} releases`);

// ---- --check ----
if (process.argv.includes('--check')) {
  const load = (a, b) => { let v; globalThis.bloodData = (_, x) => { v = x; }; (0, eval)(readFileSync(new URL(`${build}/r${a}-${b}.js`, out), 'utf8')); return v; };
  const flat = m => JSON.stringify([...m.values()].sort((x, y) => x.n < y.n ? -1 : 1).map(({o, s, ...c}) => [c, bare(o), bare(s)]));
  const bare = x => { if (typeof x !== 'object') return x; const {f, l, z, d, m, ...y} = x; return JSON.stringify([Object.entries(y).sort(), (m || []).map(q => [q[0], q[1]]), docs(x)]); };
  for (const h of H.values()) if (JSON.stringify(readVersions(versions(h)).map(([i, s]) => [i, bare(s)])) !== JSON.stringify(h.map(([i, s]) => [i, bare(s)]))) { console.error('a stored history does not read back'); process.exit(1); }
  const ranges = [];
  for (let a = 0; a <= last; a++) for (let b = a + 1; b <= last; b++) if (b - a === 1 || tags.length <= 12 || (a * 31 + b * 17) % 7 === 0 || a === 0 && b === last) ranges.push([a, b]);
  for (const [a, b] of ranges) {
    const whole = new Map(), joined = new Map();
    for (let i = a + 1; i <= b; i++) for (const n of touched[i]) if (!whole.has(n)) whole.set(n, [at(n, a), at(n, b), (B.get(n) || []).some(x => x[0] > a && x[0] <= b)]);
    const rules = [];
    for (const [x, y] of pieces(a, b)) {
      const p = load(x, y);
      rules.push(...p.rules);
      for (const [n, [o, s, bd]] of readPiece(p.e)) { const w = joined.get(n); joined.set(n, w ? [w[0], s, w[2] || bd] : [o, s, bd]); }
    }
    const all = R.slice(a + 1, b + 1).flatMap((r, k) => r.rules.map(x => [a + 1 + k, x]));
    if (flat(model.classify(a, b, whole, all)) !== flat(model.classify(a, b, joined, rules))) { console.error(`${tags[a]} to ${tags[b]}: the pieces and the whole history disagree`); process.exit(1); }
  }
  console.log(`${ranges.length} comparisons match the whole history`);
}
